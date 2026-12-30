'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const {randomUUID} = require('node:crypto')
const {mkdtempSync, rmSync} = require('node:fs')
const {tmpdir} = require('node:os')
const {join} = require('node:path')
const {createApp} = require('../main.cjs')
const {makeAdapter, routes} = require('../providers.cjs')

const base = {theme:'sky',mode:'collect',item:'star',time:45,target:10,speed:2,lives:3}
const target = {...base,theme:'wood',mode:'tap',item:'light',target:8}
const admin = {name:'测试管理员',password:'fictional-test-only'}
const creator = {name:'测试创作者',password:'sample-for-tests-only'}
const env = {WEFT_OPENAI_KEY:'fictional-test-value',WEFT_DEEPSEEK_KEY:'fictional-test-value'}
const response = cfg => Response.json({choices:[{finish_reason:'stop',message:{content:JSON.stringify(cfg)}}],
  usage:{prompt_tokens:32,completion_tokens:14}})
const stop = server => new Promise(resolve=>server.close(resolve))
async function start(t, options={}) {
  const {server,store} = createApp({env,send:async()=>response(target),...options})
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  t.after(async()=>{if(server.listening)await stop(server)})
  const url='http://127.0.0.1:'+server.address().port
  function client() {
    let session=''
    return async function request(path,body,expected=200) {
      const headers={origin:url,'Content-Type':'application/json',cookie:session}
      const res=await fetch(url+'/api/'+path,{headers,method:body?'POST':'GET',body:body?JSON.stringify(body):undefined})
      if(res.headers.has('set-cookie'))session=res.headers.get('set-cookie').split(';')[0]
      const data=await res.json()
      assert.equal(res.status,expected,path+' returned '+res.status+' ('+(data.code||'ok')+')')
      return data
    }
  }
  return {client,server,store}
}
function task(owner, model, extra={}) {
  return {kind:'create',prompt:'森林中点击 8 只萤火虫',base,forced:'',owner,model:model.id,revision:model.revision,request:randomUUID(),...extra}
}

test('bootstrap, role checks, creator accounts, adjustments, recovery and persistent history',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'thinkbeyond-test-'))
  const file=join(dir,'test.sqlite')
  const {client,server}=await start(t,{file})
  try {
    const a=client(),u=client()
    assert.equal((await a('catalog')).setup,true)
    await u('admin/settings',null,401)
    await a('setup',admin)
    await a('setup',admin,403)
    const {user,models}=await u('register',creator)
    assert.equal(user.role,'user')
    await u('admin/users',null,403)
    await u('admin/adjust',{owner:user.id,delta:100},403)
    const model=models[0]
    await u('generate',task(user.id,model),409)
    const adjustment={owner:user.id,delta:20,note:'测试活动',request:randomUUID()}
    await a('admin/adjust',adjustment)
    await a('admin/adjust',adjustment)
    assert.equal((await u('catalog')).user.balance,20)
    await a('admin/adjust',{...adjustment,request:randomUUID(),delta:-21},409)
    const r=await u('generate',task(user.id,model))
    assert.deepEqual(r.cfg,target)
    assert.equal(r.user.balance,20-model.price)
    await a('result?id='+r.id,null,404)
    assert.equal((await u('history')).total,1)
    assert.equal((await u('ledger')).total,2)
    const audit=await a('admin/audit?q='+encodeURIComponent('调整积分'))
    assert.equal(audit.total,1)
    await a('admin/status',{owner:user.id,enabled:false})
    await u('history',null,401)
    await a('admin/status',{owner:user.id,enabled:true})
    await stop(server)
    const second=await start(t,{file})
    try{
      const c=second.client()
      const logged=await c('login',creator)
      assert.equal(logged.user.balance,r.user.balance)
      assert.deepEqual((await c('result?id='+r.id)).cfg,target)
      await c('logout',{})
      await c('ledger',null,401)
    } finally {await stop(second.server)}
  } finally {
    if(server.listening)await stop(server)
    rmSync(dir,{recursive:true,force:true})
  }
})

test('job number lookup reconciles exactly one generation and its debit',async t=>{
  const {client}=await start(t)
  const a=client(),u=client()
  await a('setup',admin)
  const {models,user}=await u('register',creator)
  const model=models[0]
  await a('admin/adjust',{owner:user.id,delta:10*model.price,note:'复核任务 #1',request:randomUUID()})
  for(let id=1;id<=10;id++) assert.equal((await u('generate',task(user.id,model))).id,id)

  const query='?q='+encodeURIComponent(' #1 ')+'&size=1'
  const jobs=await a('admin/jobs'+query)
  const ledger=await a('admin/ledger'+query)
  assert.deepEqual([jobs.total,ledger.total],[1,1])
  assert.equal(jobs.rows[0].id,1)
  assert.equal(ledger.rows[0].job,jobs.rows[0].id)
  assert.equal(ledger.rows[0].delta,-jobs.rows[0].price)
  assert.equal((await u('history'+query)).total,1)
  assert.equal((await u('ledger'+query)).total,1)
  assert.equal((await a('history'+query)).total,0)
  assert.equal((await a('ledger'+query)).total,0)
  assert.equal((await a('admin/jobs'+query+'&filter=failed')).total,0)
  assert.equal((await a('admin/ledger'+query+'&filter=adjust')).total,0)
  assert.equal((await a('admin/ledger?q=%2310')).rows[0].job,10)
  assert.equal((await a('admin/ledger?q='+encodeURIComponent('复核任务 #1'))).total,1)
})

test('atomic reservation, idempotency, price snapshots, new price acknowledgement and disabled models',async t=>{
  let finish,called
  const started = new Promise(resolve=>called=resolve)
  const {client}=await start(t,{send:async()=>{called();await new Promise(resolve=>finish=resolve);return response(target)}})
  const a=client(), {models,user}=await a('setup',admin)
  const m=models[0]
  await a('admin/adjust',{owner:user.id,delta:10,request:randomUUID(),note:'入账测试'})
  const order=task(user.id,m)
  const running=a('generate',order)
  await started
  try {
    const pending=await a('generate',order)
    assert.equal(pending.status,'pending')
    assert.equal(pending.user.held,m.price)
    await a('admin/adjust',{owner:user.id,delta:-10,request:randomUUID(),note:'调整测试'},409)
    await a('generate',task(user.id,m),409)
    const model=(await a('admin/models')).models.find(it=>it.id===m.id)
    const changed={...model,enabled:true,price:7}
    await a('admin/models',changed)
    await a('admin/models',changed,409)
    await a('generate',task(user.id,m),409)
  } finally {finish()}
  const done=await running
  assert.equal(done.user.balance,10-m.price)
  assert.equal((await a('generate',order)).id,done.id)
  assert.equal((await a('ledger')).total,2)
  const current=(await a('admin/models')).models.find(it=>it.id===m.id)
  await a('admin/models',{...current,enabled:false})
  assert.ok(!(await a('catalog')).models.some(r=>r.id===m.id))
  await a('generate',task(user.id,current),409)
  const overview=await a('admin/overview?days=14')
  assert.equal(overview.totals.points,m.price)
  assert.equal(overview.totals.input,32)
  assert.equal(overview.trend.length,14)
})

test('invalid, unsupported, unchanged or interrupted jobs do not charge, results have seven fields',async t=>{
  const replies=[response({...target,bogus:1}),response({...target,time:1}),response(base),
    response({unsupported:true}),new Response('invalid'),new Response('',{status:429}),response(target)]
  const {client,store}=await start(t,{send:async()=>replies.shift()})
  const a=client(), {models,user}=await a('setup',admin)
  const m=models[0]
  await a('admin/adjust',{owner:user.id,delta:50,request:randomUUID(),note:'验证预留'})
  const edit=()=>task(user.id,m,{kind:'edit'})
  for (const [status,code] of [[422,'rules'],[422,'rules'],[422,'unchanged'],[422,'unsupported'],[502,'format'],[503,'limited']]) {
    assert.equal((await a('generate',edit(),status)).code,code)
    const {user:u}=await a('catalog')
    assert.equal(u.held,0)
    assert.equal(u.balance,50)
  }
  await a('generate',{...edit(),base:{...base,lives:0}},400)
  await a('generate',{...edit(),prompt:'云'.repeat(241)},400)
  await a('generate',{...edit(),forced:'avoid'},422)
  assert.equal((await a('ledger')).total,1)
  const count=await a('admin/jobs?filter=failed&size=2&page=2')
  assert.equal(count.total,7)
  assert.equal(count.rows.length,2)
  store.run("UPDATE jobs SET status='pending',created=? WHERE id=1",Date.now()-130000)
  store.maintenance()
  assert.equal((await a('result?id=1')).reason,'interrupted')
  assert.equal((await a('catalog')).user.held,0)
})

test('guided creation locks the selected game, releases mismatches and bills a valid result only once',async t=>{
  const selected={...base,mode:'tap',item:'bullseye',theme:'palace'}
  const result={...selected,time:60,target:6}
  const replies=[{...result,theme:'hellas'},{...result,item:'gem'},{...result,mode:'collect'},result]
  const calls=[]
  const {client}=await start(t,{send:async(url,init)=>{
    calls.push(JSON.parse(JSON.parse(init.body).messages[1].content))
    return response(replies.shift())
  }})
  const a=client(), {models,user}=await a('setup',admin)
  const model=models[0]
  await a('admin/adjust',{owner:user.id,delta:20,request:randomUUID(),note:'创作选择测试'})
  const guided=()=>task(user.id,model,{guided:true,prompt:'限时 60 秒，目标改为 6 个',base:selected,forced:'tap'})
  for(const invalid of [{kind:'edit'},{kind:'remix'},{forced:''},{forced:'collect'},{guided:'true'}]){
    await a('generate',{...guided(),...invalid},400)
  }
  assert.equal((await a('history')).total,0)
  for(let i=0;i<3;i++){
    const order=guided()
    assert.equal((await a('generate',order,422)).code,'rules')
    const replay=await a('generate',order)
    assert.deepEqual([replay.status,replay.cfg,replay.user.held,replay.user.balance],['failed',null,0,20])
    await a('generate',{...order,guided:undefined},409)
  }
  const order=guided()
  const done=await a('generate',order)
  assert.deepEqual(done.cfg,result)
  assert.equal((await a('generate',order)).id,done.id)
  assert.equal((await a('catalog')).user.balance,20-model.price)
  assert.equal((await a('ledger')).total,2)
  assert.equal(calls.length,4)
  assert.deepEqual(calls[0],{kind:'create',prompt:order.prompt,base:selected,forced:'tap',guided:true})
})

test('the simulated model detects a conflicting mode before the selected mode can hide it',async t=>{
  const {client}=await start(t,{demo:true})
  const a=client(), {models,user}=await a('demo',{})
  const order=task(user.id,models[0],{guided:true,base:target,forced:'tap',prompt:'改成躲避游戏'})
  assert.equal((await a('generate',order,422)).code,'rules')
  const current=(await a('catalog')).user
  assert.equal(current.balance,user.balance)
  assert.equal(current.held,0)
})

test('guided survival rejects an inactive target without charging and still accepts time changes',async t=>{
  const {client}=await start(t,{demo:true})
  const a=client(), {models,user}=await a('demo',{})
  const survival={...base,mode:'avoid',time:30}
  const create=prompt=>task(user.id,models[0],{guided:true,base:survival,forced:'avoid',prompt})
  const order=create('目标改为 5 个')
  const rejected=await a('generate',order,422)
  assert.equal(rejected.code,'rules')
  assert.match(rejected.error,/生存玩法.*目标.*未扣积分/)
  const replay=await a('generate',order)
  assert.deepEqual([replay.status,replay.cfg,replay.user.held,replay.user.balance],['failed',null,0,user.balance])
  const done=await a('generate',create('坚持 45 秒'))
  assert.deepEqual(done.cfg,{...survival,time:45})
  assert.equal(done.user.balance,user.balance-models[0].price)
})

test('operator settings and routing to each compatible endpoint with no live traffic',async t=>{
  const calls=[]
  const {client}=await start(t,{env:{...env,WEFT_COMPAT_URL:'https://example.invalid/chat/completions',WEFT_COMPAT_KEY:'simulation-only'},
    send:async(url,init)=>{
      const payload=JSON.parse(init.body)
      calls.push([new URL(url).hostname,payload.model,payload.messages.length,payload.response_format.type])
      return response(target)
    }})
  const a=client(),u=client()
  await a('setup',admin)
  await a('admin/models',{name:'自定义测试',channel:'compatible',upstream:'example/model',price:3,enabled:true,description:'测试线路'})
  const {models}=await a('admin/models')
  for (const m of models) await a('admin/probe',{model:m.id,revision:m.revision,request:randomUUID()})
  assert.equal((await a('admin/overview')).totals.calls,0)
  assert.equal((await a('ledger')).total,0)
  assert.deepEqual(calls.map(c=>c[0]),['api.deepseek.com','example.invalid','api.openai.com','api.deepseek.com'])
  assert.ok(calls.every((c,i)=>c[1]===models[i].upstream && c[2]===2 && c[3]==='json_object'))
  await a('admin/settings',{registration:true,gift:10,daily:1,online:true,revision:1})
  const c=await u('register',creator)
  assert.equal(c.user.balance,10)
  const first=await u('generate',task(c.user.id,models[0]))
  assert.equal(first.user.balance,8)
  await u('generate',task(c.user.id,models[0]),429)
  await a('admin/settings',{registration:false,gift:0,daily:60,online:false,revision:2})
  await u('generate',task(c.user.id,models[0]),503)
  await client()('register',{...creator,name:'测试关闭注册'},403)
})

test('network timeout, missing channel and no simulated accounts in live mode',async t=>{
  const {client}=await start(t,{env:{}})
  const a=client()
  assert.ok((await a('catalog')).models.every(m=>!m.ready))
  await a('demo',{},401)
  const channel=routes(env)
  const adapter=makeAdapter(channel,{},async(url,{signal})=>new Promise((resolve,reject)=>{
    signal.addEventListener('abort',()=>reject(signal.reason))
  }),20)
  await assert.rejects(()=>adapter({channel:'openai',upstream:'mock'},{},{}),e=>e.code==='timeout')
})
