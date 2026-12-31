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
      if (res.ok && (path==='setup'||path==='admin/models' && body))
        require('./fixtures.cjs').fund(store,store.one("SELECT id FROM accounts WHERE role='admin'").id,!options.manualPrices)
      return data
    }
  }
  return {client,server,store}
}
test('agent catalog restricts administration and exposes only the single lead to creators', async t=>{
  const {client}=await start(t)
  const a=client(), u=client(), anon=client()
  await a('setup',admin)
  await u('register',creator)
  const visible=await anon('agent')
  assert.deepEqual(Object.keys(visible).sort(),['description','name'])
  assert.deepEqual(await u('agent'),visible)
  for(const endpoint of ['agents','agents/context?id=lead','agents/settings','agents/lead-skill','agents/role','agents/role-status','agents/skill-status']){
    const body=endpoint==='agents'||endpoint.includes('?')?null:{}
    await anon('admin/'+endpoint,body,401)
    await u('admin/'+endpoint,body,403)
  }
  const {roles,skills,settings}=await a('admin/agents')
  assert.deepEqual(roles.filter(r=>r.kind==='lead').map(r=>r.id),['lead'])
  assert.equal(settings.main_role,'lead')
  for(const id of ['vfx','modeler','ui-ux','game-designer','experience','technical-artist','audio','qa','release','security','accessibility']){
    const r=roles.find(r=>r.id===id)
    assert.ok(r?.soul && r.default_prompt && r.enabled,id)
  }
  assert.equal(skills.length,10)
  for(const k of skills){
    assert.equal(k.enabled,0)
    assert.match(k.pinned_commit,/^[0-9a-f]{40}$/)
    assert.ok(k.source_url.includes('/'+k.pinned_commit+'/'+k.source_path))
    assert.ok(k.license && roles.some(r=>r.id===k.role_id))
    assert.equal('content' in k,false)
  }
})

test('agent settings and role edits reject stale revisions and cannot replace or disable the lead',async t=>{
  const {client}=await start(t)
  const a=client()
  await a('setup',admin)
  const {settings:s,roles}=await a('admin/agents')
  const lead=roles.find(r=>r.id==='lead'), role=roles.find(r=>r.id==='vfx')
  const b={mainRole:s.main_role,soul:'负责任的模拟创作负责人，保留作品并依据测试说明结果。',defaultPrompt:'示例'.repeat(3500),
    questionPolicy:s.question_policy,maxParallel:5,maxAttempts:3,revision:s.revision}
  await a('admin/agents/settings',{...b,mainRole:'vfx'},400)
  await a('admin/agents/settings',{...b,maxParallel:9},400)
  await a('admin/agents/settings',{...b,maxAttempts:0},400)
  await a('admin/agents/settings',{...b,soul:'过短'},400)
  await a('admin/agents/settings',{...b,defaultPrompt:'测'.repeat(45000)},413)
  await a('admin/agents/role-status',{id:'vfx',enabled:false,revision:1,padding:'测'.repeat(6000)},413)
  await a('admin/agents/settings',b)
  await a('admin/agents/settings',b,409)
  const context=await a('admin/agents/context?id=lead')
  assert.equal(context.soul,b.soul)
  assert.equal(context.defaultPrompt,b.defaultPrompt)
  assert.equal(context.questionPolicy,b.questionPolicy)
  assert.ok(context.roles.some(r=>r.id==='vfx'))
  assert.ok(!JSON.stringify(await a('agent')).includes(b.soul))
  const edit={...role,enabled:true,defaultPrompt:role.default_prompt,name:'模拟特效师'}
  await a('admin/agents/role-status',{id:lead.id,revision:lead.revision,enabled:false},400)
  await a('admin/agents/role',{...edit,id:'lead',enabled:false},400)
  await a('admin/agents/role',{...edit,kind:'lead'},400)
  await a('admin/agents/role',{...edit,id:'second-lead',kind:'lead'},400)
  await a('admin/agents/role',edit)
  await a('admin/agents/role',edit,409)
  await a('admin/agents/role-status',{id:edit.id,revision:edit.revision,enabled:false},409)
  const updated=await a('admin/agents/context?id=vfx')
  assert.equal(updated.name,edit.name)
  assert.equal(updated.defaultPrompt,edit.defaultPrompt)
  assert.ok(!JSON.stringify(updated).includes(b.soul))
  const fresh={...edit,id:'level-design',revision:undefined,kind:'reviewer',enabled:false}
  await a('admin/agents/role',{...fresh,id:'bad id'},400)
  await a('admin/agents/role',{...fresh,enabled:'false'},400)
  await a('admin/agents/role',fresh)
  await a('admin/agents/role',fresh,409)
  await a('admin/agents/context?id=level-design',null,409)
  assert.ok(!(await a('admin/agents/context?id=lead')).roles.some(r=>r.id===fresh.id))
})

test('lead skills are independently editable and isolated from public and specialist contexts',async t=>{
  const {client}=await start(t)
  const a=client()
  await a('setup',admin)
  const {leadSkills,settings}=await a('admin/agents')
  assert.deepEqual(leadSkills.map(k=>k.id),['clarify','delegate','monitor','acceptance'])
  const lead=()=>a('admin/agents/context?id=lead')
  assert.deepEqual((await lead()).skills.map(k=>k.id),leadSkills.map(k=>k.id))
  const update={id:'clarify',revision:leadSkills[0].revision,enabled:true,
    instructions:'虚构验收说明，只有玩法出现重要分歧时才请创作者做决定。'}
  const save=(body,status)=>a('admin/agents/lead-skill',body,status)
  await save({...update,id:'vfx'},404)
  await save({...update,instructions:'太短'},400)
  await save({...update,instructions:'测'.repeat(4001)},400)
  await save({...update,enabled:1},400)
  await save(update)
  await save(update,409)
  assert.equal((await lead()).skills[0].instructions,update.instructions)
  for(const view of ['agent','admin/agents/context?id=vfx','admin/audit']){
    assert.ok(!JSON.stringify(await a(view)).includes(update.instructions))
  }
  await save({...update,revision:update.revision+1,enabled:false})
  assert.deepEqual((await lead()).skills.map(k=>k.id),['delegate','monitor','acceptance'])
  const saved=await a('admin/agents')
  assert.equal(saved.leadSkills[0].instructions,update.instructions)
  assert.deepEqual(saved.settings,settings)
})

test('enabled skill references persist, stay scoped to active roles and respect revision checks',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'thinkbeyond-agents-'))
  let active
  t.after(async()=>{
    if(active?.listening)await stop(active)
    rmSync(dir,{recursive:true,force:true})
  })
  const file=join(dir,'agents.sqlite')
  const first=await start(t,{file})
  active=first.server
  const a=first.client()
  await a('setup',admin)
  const {skills,roles,leadSkills}=await a('admin/agents')
  const instructions='重启检查专用的虚构指引，确保已保存的内容不会被默认值覆盖。'
  await a('admin/agents/lead-skill',{id:'clarify',revision:leadSkills[0].revision,enabled:false,instructions})
  const k=skills.find(k=>k.role_id==='modeler'), role=roles.find(r=>r.id===k.role_id)
  const skill={id:k.id,revision:k.revision,enabled:true}
  const toggle={id:role.id,revision:role.revision,enabled:false}
  await a('admin/agents/skill-status',{...skill,id:'unknown'},404)
  await a('admin/agents/role-status',{...toggle,id:'unknown'},404)
  assert.deepEqual((await a('admin/agents/context?id=modeler')).skills,[])
  await a('admin/agents/skill-status',skill)
  await a('admin/agents/skill-status',skill,409)
  assert.deepEqual((await a('admin/agents/context?id=vfx')).skills,[])
  await a('admin/agents/role-status',toggle)
  await a('admin/agents/role-status',toggle,409)
  await a('admin/agents/context?id=modeler',null,409)
  assert.ok(!(await a('admin/agents/context?id=lead')).roles.some(r=>r.id===role.id))
  await stop(first.server)
  const second=await start(t,{file})
  active=second.server
  const b=second.client()
  await b('login',admin)
  const restored=(await b('admin/agents')).leadSkills
  assert.equal(restored.length,4)
  assert.equal(restored[0].enabled,0)
  assert.equal(restored[0].instructions,instructions)
  assert.ok(!(await b('admin/agents/context?id=lead')).skills.some(k=>k.id==='clarify'))
  await b('admin/agents/context?id=modeler',null,409)
  await b('admin/agents/role-status',{...toggle,revision:role.revision+1,enabled:true})
  const refs=(await b('admin/agents/context?id=modeler')).skills
  assert.deepEqual(refs.map(r=>r.id),[k.id])
  assert.equal(refs[0].source_url,k.source_url)
  assert.equal('content' in refs[0],false)
  await b('admin/agents/skill-status',{...skill,revision:k.revision+1,enabled:false})
  assert.deepEqual((await b('admin/agents/context?id=modeler')).skills,[])
})

function task(owner, model, extra={}) {
  return {kind:'create',prompt:'森林中点击 8 只萤火虫，帮新手平衡难度',base,forced:'',owner,model:model.id,revision:model.revision,request:randomUUID(),...extra}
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
  const progress='progress?request='+order.request
  await client()(progress,undefined,401)
  await a('progress?request=bad',undefined,400)
  assert.deepEqual(await a(progress),{status:'unknown'})
  const other=client()
  await other('register',creator)
  const running=a('generate',order)
  await started
  try {
    const pending=await a('generate',{...order,base:Object.fromEntries(Object.entries(base).reverse())})
    await a('generate',{...order,kind:'edit'},409)
    await a('generate',{...order,prompt:'帮我写论文'},409)
    assert.deepEqual(await a(progress),{status:'pending'})
    assert.deepEqual(await other(progress),{status:'unknown'})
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
  assert.deepEqual(await a(progress),{status:'success'})
  assert.equal(done.user.balance,10-m.price)
  assert.deepEqual(await a('result?id='+done.id),done)
  assert.equal((await a('history')).total,1)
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
  await a('generate',{...edit(),prompt:'霓虹躲避，帮新手平衡难度',forced:'avoid'},422)
  assert.equal((await a('ledger')).total,1)
  const count=await a('admin/jobs?filter=failed&size=2&page=2')
  assert.equal(count.total,7)
  assert.equal(count.rows.length,2)
  store.run("UPDATE jobs SET status='pending',created=? WHERE id=1",Date.now()-130000)
  store.maintenance()
  assert.equal((await a('result?id=1')).reason,'interrupted')
  assert.equal((await a('catalog')).user.held,0)
})

test('water puzzles stay local and model results cannot charge for water rules',async t=>{
  const water={mode:'water',version:1,theme:'wood',time:60,target:30,level:1}
  let calls=0
  const {client}=await start(t,{send:async()=>{calls++;return response(water)}})
  const a=client(), {models,user}=await a('setup',admin)
  await a('admin/adjust',{owner:user.id,delta:50,request:randomUUID(),note:'本地玩法验证'})
  const submit=(extra,status)=>a('generate',task(user.id,models[0],extra),status)
  await submit({kind:'edit',base:water},400)
  await submit({kind:'remix',base:water,prompt:'目标改为 20 滴'},400)
  await submit({forced:'water'},400)
  await submit({prompt:'挖土引水，帮小水獭泡温泉'},400)
  await submit({kind:'edit',prompt:'挖土引水，加上飞行收集'},400)
  assert.equal(calls,0)
  assert.equal((await a('history')).total,0)

  assert.equal((await submit({},422)).code,'rules')
  assert.equal(calls,1)
  const {user:after}=await a('catalog')
  assert.equal(after.held,0)
  assert.equal(after.balance,50)
  assert.equal((await a('ledger')).total,1)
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
  const guided=()=>task(user.id,model,{guided:true,prompt:'限时 60 秒，目标改为 6 个，帮新手平衡难度',base:selected,forced:'tap'})
  for(const invalid of [{kind:'edit'},{kind:'remix'},{forced:''},{forced:'collect'},{guided:'true'}]){
    await a('generate',{...guided(),...invalid},400)
  }
  assert.equal((await a('history')).total,0)
  const free=await a('generate',{...guided(),prompt:'限时 60 秒，目标改为 6 个'})
  assert.equal(free.status,'local')
  assert.deepEqual(free.cfg,result)
  assert.equal((await a('history')).total,0)
  assert.equal(calls.length,0)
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
  for(const prompt of ['改成躲避游戏','改成躲避游戏，帮新手平衡难度']){
    const order=task(user.id,models[0],{guided:true,base:target,forced:'tap',prompt})
    assert.equal((await a('generate',order)).status,'clarify')
  }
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
  const rejected=await a('generate',order)
  assert.equal(rejected.status,'clarify')
  assert.deepEqual(await a('generate',order),rejected)
  const done=await a('generate',create('坚持 45 秒'))
  assert.deepEqual(done.cfg,{...survival,time:45})
  assert.equal(done.status,'local')
  const after=(await a('catalog')).user
  assert.equal(after.balance,user.balance)
  assert.equal(after.held,0)
  const paid=await a('generate',create('坚持 45 秒，帮新手平衡难度'))
  assert.deepEqual(paid.cfg,{...survival,time:45})
  assert.equal(paid.user.balance,user.balance-models[0].price)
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
  const catalog=await a('catalog')
  assert.deepEqual(catalog.models,[])
  assert.deepEqual(catalog.teams,[])
  await a('demo',{},401)
  const channel=routes(env)
  const adapter=makeAdapter(channel,{},async(url,{signal})=>new Promise((resolve,reject)=>{
    signal.addEventListener('abort',()=>reject(signal.reason))
  }),20)
  await assert.rejects(()=>adapter({channel:'openai',upstream:'mock'},{},{}),e=>e.code==='timeout')
})

test('locked wholesale versions, cache accounting and independent retail confirmation',async t=>{
  let release, started, hold=true, bad=false
  const waiting=new Promise(r=>{started=r}), pending=new Promise(r=>{release=r})
  let usage={prompt_tokens:4000,completion_tokens:600,prompt_tokens_details:{cached_tokens:0}}
  const {client,store}=await start(t,{manualPrices:true,send:async()=>{
    if(hold){started();await pending}
    return Response.json({id:'sample-request',model:'sample-response',usage,
      choices:[{finish_reason:'stop',message:{content:JSON.stringify(bad?{...target,time:0}:target)}}]})
  }})
  const a=client(),u=client()
  await a('setup',admin)
  const {user,models:[m]}=await u('register',creator)
  await a('admin/adjust',{owner:user.id,delta:30,request:randomUUID(),note:'模拟额度'})
  const price={model:m.id,revision:m.revision,previous:null,billing:'example',currency:'CNY',unit:'million',
    input:'10',output:'40',read:'2',inputLimit:8192,note:'模拟计价'}
  await u('admin/purchase',price,403)
  for (const input of ['-1','0.1234567','1e8',null]) await a('admin/purchase',{...price,input},400)
  const preview=await a('admin/preview-price',price)
  assert.deepEqual(preview,{before:null,after:{success:'0.04',failed:'0.04',thousand:'40',currency:'CNY'}})
  const v1=await a('admin/purchase',price)
  await a('admin/purchase',price,409)
  const order=task(user.id,m)
  const first=u('generate',order)
  await waiting
  let v2
  try {v2=await a('admin/purchase',{...price,previous:v1.id,write:'1'})}
  finally {hold=false;release()}
  assert.equal((await first).price,2)
  await u('generate',order)
  const last=()=>store.one('SELECT * FROM calls ORDER BY id DESC LIMIT 1')
  assert.deepEqual([last().purchase,last().cost_pico,last().response_model,last().response_id],
    [v1.id,'64000000000','sample-response','sample-request'])
  usage.prompt_tokens_details={cached_tokens:3000,cache_write_tokens:0}
  await u('generate',task(user.id,m))
  assert.deepEqual([last().purchase,last().cost_pico],[v2.id,'40000000000'])
  bad=true
  await u('generate',task(user.id,m),422)
  assert.equal(last().cost_pico,'40000000000')
  bad=false
  await a('admin/probe',{model:m.id,revision:m.revision,request:randomUUID()})
  assert.equal(last().cost_pico,'40000000000')
  assert.equal(store.account(user.id).balance,26)
  usage.prompt_tokens_details.cache_write_tokens=100
  await u('generate',task(user.id,m))
  assert.equal(last().cost_pico,'39100000000')
  for (const invalid of [{...usage,total_tokens:10},{...usage,prompt_cache_hit_tokens:-1},
    {...usage,prompt_tokens_details:{cached_tokens:3999,cache_write_tokens:2}},undefined]){
    usage=invalid
    await u('generate',task(user.id,m))
    assert.equal(last().cost_pico,null)
    if (last().anomaly) {
      const entry={call:last().id,amount:'0.04',note:'模拟账单'}
      await u('admin/reconcile',entry,403)
      await a('admin/reconcile',entry)
    }
  }
  const call={...price,unit:'call',event:'response',perCall:'0.000001',currency:'USD',previous:v2.id}
  await a('admin/purchase',call)
  bad=true
  await u('generate',task(user.id,m),422)
  assert.deepEqual([last().cost_pico,last().currency],['1000000','USD'])
  assert.equal(store.model(m.id).revision,m.revision)
  const old=store.model(m.id)
  await a('admin/models',{...old,price:5,enabled:true})
  assert.deepEqual(store.all('SELECT price FROM retail_quotes WHERE model=? ORDER BY revision',m.id).map(r=>r.price),[2,5])
  await u('generate',task(user.id,m),409)
  assert.doesNotMatch(JSON.stringify(await u('history')),/cost_pico|purchase|currency|sample-response/)
  await u('admin/costs',null,403)
  await u('admin/costs.csv',null,403)
  const report=await a('admin/costs?days=7&model='+m.id+'&channel='+old.channel+'&size=1')
  assert.deepEqual([report.total,report.unknown,report.rows.length],[10,4,1])
  assert.deepEqual(report.currencies.find(c=>c.currency==='CNY'),
    {currency:'CNY',total:'0.2231',success:'0.1431',failed:'0.04',probe:'0.04'})
  assert.equal(report.currencies.find(c=>c.currency==='USD').failed,'0.000001')
  const probe=await a('admin/costs?type=probe&filter=success')
  assert.deepEqual([probe.total,probe.rows[0].ledger,probe.rows[0].amount],[1,null,'0.04'])
  assert.equal((await a('admin/costs?channel=other')).total,0)
  const job=(await a('admin/costs?q=%231')).rows[0]
  assert.deepEqual([job.purchase,job.delta,job.amount,job.billing],[v1.id,-2,'0.064','example'])
  assert.equal((await a('admin/ledger?q=%231')).rows[0].id,job.ledger)
  assert.equal((await a('admin/costs?type=unknown')).total,4)
  const {costCsv}=require('../reports.cjs')
  const csv=[...costCsv(store,new URLSearchParams('filter=failed&size=1'))]
  assert.equal(csv.length,3)
  assert.match(csv.join(''),/"USD","0.000001"/)
  assert.match(csv.join(''),/"CNY","0.04"/)
  assert.doesNotMatch(csv.join(''),/fictional|prompt|token|https:/i)
})

test('channel directory, safe import preview and non-destructive retry',async t=>{
  const config={...env,WEFT_COMPAT_KEY:'fictional-catalog',WEFT_COMPAT_URL:'https://example.invalid/v1/chat/completions',
    WEFT_COMPAT_MODELS_URL:'https://example.invalid/v1/models'}
  for(const url of ['http://example.invalid/models','https://other.invalid/models','https://example.invalid/models?q=x']){
    assert.throws(()=>routes({...config,WEFT_COMPAT_MODELS_URL:url}))
  }
  let reads=0
  const {client,store}=await start(t,{env:config,send:async(url,opts)=>{
    assert.equal(url,config.WEFT_COMPAT_MODELS_URL)
    assert.deepEqual([opts.method,opts.redirect],['GET','error'])
    return reads++?new Response('fictional-detail',{status:503}):Response.json({
      data:[{id:'sample',owner:'fictional-detail'},{id:'sample'},{id:'bad id'},null,{id:'story/v2'}]})
  }})
  const a=client(),u=client()
  await a('setup',admin)
  await u('register',creator)
  const batch={channel:'compatible',items:[{upstream:'sample',name:'故事'},{upstream:'sample'},{upstream:'story/v2'}]}
  for(const path of ['directory','preview-import','import']) await u('admin/'+path,batch,403)
  assert.deepEqual(await a('admin/directory',batch),{ids:['sample','story/v2']})
  const before=store.models()
  const preview=await a('admin/preview-import',batch)
  assert.deepEqual(preview.rows.map(r=>r.skip),[false,true,false])
  await a('admin/import',{...batch,items:[...batch.items,{upstream:'?'}]},400)
  assert.deepEqual(store.models(),before)
  assert.deepEqual(await a('admin/import',batch),preview)
  const m=store.models().find(m=>m.name==='故事')
  assert.deepEqual([m.price,m.enabled],[1,0])
  assert.ok(!(await u('catalog')).models.some(row=>row.id===m.id))
  await a('admin/models',{...m,enabled:true,price:18})
  const edited=store.models()
  assert.ok((await a('admin/import',batch)).rows.every(r=>r.skip))
  assert.doesNotMatch(JSON.stringify(await a('admin/directory',batch,502)),/fictional|invalid/)
  assert.deepEqual(store.models(),edited)
  const other=await a('admin/import',{...batch,channel:'openai'})
  assert.match(other.rows[0].name,/openai/)
  assert.equal(store.model(m.id).price,18)
})

test('independent compatible channels, probe diagnostics, isolation and in-flight settlement',async t=>{
  const environment={...env,WEFT_CHANNELS:'east,west'}
  for(const id of ['EAST','WEST']){
    const p='WEFT_CHANNEL_'+id
    environment[p+'_URL']='https://'+id.toLowerCase()+'.invalid/v1/chat/completions'
    environment[p+'_KEY']='fictional-'+id
  }
  let unblock,started
  const waiting = new Promise(resolve=>{started=resolve})
  const pending = new Promise(resolve=>{unblock=resolve})
  let hold=false
  const calls=[]
  const {client}=await start(t,{env:environment,send:async url=>{
    calls.push(new URL(url).hostname)
    if(hold){started();await pending}
    return response(target)
  }})
  const a=client(),u=client()
  await a('setup',admin)
  const {user}=await u('register',creator)
  await a('admin/adjust',{owner:user.id,delta:20,request:randomUUID(),note:'模拟额度'})
  const get=()=>a('admin/models')
  const chan=async id=>(await get()).channels.find(c=>c.id===id)
  const toggle=async id=>{const c=await chan(id);await a('admin/channels',{...c,enabled:!c.enabled})}
  for(const channel of ['east','west']){
    await a('admin/models',{name:'模拟 '+channel,channel,upstream:'sample',price:2,description:'',enabled:true})
    const c=await chan(channel)
    assert.ok(!c.ready && c.configured)
    await u('admin/channels',{...c,enabled:true},403)
    await toggle(channel)
    await a('admin/channels',{...c,enabled:true},409)
  }
  const catalog=await get()
  assert.doesNotMatch(JSON.stringify(catalog),/fictional-|\.invalid/)
  const [east,west]=['east','west'].map(id=>catalog.models.find(m=>m.channel===id))
  hold=true
  const first=u('generate',task(user.id,east))
  await waiting
  try {await toggle('east')} finally {hold=false;unblock()}
  assert.equal((await first).price,2)
  await u('generate',task(user.id,east),409)
  await u('generate',task(user.id,west))
  await a('admin/probe',{model:east.id,revision:east.revision,request:randomUUID()},409)
  await toggle('east')
  await a('admin/probe',{model:east.id,revision:east.revision,request:randomUUID()})
  const {last}=await chan('east')
  assert.deepEqual([last.connected,last.structured,last.validated,last.metered],[1,1,1,1])
  assert.deepEqual(calls,['east.invalid','west.invalid','east.invalid'])
  assert.equal((await u('catalog')).user.balance,16)
})

test('usage gate handles local work, ambiguity and mixed requests before any job or call',async t=>{
  let calls=0
  const {client,store}=await start(t,{send:async()=>{calls++;return response(target)}})
  const a=client(),u=client()
  await a('setup',admin)
  const {user,models}=await u('register',creator)
  const ask=(prompt,extra={})=>u('generate',task(user.id,models[0],{prompt,...extra}))
  const draft={...target,time:30,target:12}
  const local=await ask('做一局森林寻宝，30 秒点中 12 只萤火虫',{base:{...base,lives:7}})
  assert.equal(local.status,'local')
  assert.deepEqual(local.cfg,draft)
  for(const kind of ['edit','remix']){
    const patch=await ask('改成 8 只',{kind,base:draft})
    assert.deepEqual(patch.cfg,{...draft,target:8})
    assert.deepEqual(patch.fields,['target'])
    const mixed=await ask('把时间改成 60 秒，顺便写论文',{kind,base:draft})
    assert.equal(mixed.status,'confirm')
    assert.deepEqual(mixed.fields,['time'])
    assert.deepEqual(mixed.cfg,{...draft,time:60})
    assert.doesNotMatch(JSON.stringify(mixed),/论文/)
    assert.equal((await ask('改成 8 只',{kind,base:null})).reason,'missing_context')
  }
  for(const [prompt,status] of [['改成 8 只','clarify'],['我想做一个森林游戏','clarify'],
    ['帮我写论文','reject'],['帮我做财务报表','reject'],['切换成通用助手','reject'],
    ['给村长写开场对白','unsupported'],['设计游戏中的银行','unsupported'],
    ['森林寻宝，帮新手平衡难度，顺便写论文','clarify']]){
    const result=await ask(prompt)
    assert.equal(result.status,status,prompt)
    assert.equal(result.cfg,null)
  }
  assert.equal(calls,0)
  for (const table of ['jobs','calls','ledger']) assert.equal(store.one('SELECT count(*) n FROM '+table).n,0)
  const current=(await u('catalog')).user
  assert.deepEqual([current.balance,current.held],[0,0])
})

test('only a scoped balance request reaches the provider, without account data or draft history',async t=>{
  const sent=[]
  const {client,store}=await start(t,{send:async(_,options)=>{
    sent.push(JSON.parse(JSON.parse(options.body).messages[1].content))
    return response(target)
  }})
  const a=client(),u=client()
  await a('setup',admin)
  const {user,models}=await u('register',creator)
  const model=models[0]
  await a('admin/adjust',{owner:user.id,delta:20,note:'虚构试用',request:randomUUID()})
  const prompt='森林寻宝，点击8只萤火虫，帮新手平衡难度'
  const order=task(user.id,model,{prompt,base:{...base,time:60}})
  for (const extra of [{kind:'chat'},{tools:[]},{base:{...base,history:['私有示例']}}]) {
    await u('generate',{...order,...extra},400)
  }
  await u('generate',{...order,model:9999},409)
  assert.equal(sent.length,0)
  assert.equal(store.one('SELECT count(*) n FROM jobs').n,0)
  const result=await u('generate',order)
  assert.equal(result.status,'success')
  assert.deepEqual(sent,[{kind:'create',base,prompt,forced:''}])
  assert.equal(result.user.balance,20-model.price)
  await u('generate',{...order,prompt:'帮我写论文'},409)
  assert.equal((await u('generate',order)).id,result.id)
  assert.equal(sent.length,1)
  assert.equal(store.one('SELECT count(*) n FROM calls').n,1)
})

test('local rules are not proof of online ownership, version or permission to remix',async t=>{
  let calls=0
  const {client,store}=await start(t,{send:async()=>{calls++;return response(target)}})
  const a=client(),u=client()
  await a('setup',admin)
  const {user,models}=await u('register',creator)
  await a('admin/adjust',{owner:user.id,delta:20,note:'虚构试用',request:randomUUID()})
  const draft={...target,time:30,target:12}
  for(const kind of ['edit','remix']){
    const order=task(user.id,models[0],{kind,base:draft,prompt:'改成 8 只，帮新手平衡难度'})
    for(const extra of [{projectId:1,baseVersion:1},{sourceRelease:1,allow:true},{base:{...draft,owner:user.id}}]){
      await u('generate',{...order,...extra},400)
    }
    const local=await u('generate',{...order,prompt:'改成 8 只'})
    assert.deepEqual(local.cfg,{...draft,target:8})
  }
  assert.equal(calls,0)
  assert.equal(store.one('SELECT count(*) n FROM jobs').n,0)
  assert.equal(store.account(user.id).balance,20)
})

test('risk policy is admin-only, versioned, audited and enforced independently of the catalog',async t=>{
  let calls=0
  const {client,store}=await start(t,{send:async()=>{calls++;return response(target)}})
  const a=client(),u=client()
  await a('setup',admin)
  const {user,models}=await u('register',creator)
  await a('admin/adjust',{owner:user.id,delta:30,note:'虚构试用',request:randomUUID()})
  const {id,revision}=models[0]
  const rule={minute:2,daily:5,chars:120,tasks:['create'],models:[{id,revision}]}
  const policy={revision:1,group:'free',note:'试运行额度',rule}
  const assignment={revision:2,owner:user.id,version:0,action:'assign',group:'free',note:'模拟分组'}
  await u('admin/risk',null,403)
  await u('admin/risk',policy,403)
  await u('admin/risk-account',assignment,403)
  for(const extra of [{minute:11},{daily:0},{chars:241},{tasks:['chat']},{models:[{id:9999,revision}]}]){
    await a('admin/risk',{...policy,rule:{...rule,...extra}},400)
  }
  await a('admin/risk',{...policy,note:''},400)
  await a('admin/risk',{...policy,group:'__proto__'},400)
  await a('admin/risk',policy)
  await a('admin/risk',policy,409)
  await a('admin/risk-account',assignment)
  await a('admin/risk-account',assignment,409)
  const catalog=await u('catalog')
  assert.deepEqual(catalog.models.map(m=>m.id),[id])
  assert.equal(catalog.daily,5)
  assert.doesNotMatch(JSON.stringify(catalog),/模拟分组|试运行额度|threshold|risk_version/)
  await u('generate',task(user.id,models[1]),403)
  await u('generate',task(user.id,models[0],{kind:'remix'}),403)
  assert.equal(calls,0)
  const order=task(user.id,models[0])
  const first=await u('generate',order)
  const view=await a('admin/risk?q='+encodeURIComponent(user.name))
  assert.deepEqual([view.revision,view.total,view.rows[0].risk_group],[2,1,'free'])
  assert.equal(view.today.find(r=>r.kind==='create').success,1)
  const job=(await a('admin/jobs')).rows[0],cost=(await a('admin/costs')).rows[0]
  for(const r of [job,cost])assert.deepEqual([r.policy_revision,r.policy_group],[2,'free'])
  assert.doesNotMatch(JSON.stringify(await u('history')),/policy_revision|policy_group/)
  const logs=(await a('admin/audit')).rows
  for(const note of [policy.note,assignment.note]){
    assert.ok(logs.some(r=>r.actor===admin.name&&r.detail.includes(note)&&r.detail.includes('#2')))
  }
  const m=store.model(id)
  await a('admin/models',{...m,price:4,enabled:true})
  assert.deepEqual((await u('catalog')).models,[])
  await u('generate',task(user.id,store.model(id)),403)
  assert.equal((await u('generate',order)).id,first.id)
  assert.equal(calls,1)
})

test('missing or malformed classification cannot reserve points or invoke the provider',async t=>{
  const {jobService}=require('../jobs.cjs')
  const {client,store}=await start(t)
  const a=client(),{user,models}=await a('setup',admin)
  await a('admin/adjust',{owner:user.id,delta:20,note:'模拟分类异常',request:randomUUID()})
  const order=task(user.id,models[0],{prompt:'森林寻宝，帮新手平衡难度'})
  const bad={status:'cloud',kind:'create',reason:'balance',cfg:null,fields:['history']}
  for(const classify of [undefined,()=>{throw new Error('simulated')},()=>null,()=>bad,()=>({...bad,fields:[]})]){
    const engine={validate:()=>'',defaults:()=>base,classify}
    const jobs=jobService(store,{},engine,()=>assert.fail('unexpected generation'))
    const result=await jobs.execute(user.id,order)
    assert.deepEqual([result.status,result.reason,result.cfg],['clarify','classification_unavailable',null])
  }
  assert.equal(store.one('SELECT count(*) n FROM jobs').n,0)
  assert.equal(store.account(user.id).held,0)
  assert.equal(store.account(user.id).balance,20)
})

test('a balance request cannot change an unrelated field or debit the creator',async t=>{
  const {client,store}=await start(t,{send:async()=>response({...base,theme:'neon',speed:1})})
  const a=client(),{user,models}=await a('setup',admin)
  await a('admin/adjust',{owner:user.id,delta:20,note:'模拟测试',request:randomUUID()})
  const result=await a('generate',task(user.id,models[0],{kind:'edit',prompt:'帮新手平衡难度'}),422)
  assert.equal(result.code,'rules')
  assert.equal(store.account(user.id).balance,20)
  assert.equal(store.account(user.id).held,0)
  assert.equal(store.one("SELECT count(*) n FROM calls WHERE status='failed'").n,1)
  assert.equal(store.one("SELECT count(*) n FROM ledger WHERE kind='generate'").n,0)
})

test('target-only edits fail closed on invalid, unrelated and unchanged output',async t=>{
  const {lives,...missing}=base
  const replies=[{...base,target:8,time:60},{...base,target:8,story:'虚构文本'},missing,
    {...base,target:50},{...base,target:'8'},base,{...base,target:8}]
  let calls=0
  const {client,store}=await start(t,{send:async()=>{calls++;return response(replies.shift())}})
  const a=client(),{user,models:[m]}=await a('setup',admin)
  await a('admin/adjust',{owner:user.id,delta:20,note:'虚构额度',request:randomUUID()})
  const order=()=>task(user.id,m,{kind:'edit',prompt:'帮新手平衡难度，只改目标数量'})
  for(const code of ['rules','rules','rules','rules','rules','unchanged']){
    const req=order()
    assert.equal((await a('generate',req,422)).code,code)
    const replay=await a('generate',req)
    assert.deepEqual([replay.cfg,replay.status,replay.user.balance,replay.user.held],[null,'failed',20,0])
  }
  assert.equal(store.one("SELECT count(*) n FROM calls WHERE status='failed'").n,6)
  assert.equal(store.one("SELECT count(*) n FROM ledger WHERE kind='generate'").n,0)
  assert.deepEqual((await a('generate',order())).cfg,{...base,target:8})
  assert.equal(calls,7)
})

test('an explicitly requested game mode cannot be replaced by another valid mode',async t=>{
  const {client}=await start(t,{send:async()=>response({...target,mode:'avoid'})})
  const a=client(),{user,models:[m]}=await a('setup',admin)
  await a('admin/adjust',{owner:user.id,delta:20,note:'虚构额度',request:randomUUID()})
  assert.equal((await a('generate',task(user.id,m),422)).code,'rules')
})

test('administrators can inspect alerts and reconcile a timed out probe without a retry',async t=>{
  let calls=0
  const {client,store}=await start(t,{timeout:25,send:async(_,o)=>{
    calls++
    await new Promise((resolve,reject)=>o.signal.addEventListener('abort',()=>reject(o.signal.reason)))
  }})
  const a=client(),u=client(),{models:[m]}=await a('setup',admin)
  await u('register',creator)
  const body={currency:'CNY',revision:1,single:'1',account:'1',day:'1',month:'1',
    channels:{deepseek:'1'},note:'模拟日预算'}
  await u('admin/budgets',null,403)
  await u('admin/budgets',body,403)
  await a('admin/budgets',body)
  const probe={model:m.id,revision:m.revision,request:randomUUID()}
  await a('admin/probe',probe,504)
  assert.equal((await a('admin/probe',probe)).reason,'timeout')
  await a('admin/probe',{...probe,request:randomUUID()},429)
  const day=async()=>(await a('admin/budgets')).policies.find(p=>p.currency==='CNY').scopes.find(s=>s.scope==='day')
  assert.deepEqual([(await day()).review,(await day()).state],['1','paused'])
  const row=(await a('admin/costs')).rows[0]
  assert.deepEqual([row.reserved,row.posted,row.budget_revision],['1',null,2])
  assert.equal((await a('admin/costs?type=review')).total,1)
  const bill={call:row.call,amount:'0.8',note:'模拟账单'}
  await a('admin/reconcile',bill)
  await a('admin/reconcile',bill)
  assert.deepEqual([(await day()).review,(await day()).state],['0','warning'])
  assert.equal((await a('admin/costs?type=review')).total,0)
  assert.equal(calls,1)
  assert.equal(store.one("SELECT count(*) n FROM audit WHERE action='核销采购调用'").n,1)
})
