'use strict'

const test=require('node:test')
const assert=require('node:assert/strict')
const {randomUUID}=require('node:crypto')
const {mkdtempSync,rmSync}=require('node:fs')
const {tmpdir}=require('node:os')
const {join}=require('node:path')
const {openStore}=require('../store.cjs')
const {jobService}=require('../jobs.cjs')
const {fund}=require('./fixtures.cjs')
const risk=require('../risk.cjs')

const base={theme:'wood',mode:'tap',target:12,lives:3,time:30,speed:2,item:'light'}
const prompt='森林寻宝，帮新手平衡难度'
const engine={defaults:()=>base,validate:()=>'',classify:(text,kind)=>{
  const status=text==='无关示例'?'reject':text==='描述不清'?'clarify':text==='本地完成'?'local':'cloud'
  return {kind,status,reason:status==='reject'?'unrelated':'balance',fields:['target'],cfg:status==='local'?base:null}
}}
function setup(t,file=':memory:'){
  t.mock.timers.enable({apis:['Date'],now:Date.parse('2026-01-16T15:56:00Z')})
  const channels={deepseek:{ready:true},openai:{ready:true}}
  let store=openStore(file,channels)
  const admin=store.insertUser('测试运营','disabled','admin',500)
  const user=store.insertUser('测试作者','disabled','user',500)
  fund(store,admin)
  const model=store.models()[0]
  const grant={id:model.id,revision:model.revision}
  const policy=()=>risk.current(store)
  const configure=body=>store.transaction(()=>risk.configure(store,{revision:policy().revision,note:'模拟调整',...body},admin))
  const rule=(group,extra={})=>configure({group,rule:{minute:2,daily:3,chars:prompt.length,
    tasks:['create'],models:[grant],...extra}})
  const review=(action,extra={})=>store.transaction(()=>risk.review(store,{action,owner:user,
    version:store.one('SELECT risk_version FROM accounts WHERE id=?',user).risk_version,
    revision:policy().revision,note:'人工复核',...extra},admin))
  let calls=0
  const request=(extra={},send=async()=>base,owner=user,probe=false)=>jobService(store,channels,engine,async(m,i,u)=>{
    calls++
    const result=await send(m,i)
    u.complete=true
    return result
  }).execute(owner,{revision:grant.revision,model:model.id,kind:'create',base,prompt,request:randomUUID(),...extra},probe)
  t.after(()=>store.db.close())
  return {get store(){return store},get calls(){return calls},admin,user,grant,rule,policy,configure,review,request,
    reopen(){store.db.close();store=openStore(file,channels)}}
}
const code=value=>e=>e.code===value

for(const group of ['default','free','standard','premium']){
  test(group+': exact minute, input and Beijing-day limits, failed jobs count and replay is free',async t=>{
    const f=setup(t)
    f.rule(group)
    if(group!=='default')f.review('assign',{group})
    await assert.rejects(f.request({prompt:prompt+'较长'}),code('length'))
    const request=randomUUID()
    const first=await f.request({request})
    await assert.rejects(f.request({},async()=>{throw Error('simulated')}),code('internal'))
    await assert.rejects(f.request(),code('limited'))
    assert.equal((await f.request({request})).id,first.id)
    t.mock.timers.tick(59999)
    await assert.rejects(f.request(),code('limited'))
    t.mock.timers.tick(1)
    await f.request()
    await assert.rejects(f.request(),code('daily'))
    t.mock.timers.tick(179999)
    await assert.rejects(f.request(),code('daily'))
    t.mock.timers.tick(1)
    await f.request()
    assert.equal(f.calls,4)
    assert.equal(f.store.one('SELECT count(*) n FROM calls').n,4)
    assert.equal(f.store.one("SELECT count(*) n FROM ledger WHERE kind='generate'").n,3)
    assert.equal(f.store.account(f.user).held,0)
    assert.equal(f.store.one('SELECT count(*) n FROM jobs WHERE policy_revision=? AND policy_group=?',
      f.policy().revision,group).n,4)
  })
}

test('cooldown survives restart, a second burst pauses only cloud, review resets strikes and retains the ledger',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'thinkbeyond-risk-'))
  const f=setup(t,join(dir,'test.sqlite'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  f.configure({threshold:2,cooldown:1})
  const reject=(request=randomUUID())=>f.request({request,prompt:'无关示例'})
  const id=randomUUID()
  await reject(id)
  await reject(id)
  await f.request({prompt:'描述不清'})
  const paid=randomUUID()
  const first=await f.request({request:paid})
  assert.match((await reject()).message,/北京时间/)
  f.reopen()
  assert.equal((await f.request({request:paid})).id,first.id)
  assert.equal((await f.request({prompt:'本地完成'})).status,'local')
  t.mock.timers.tick(59999)
  await assert.rejects(f.request(),code('cooldown'))
  await reject()
  t.mock.timers.tick(1)
  await f.request()
  assert.doesNotMatch((await reject()).message||'',/复核/)
  assert.match((await reject()).message,/复核/)
  await assert.rejects(f.request(),code('suspended'))
  await f.request({},undefined,f.admin)
  assert.equal(f.calls,3)
  assert.throws(()=>f.review('release',{version:0}),e=>e.status===409)
  f.review('release')
  await reject()
  await f.request()
  f.review('pause')
  await assert.rejects(f.request(),code('suspended'))
  f.review('release')
  assert.equal(f.calls,4)
  assert.equal(f.store.one('SELECT count(*) n FROM calls').n,4)
  assert.equal(f.store.account(f.user).enabled,1)
  const rows=()=>f.store.all('SELECT * FROM risk_decisions')
  assert.doesNotMatch(JSON.stringify(rows()),/无关示例|描述不清|本地完成|森林寻宝/)
  assert.ok(rows().length)
  t.mock.timers.tick(31*86400000)
  f.store.maintenance()
  assert.equal(rows().length,0)
  assert.equal(f.store.one('SELECT count(*) n FROM jobs').n,4)
})

test('a new burst a day after recovery starts a fresh cooldown and does not block local rules',async t=>{
  const f=setup(t)
  f.configure({threshold:2,cooldown:2})
  for(let i=0;i<2;i++){
    for(let n=0;n<2;n++)await f.request({prompt:'无关示例'})
    await assert.rejects(f.request(),code('cooldown'))
    t.mock.timers.tick(120000+86400000)
    await f.request()
  }
  f.review('assign',{group:'free'})
  await assert.rejects(f.request(),code('model'))
  assert.equal((await f.request({prompt:'本地完成'})).status,'local')
  assert.equal(f.calls,2)
})

test('risk report separates currencies, estimates, posted costs and unresolved calls without copying prompts',async t=>{
  const f=setup(t)
  const {riskReport}=require('../reports.cjs')
  const {pricing,currentPrice}=require('../pricing.cjs')
  const {reconcile}=require('../budget.cjs')
  const report=()=>riskReport(f.store,new URLSearchParams({q:'测试作者'}))
  await f.request({prompt:'无关示例'})
  t.mock.timers.tick(1000)
  await f.request()
  await assert.rejects(f.request({},async()=>{throw Error('simulated timeout')}),code('internal'))
  const call=f.store.one("SELECT id FROM calls WHERE status='failed'").id
  const before=report()
  assert.equal(before.rows[0].rejected,1)
  assert.equal(before.today[0].retried,1)
  assert.equal(before.costs[0].review,1)
  f.store.transaction(()=>reconcile(f.store,{call,amount:'0.5',note:'虚构账单'},f.admin))
  const m=f.store.models()[0]
  f.store.transaction(()=>pricing(f.store,{model:m.id,revision:m.revision,
    previous:currentPrice(f.store,m).id,billing:'test',currency:'USD',unit:'call',event:'response',
    perCall:'0.25',note:'虚构价格'},f.admin))
  await f.request()
  await f.request({},undefined,f.admin,true)
  const after=report()
  assert.deepEqual(after.costs.map(r=>[r.kind,r.currency,r.estimated,r.posted,r.review,r.unknown]),[
    ['create','CNY','1','1.5',0,1],['create','USD','0.25','0.25',0,0]])
  assert.doesNotMatch(JSON.stringify(after),/无关示例|森林寻宝/)
})

test('new restrictions do not reprice in-flight calls, switching groups cannot reset usage, probes stay separate',async t=>{
  const f=setup(t)
  const gate=Promise.withResolvers()
  const running=f.request({},()=>gate.promise)
  const original=f.policy().revision
  try{
    f.rule('free',{daily:1})
    f.review('assign',{group:'free'})
    await assert.rejects(f.request(),code('busy'))
  }finally{gate.resolve(base)}
  const result=await running
  assert.equal(result.status,'success')
  assert.equal(f.store.one('SELECT policy_revision FROM jobs WHERE id=?',result.id).policy_revision,original)
  await assert.rejects(f.request(),code('daily'))
  f.rule('default',{daily:1})
  await f.request({},undefined,f.admin,true)
  await f.request({},undefined,f.admin)
  await assert.rejects(f.request({},undefined,f.admin),code('daily'))
  assert.equal(f.calls,3)
})
