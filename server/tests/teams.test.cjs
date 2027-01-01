'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const {randomUUID} = require('node:crypto')
const {openStore} = require('../store.cjs')
const {jobService} = require('../jobs.cjs')
const risk = require('../risk.cjs')
const {fund} = require('./fixtures.cjs')

const base = {theme:'wood',mode:'tap',target:12,lives:3,time:30,speed:2,item:'light'}
const engine = {defaults:()=>base,validate:()=>'',classify:(_,kind)=>({
  kind,status:'cloud',reason:'balance',fields:['target'],cfg:null
})}
function setup(t) {
  const channels={deepseek:{ready:true},openai:{ready:false}}
  const store=openStore(':memory:',channels)
  t.after(()=>store.db.close())
  const admin=store.insertUser('测试运营','disabled','admin',500)
  const owner=store.insertUser('测试创作者','disabled','user',500)
  fund(store,admin)
  const model=store.models()[0]
  const save=patch=>store.transaction(()=>store.saveTeam(admin,{
    name:'森林策划组',description:'适合初次创作',roles:['game-designer'],enabled:true,
    model:model.id,...patch
  }))
  const list=()=>risk.catalog(store,store.account(owner),store.config()).teams
  const order=()=>({team:list()[0].id,revision:list()[0].revision,owner,kind:'create',
    request:randomUUID(),prompt:'森林寻宝，帮新手平衡难度',base})
  const run=generate=>jobService(store,channels,engine,generate).execute
  return {channels,store,owner,model,save,list,order,admin,run}
}

test('public selection requires an explicit, enabled, fully configured and authorized team',t=>{
  const {list,save,store,admin,model,channels,owner}=setup(t)
  assert.deepEqual(list(),[])
  assert.ok(!store.catalog().some(row=>!row.ready))
  for(const roles of [[],['lead'],['experience','experience'],['absent']])assert.throws(()=>save({roles}))
  assert.throws(()=>save({model:2}))
  save()
  const [team]=list()
  assert.equal(team.name,'森林策划组')
  assert.deepEqual(Object.keys(team).sort(),['description','id','members','name','price','revision'])
  assert.deepEqual(team.members,['游戏策划 Agent','主要负责人 Agent'])
  assert.equal(team.price,model.price)
  const old=store.agentConfig().teams[0]
  save({...old,enabled:false})
  assert.deepEqual(list(),[])
  assert.throws(()=>save({...old,enabled:true}))
  save({...store.agentConfig().teams[0],enabled:true})
  channels.deepseek.ready=false
  assert.deepEqual(list(),[])
  channels.deepseek.ready=true
  store.setChannel({id:'deepseek',revision:0,enabled:false},admin)
  assert.deepEqual(list(),[])
  store.setChannel({id:'deepseek',revision:1,enabled:true},admin)
  assert.equal(list().length,1)
  store.run("UPDATE accounts SET risk_group='free' WHERE id=?",owner)
  assert.deepEqual(list(),[])
  store.run("UPDATE accounts SET risk_group='default' WHERE id=?",owner)
  store.changeAgentRoleStatus(admin,{id:'game-designer',revision:1,enabled:false})
  assert.deepEqual(list(),[])
})

test('character direction is opt-in, ordered before modeling, private and removable', async t=>{
  const {store,admin,save,list,order,owner,run}=setup(t)
  const id='tb-character'
  const original=store.agentContext(id)
  assert.match(original.defaultPrompt,/正侧背/)
  assert.match(original.defaultPrompt,/七字段/)
  assert.match(original.defaultPrompt,/GLB/)
  assert.match(original.defaultPrompt,/Rust/)
  assert.deepEqual(original.skills,[])
  assert.ok(store.agentContext('lead').roles.some(role=>role.id===id))
  assert.ok(!store.agentContext('modeler').defaultPrompt.includes('tb-character'))
  assert.deepEqual(list(),[])
  const roles=[id,'modeler','technical-artist']
  save({roles})
  const [team]=list()
  assert.deepEqual(team.members,['三维角色美术 Agent','Three.js 建模 Agent','技术美术 Agent','主要负责人 Agent'])
  assert.ok(!JSON.stringify(team).includes(original.defaultPrompt))
  const seen=[]
  const execute=run(async (_,input,usage)=>{
    seen.push(input.agent.id)
    if(input.agent.id===id)assert.equal(input.agent.defaultPrompt,original.defaultPrompt)
    else assert.equal(input.proposal.target,9)
    if(input.agent.id==='lead')assert.deepEqual(input.agent.roles.map(role=>role.id),roles)
    Object.assign(usage,{complete:true,connected:1,input:100,output:30})
    return {...base,target:9}
  })
  const result=await execute(owner,order())
  assert.deepEqual(seen,[...roles,'lead'])
  assert.deepEqual(result.cfg,{...base,target:9})
  const role=store.agentConfig().roles.find(r=>r.id===id)
  const edited=original.defaultPrompt+' 保留本项目的色板。'
  store.saveAgentRole(admin,{...role,defaultPrompt:edited,enabled:true})
  assert.notEqual(list()[0].revision,team.revision)
  assert.equal(store.agentContext(id).defaultPrompt,edited)
  store.changeAgentRoleStatus(admin,{id,revision:role.revision+1,enabled:false})
  assert.deepEqual(list(),[])
  assert.ok(!store.agentContext('lead').roles.some(role=>role.id===id))
  assert.throws(()=>store.agentContext(id),{status:409})
  require('../agent-catalog.cjs').seedAgents(store.run)
  assert.throws(()=>store.agentContext(id),{status:409})
  assert.equal(store.agentConfig().roles.find(r=>r.id===id).default_prompt,edited)
})

test('specialist proposal reaches the lead, with one debit and independent upstream costs',async t=>{
  const {store,owner,model,save,order,run}=setup(t)
  save()
  const body=order(),steps=[]
  const execute=run(async(row,input,usage)=>{
    steps.push(input.agent.id)
    assert.equal(row.id,model.id)
    assert.ok(input.agent.defaultPrompt)
    assert.ok(!('owner' in input))
    if(steps.length===2){
      assert.equal(input.proposal.target,9)
      assert.ok(input.agent.skills.length)
      assert.deepEqual(input.agent.roles.map(r=>r.id),['game-designer'])
    }
    Object.assign(usage,{complete:true,connected:1,input:100,output:30})
    return {...base,target:steps.length===1?9:8}
  })
  const result=await execute(owner,body)
  assert.deepEqual(steps,['game-designer','lead'])
  assert.equal(result.cfg.target,8)
  assert.equal(result.name,'森林策划组')
  assert.equal(store.account(owner).balance,500-model.price)
  assert.equal(store.one("SELECT count(*) n FROM calls WHERE status='success' AND cost_pico IS NOT NULL").n,2)
  assert.equal(store.one("SELECT count(*) n FROM ledger WHERE kind='generate'").n,1)
  store.saveModel({...model,enabled:false},1)
  assert.deepEqual(await execute(owner,body),result)
  await assert.rejects(execute(owner,{...body,team:999}),{status:409})
  assert.equal(steps.length,2)
})

test('stale roles, forged routes, invalid intermediate proposals and late failures never debit',async t=>{
  const {store,owner,save,order,run,admin}=setup(t)
  save()
  const body=order(),skill=store.agentConfig().leadSkills[0]
  store.saveLeadSkill(admin,{...skill,enabled:false})
  const execute=run(async()=>{throw Error('unexpected')})
  await assert.rejects(execute(owner,body),{code:'stale'})
  await assert.rejects(execute(owner,{...order(),model:1}),{status:400})
  assert.equal(store.one('SELECT count(*) n FROM jobs').n,0)
  let steps=0
  const bad=run(async()=>{steps++;return {...base,target:99}})
  await assert.rejects(bad(owner,order()),{code:'rules'})
  assert.equal(steps,1)
  const fail=run(async(_,input)=>input.agent.id==='lead'?Promise.reject(Error('simulated')):{...base,target:8})
  const again=order()
  await assert.rejects(fail(owner,again),{code:'internal'})
  assert.equal((await fail(owner,again)).status,'failed')
  assert.equal(store.one("SELECT count(*) n FROM calls WHERE status='pending'").n,0)
  assert.equal(store.account(owner).balance,500)
  assert.equal(store.account(owner).held,0)
})
