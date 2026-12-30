'use strict'

const test=require('node:test')
const assert=require('node:assert/strict')
const {randomUUID}=require('node:crypto')
const {mkdtempSync,rmSync}=require('node:fs')
const {tmpdir}=require('node:os')
const {join}=require('node:path')
const {openStore}=require('../store.cjs')
const {jobService}=require('../jobs.cjs')
const {pricing,currentPrice}=require('../pricing.cjs')
const {configure,budgets,reconcile}=require('../budget.cjs')

const channels={deepseek:{ready:true},openai:{ready:true}}
const base={theme:'wood',mode:'tap',target:10,lives:3,time:30,speed:2,item:'light'}
const engine={defaults:()=>base,validate:()=>'',classify:()=>({
  kind:'create',status:'cloud',reason:'balance',fields:['target'],cfg:null,required_mode:'tap'
})}
const plan={currency:'CNY',revision:0,single:'100',account:'100',day:'100',month:'100',
  channels:{deepseek:'100',openai:'100'},note:'模拟预算'}
function fixture(t,file=':memory:'){
  let db=openStore(file,channels)
  const admin=db.insertUser('虚构运营','test','admin',200)
  const users=['甲','乙','丙','丁','戊'].map(x=>db.insertUser('模拟作者'+x,'test','user',200))
  const model=db.models()[0]
  const quote=(perCall='4',extra={},m=model)=>db.transaction(()=>pricing(db,{
    model:m.id,revision:m.revision,previous:currentPrice(db,m)?.id??null,billing:'example',
    currency:'CNY',unit:'call',event:'response',perCall,note:'模拟合同',...extra
  },admin))
  const set=(extra={})=>db.transaction(()=>configure(db,{...plan,...extra},admin,channels))
  const review=(call,amount)=>db.transaction(()=>reconcile(db,{call,amount,note:'模拟核销'},admin))
  const report=(scope='day',currency='CNY')=>budgets(db).find(b=>b.currency===currency).scopes.find(s=>s.scope===scope)
  const tasks=(generate=async(m,i,u)=>{u.complete=true;return base},m=model)=>{
    const jobs=jobService(db,channels,engine,generate)
    return (owner,request=randomUUID(),probe=false)=>jobs.execute(owner,{
      kind:'create',model:m.id,revision:m.revision,request,base,prompt:'森林寻宝，帮新手平衡难度'
    },probe)
  }
  t.after(()=>db.db.close())
  return {get db(){return db},admin,users,model,quote,set,review,report,tasks,
    reopen(){db.db.close();db=openStore(file,channels)}}
}
const denied={code:'budget'}

test('100 budget: 72 confirmed, 15 pending and 8 unknown admit one of two 4-unit calls',async t=>{
  const f=fixture(t),[a,b,c,d,e]=f.users
  f.set({channels:{deepseek:'100'},day:'200',month:'200'})
  f.quote('72')
  await f.tasks()(a)
  const gate=Promise.withResolvers()
  f.quote('15')
  const running=f.tasks(async(m,i,u)=>{await gate.promise;u.complete=true;return base})(b)
  f.quote('8')
  await assert.rejects(f.tasks(async()=>{throw Error('simulated')})(c))
  const scope=()=>f.report('channel:deepseek')
  assert.deepEqual([scope().confirmed,scope().pending,scope().review,scope().remaining,scope().state],
    ['72','15','8','5','warning'])
  let sent=0
  f.quote()
  const second=Promise.withResolvers()
  const send=f.tasks(async()=>{sent++;await second.promise;throw Error('simulated timeout')})
  const first=send(d)
  try {
    await assert.rejects(send(e),denied)
    assert.equal(sent,1)
    assert.equal(scope().remaining,'1')
  } finally {second.resolve();gate.resolve();await running;await assert.rejects(first)}
  assert.deepEqual([scope().remaining,scope().review,f.db.account(d).balance,f.db.account(d).held],['1','12',200,0])
  assert.equal(f.db.one('SELECT count(*) n FROM calls').n,4)
  f.quote('1')
  await f.tasks()(e)
  assert.equal(scope().state,'paused')
  await assert.rejects(f.tasks()(e),denied)
})

test('unknown prices, missing limits and all applicable scopes fail closed even for probes and free tasks',async t=>{
  const f=fixture(t),[a,b]=f.users
  const m=f.model
  f.db.saveModel({...m,enabled:true,price:0},f.admin)
  m.revision++
  await assert.rejects(f.tasks()(a),denied)
  f.quote()
  await assert.rejects(f.tasks()(a),denied)
  f.set({single:'3'})
  await assert.rejects(f.tasks()(f.admin,randomUUID(),true),denied)
  f.set({revision:1,account:'4',day:'8',month:'8'})
  assert.equal((await f.tasks()(a)).price,0)
  await assert.rejects(f.tasks()(a),denied)
  await f.tasks()(f.admin,randomUUID(),true)
  await assert.rejects(f.tasks()(b),denied)
  assert.equal(f.report().confirmed,'8')
  assert.equal(f.db.account(a).balance,200)
  f.set({revision:2,month:'8'})
  await assert.rejects(f.tasks()(b),denied)
  f.quote('0.000001',{currency:'USD'})
  f.set({currency:'USD',single:'0.01',day:'0.01'})
  const receipt=await f.tasks()(a)
  assert.equal(f.report('day','USD').confirmed,'0.000001')
  assert.equal(f.db.one('SELECT reserved_pico FROM calls WHERE job=?',receipt.id).reserved_pico,'10000000000')
  assert.equal(f.report().confirmed,'8')
  assert.throws(()=>f.set({revision:1}),{status:409})
})

test('contract bounds include cache premiums and output, hold missing usage and pause inconsistent metering',async t=>{
  const f=fixture(t),[a,b]=f.users
  const terms={unit:'million',input:'1',read:'5',write:'10',output:'20'}
  f.set()
  f.quote('0',terms)
  await assert.rejects(f.tasks()(a),denied)
  f.quote('0',{...terms,inputLimit:10000})
  const request=randomUUID()
  const job=await f.tasks(async(m,i,u)=>{u.complete=true;return base})(a,request)
  assert.equal(f.report().review,'0.13')
  const id=f.db.one('SELECT id FROM calls WHERE job=?',job.id).id
  f.review(id,'0.02')
  f.review(id,'0.02')
  assert.throws(()=>f.review(id,'0.03'),{status:409})
  assert.equal(f.report().confirmed,'0.02')
  assert.equal(f.report().review,'0')
  assert.equal((await f.tasks()(a,request)).id,job.id)
  assert.equal(f.db.account(a).balance,200-f.model.price)
  const bad=await f.tasks(async(m,i,u)=>{
    Object.assign(u,{complete:true,input:10001,output:0,read:0,write:0})
    return base
  })(a)
  await assert.rejects(f.tasks()(b),denied)
  f.review(f.db.one('SELECT id FROM calls WHERE job=?',bad.id).id,'0.01')
  await f.tasks(async(m,i,u)=>{Object.assign(u,{complete:true,input:80,output:20,read:0,write:0});return base})(b)
  assert.equal(f.report().confirmed,'0.03048')
})

test('restart and Beijing rollover preserve original reservation, quote and exactly one settlement',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'thinkbeyond-limits-'))
  const f=fixture(t,join(dir,'sample.sqlite')),[a,b]=f.users
  t.mock.timers.enable({apis:['Date'],now:Date.parse('2026-01-16T15:59:00Z')})
  f.set()
  f.quote()
  const req=randomUUID()
  const gate=Promise.withResolvers()
  const running=f.tasks(async(m,i,u)=>{await gate.promise;u.complete=true;return base})(a,req)
  f.quote('10')
  t.mock.timers.tick(61000)
  gate.resolve()
  await running
  assert.equal(f.report().confirmed,'0')
  assert.equal(f.report('month').confirmed,'4')
  const interrupted=randomUUID()
  // Simulate a process exiting after the reservation but before the response.
  void f.tasks(()=>new Promise(()=>{}))(b,interrupted)
  assert.equal(f.report().pending,'10')
  f.reopen()
  assert.equal(f.report().pending,'10')
  t.mock.timers.tick(121000)
  f.reopen()
  assert.deepEqual([f.report().review,f.report().pending,f.db.account(b).held],['10','0',0])
  assert.equal((await f.tasks()(b,interrupted)).reason,'interrupted')
  assert.equal((await f.tasks()(a,req)).status,'success')
  assert.equal(f.db.one('SELECT count(*) n FROM calls').n,2)
  assert.equal(f.db.one("SELECT count(*) n FROM ledger WHERE kind='generate'").n,1)
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
})

test('an above-ceiling bill pauses its channel until reviewed and rebudgeted, without mutating the original quote',async t=>{
  const f=fixture(t),[a,b]=f.users
  f.set()
  f.quote()
  const job=await f.tasks()(a)
  const id=f.db.one('SELECT id FROM calls WHERE job=?',job.id).id
  f.set({revision:1})
  f.review(id,'5')
  assert.equal(f.report().confirmed,'5')
  await assert.rejects(f.tasks()(b),denied)
  const other=f.db.models().find(m=>m.channel==='openai')
  f.quote('2',{},other)
  await f.tasks(undefined,other)(b)
  f.set({revision:2,day:'110'})
  await f.tasks()(a)
  assert.equal(f.report().confirmed,'11')
  assert.equal(f.db.one('SELECT budget_revision FROM calls WHERE id=?',id).budget_revision,1)
})
