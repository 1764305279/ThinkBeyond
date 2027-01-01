'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const {randomUUID} = require('node:crypto')
const {openStore} = require('../store.cjs')
const {jobService} = require('../jobs.cjs')
const {makeAdapter} = require('../providers.cjs')
const risk = require('../risk.cjs')
const base = {theme:'wood',mode:'tap',target:12,lives:3,time:30,speed:2,item:'light'}
const engine = {defaults:()=>base,validate:()=>'',classify:(_,kind)=>({
  kind,status:'cloud',reason:'balance',fields:['target'],cfg:null
})}

function fixture(t,ready=true) {
  const channels = {deepseek:{ready},openai:{ready:false}}
  const s = openStore(':memory:',channels)
  t.after(()=>s.db.close())
  const admin = s.insertUser('测试运营','disabled','admin',0)
  const owner = s.insertUser('测试创作者','disabled','user',500)
  const accounts = ['compatible','openai'].map((protocol,i)=>({
    name:'测试账号'+i,protocol,url:'https://mock'+i+'.invalid/v1/chat/completions',
    apiKey:'fictional-only-'+i,enabled:true
  }))
  const rules = [11,12].map(price=>({name:'测试规则'+price,unit:'call',billingEvent:'success',price,enabled:true}))
  const groups = accounts.map((account,i)=>({
    name:'测试分组'+i,upstream:'mock-model-'+i,accountId:i+1,pricingId:i+1,enabled:true
  }))
  accounts.forEach(a=>s.saveAccount(admin,a))
  rules.forEach(p=>s.savePricing(admin,p))
  groups.forEach(g=>s.saveGroup(admin,g))
  const bindings = [{role:'lead',group:2},{role:'game-designer',group:1}]
  const team = {name:'测试团队',roles:['game-designer'],bindings,model:s.models()[0].id,enabled:true}
  const save = patch=>s.saveTeam(admin,{...team,...patch})
  const list = ()=>risk.catalog(s,s.account(owner),s.config()).teams
  const order = ()=>({team:list()[0].id,revision:list()[0].revision,owner,kind:'create',
    request:randomUUID(),prompt:'森林寻宝，帮新手平衡难度',base})
  const run = generate=>jobService(s,channels,engine,generate).execute
  return {s,admin,owner,accounts,rules,groups,bindings,save,list,order,run,channels,team}
}

test('each stage uses its own provider, while quote, hold and one final debit agree',async t=>{
  const {s,owner,accounts,save,list,order,run,channels} = fixture(t)
  save()
  const request = order(), calls = []
  assert.equal(list()[0].price,23)
  assert.deepEqual(Object.keys(list()[0]).sort(),['description','id','members','name','price','revision'])
  const execute = run(makeAdapter(channels,engine,async (url,options)=>{
    const body=JSON.parse(options.body), input=JSON.parse(body.messages[1].content)
    const index=calls.length
    calls.push([url,options.headers.Authorization==='Bearer '+accounts[index].apiKey,body.model,
      input.agent.id,input.proposal?.target,s.account(owner).held,body.store,
      /computeGroup|computePrice|fictional-only/.test(options.body)])
    return Response.json({choices:[{finish_reason:'stop',message:{content:JSON.stringify({...base,target:9-index})}}],
      usage:{prompt_tokens:100,completion_tokens:30}})
  },1000,s.resolveRoute))
  const receipt = await execute(owner,request)
  assert.deepEqual([receipt.price,receipt.cfg.target,s.account(owner).balance,s.account(owner).held],[23,8,477,0])
  assert.deepEqual(calls,[
    [accounts[0].url,true,'mock-model-0','game-designer',undefined,23,undefined,false],
    [accounts[1].url,true,'mock-model-1','lead',9,23,false,false]
  ])
  assert.deepEqual(s.all('SELECT * FROM calls ORDER BY attempt').map(c=>[c.agent_role,c.compute_group,c.purchase,c.compute_points]),
    [['game-designer',1,null,11],['lead',2,null,12]])
  assert.deepEqual(await execute(owner,request),receipt)
  assert.equal(calls.length,2)
  assert.equal(s.one("SELECT count(*) n FROM ledger WHERE kind='generate'").n,1)
})

test('custom teams work without a configured legacy channel but still require model authorization',async t=>{
  const {s,owner,save,list,order,run,team} = fixture(t,false)
  assert.throws(()=>save({bindings:[]}))
  save()
  assert.deepEqual(s.catalog(),[])
  assert.ok(s.agentConfig().computeModels.some(m=>m.id===team.model))
  const request=order()
  s.run("UPDATE accounts SET risk_group='free' WHERE id=?",owner)
  assert.deepEqual(list(),[])
  const execute=run(async()=>({...base,target:9}))
  await assert.rejects(execute(owner,request),{status:403})
  s.run("UPDATE accounts SET risk_group='default',balance=22 WHERE id=?",owner)
  await assert.rejects(execute(owner,request),{code:'balance'})
  assert.equal(s.one('SELECT count(*) n FROM calls').n,0)
  s.run('UPDATE accounts SET balance=23 WHERE id=?',owner)
  assert.equal((await execute(owner,request)).user.balance,0)
  s.saveModel({...s.model(team.model),enabled:false},1)
  assert.deepEqual(list(),[])
})

test('account reads are redacted, blank edits preserve keys only for the same endpoint and stale writes fail',t=>{
  const {s,admin,accounts} = fixture(t)
  assert.doesNotMatch(JSON.stringify([s.computeConfig(),s.agentConfig(),s.all('SELECT * FROM audit')]),/fictional-only|api_key|apiKey/)
  const edit={...accounts[0],id:1,revision:1,apiKey:''}
  s.saveAccount(admin,edit)
  assert.equal(s.accounts()[0].configured,true)
  assert.throws(()=>s.saveAccount(admin,edit),{status:409})
  assert.throws(()=>s.saveAccount(admin,{...edit,revision:2,url:'https://other.invalid/chat'}))
  for (const url of ['http://mock.invalid/chat','https://mock.invalid/','https://mock.invalid/chat?a',
    'https://mock.invalid/chat#','https://name@mock.invalid/chat','https://mock.invalid/chat?','https:mock.invalid/chat']) {
    assert.throws(()=>s.saveAccount(admin,{...accounts[0],name:'无效地址',url}),{status:400})
  }
  assert.throws(()=>s.saveAccount(admin,{...accounts[0],name:'无效协议',protocol:'other'}))
})

test('partial bindings are rejected and a shared group is charged for every selected role',async t=>{
  const {s,owner,save,bindings,list,order,run} = fixture(t)
  for (const invalid of [null,{},bindings.slice(1),[bindings[0],bindings[0]],[bindings[0],{role:'missing',group:2}],
    [bindings[0],{role:'game-designer',group:44}]]) assert.throws(()=>save({bindings:invalid}))
  const roles=['game-designer','experience','qa']
  save({roles,bindings:[...roles,'lead'].map(role=>({role,group:1}))})
  const stages=[]
  assert.equal(list()[0].price,44)
  await run(async (m,input)=>{stages.push([m.channel,input.agent.id]);return {...base,target:9}})(owner,order())
  assert.deepEqual(stages,[...roles,'lead'].map(role=>['compute:1',role]))
  assert.equal(s.account(owner).balance,456)
})

test('same-price changes invalidate the quote even mid-job, disabled dependencies hide teams',async t=>{
  const {s,admin,owner,groups,accounts,rules,save,list,order,run} = fixture(t)
  save()
  const before=order()
  s.saveGroup(admin,{...groups[1],id:2,revision:1,upstream:'changed'})
  await assert.rejects(run(async()=>base)(owner,before),{code:'stale'})
  const request=order()
  await assert.rejects(run(async()=>{
    s.saveAccount(admin,{...accounts[1],id:2,revision:1,apiKey:'mock-rotated'})
    return base
  })(owner,request),{code:'stale'})
  assert.equal(s.one('SELECT count(*) n FROM calls').n,1)
  assert.equal(s.account(owner).balance,500)
  assert.equal(s.account(owner).held,0)
  s.savePricing(admin,{...rules[1],id:2,revision:1,enabled:false})
  assert.deepEqual(list(),[])
  assert.throws(()=>save({name:'不可用团队'}))
})

test('token rates round once per stage, cap at the disclosed price and release unused points',async t=>{
  const {s,admin,owner,rules,save,list,order,run} = fixture(t)
  const rule={...rules[0],id:1,revision:1,unit:'token'}
  assert.throws(()=>s.savePricing(admin,rule))
  s.savePricing(admin,{...rule,inputRate:10000,outputRate:20000})
  save()
  assert.equal(list()[0].priceCap,true)
  assert.equal(list()[0].price,23)
  const execute=input=>run(async (_,agent,usage)=>{
    Object.assign(usage,{complete:true,input,output:30})
    return base
  })(owner,order())
  assert.equal((await execute(100)).price,14)
  assert.equal((await execute(5000)).price,23)
  await assert.rejects(execute(null),{code:'usage'})
  assert.equal(s.account(owner).balance,463)
  assert.equal(s.account(owner).held,0)
})

test('complete responses can be metered for an invalid last stage without charging the creator',async t=>{
  const {s,admin,owner,rules,save,order,run} = fixture(t)
  s.savePricing(admin,{...rules[1],id:2,revision:1,billingEvent:'response'})
  save()
  const request=order()
  const execute=run(async (_,input,usage)=>{
    usage.complete=true
    return input.agent.id==='lead'?{...base,target:99}:base
  })
  await assert.rejects(execute(owner,request),{code:'rules'})
  assert.equal((await execute(owner,request)).status,'failed')
  assert.equal(s.one('SELECT compute_points FROM calls WHERE attempt=2').compute_points,12)
  assert.equal(s.account(owner).balance,500)
  assert.equal(s.account(owner).held,0)
  assert.equal(s.one("SELECT count(*) n FROM ledger WHERE kind='generate'").n,0)
})
