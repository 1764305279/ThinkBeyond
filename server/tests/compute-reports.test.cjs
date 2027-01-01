'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const {randomUUID} = require('node:crypto')
const {openStore} = require('../store.cjs')
const {jobService} = require('../jobs.cjs')
const {catalog} = require('../risk.cjs')
const {costs, costCsv, list, overview} = require('../reports.cjs')

function fixture(t) {
  const channels = {deepseek:{ready:true},openai:{ready:false}}
  const store = openStore(':memory:', channels)
  t.after(() => store.db.close())
  const admin = store.insertUser('示例管理员','disabled','admin',0)
  const owner = store.insertUser('示例作者','disabled','user',100)
  const base = {theme:'wood',mode:'tap',target:12,lives:3,time:30,speed:2,item:'light'}
  const engine = {defaults:()=>base,validate:()=>'',classify:()=>({
    kind:'create',status:'cloud',reason:'balance',fields:['target'],cfg:null
  })}
  store.saveAccount(admin,{name:'模拟算力',protocol:'compatible',apiKey:'fictional-only',
    url:'https://example.invalid/v1/chat/completions',enabled:true})
  const rule = {name:'测试计量',unit:'call',billingEvent:'success',price:6,enabled:true}
  store.savePricing(admin,rule)
  const group = {accountId:1,pricingId:1,enabled:true}
  store.saveGroup(admin,{...group,name:'策划',upstream:'mock-planner'})
  store.saveGroup(admin,{...group,name:'复核',upstream:'mock-checker'})
  store.saveTeam(admin,{name:'创作小组',roles:['game-designer'],model:store.models()[0].id,enabled:true,
    bindings:[{role:'game-designer',group:1},{role:'lead',group:2}]})
  const [{id,revision}] = catalog(store,store.account(owner),store.config()).teams
  const execute = generate => jobService(store,channels,engine,generate).execute(owner,{
    owner,team:id,revision,request:randomUUID(),kind:'create',prompt:'森林寻宝，帮新手平衡难度',base
  })
  return {store,admin,owner,base,group,rule,execute}
}

test('compute reports use the route and price captured for each call, even after reconfiguration', async t => {
  const {store,admin,owner,base,group,rule,execute} = fixture(t)
  const job = await execute(async (_,input,usage) => {
    usage.input = input.agent.id==='lead' ? 50 : 30
    usage.output = 8
    return {...base,target:9}
  })
  store.saveGroup(admin,{...group,id:2,revision:1,name:'复核',upstream:'changed-model'})
  store.savePricing(admin,{...rule,id:1,revision:1,price:19})

  const report = params => costs(store,new URLSearchParams(params))
  const all = report()
  assert.deepEqual(all.channels,['compute:1','compute:2'])
  assert.deepEqual(all.rows.map(r => [r.attempt,r.agent_role,r.channel,r.upstream,r.compute_points]),[
    [2,'lead','compute:2','mock-checker',6],[1,'game-designer','compute:1','mock-planner',6]
  ])
  const lead = report({channel:'compute:2',q:'MOCK-checker'})
  assert.equal(lead.total,1)
  const r = lead.rows[0]
  assert.deepEqual([r.compute_group,r.compute_pricing_id,r.compute_pricing_revision,r.compute_unit,
    r.compute_event,r.compute_price,r.delta,r.amount],[2,1,1,'call','success',6,-12,null])
  assert.equal(report({q:'changed-model'}).total,0)
  assert.equal(report({q:'mock-planner',channel:'compute:2'}).total,0)
  assert.equal(report({q:'#'+job.id}).total,2)
  const {totals} = overview(store,7)
  assert.deepEqual([totals.calls,totals.points,totals.input,totals.output],[1,12,80,16])
  const csv = [...costCsv(store,new URLSearchParams({channel:'compute:2'}))]
  assert.equal(csv.length,2)
  assert.match(csv[1],/"compute:2".*"mock-checker"/)
  assert.match(csv[1],/"lead"/)
  assert.doesNotMatch(csv[1],/mock-planner|changed-model/)
  assert.doesNotMatch(csv.join('')+JSON.stringify(all),/fictional-only|example\.invalid|森林寻宝/)
  const params = new URLSearchParams()
  const detail = list(store,'jobs',params)
  assert.equal(detail.total,1)
  assert.deepEqual([detail.rows[0].input,detail.rows[0].output],[80,16])
  assert.equal(detail.rows[0].upstream,'mock-planner → mock-checker')
  assert.doesNotMatch(JSON.stringify(list(store,'jobs',params,owner)),/mock-|compute|agent_role/)
})

test('an incomplete usage report remains unknown, and failed jobs do not debit successful stages', async t => {
  const {store,base,execute} = fixture(t)
  await assert.rejects(execute(async (_,input,usage) => {
    if (input.agent.id==='lead') usage.input = 40
    usage.output = 7
    return {...base,target:input.agent.id==='lead' ? 99 : 10}
  }),{code:'rules'})
  const query = new URLSearchParams()
  const [row] = list(store,'jobs',query).rows
  const {totals} = overview(store,7)
  assert.deepEqual([row.input,row.output,totals.input,totals.output,totals.points],[null,14,null,14,0])
  assert.deepEqual(costs(store,query).rows.map(r => [r.status,r.compute_points,r.ledger]),[
    ['failed',0,null],['success',6,null]
  ])
  const [header,failed,success] = [...costCsv(store,query)]
  const values = line => line.trim().slice(1,-1).split('","')
  const columns = header.trim().split(',')
  for (const line of [failed,success]) {
    const cells = values(line)
    assert.equal(cells.length,columns.length)
    assert.equal(cells[columns.indexOf('任务扣分')],'0')
    assert.equal(cells[columns.indexOf('阶段计量积分')],line===success?'6':'0')
    assert.equal(cells[columns.indexOf('原因')],line===success?'':'rules')
  }
})

test('costs retain historical jobs without a call snapshot', t => {
  const store = openStore(':memory:',{deepseek:{ready:true},openai:{ready:false}})
  t.after(() => store.db.close())
  const owner = store.insertUser('旧作者','disabled','user',0)
  store.run(`INSERT INTO jobs(owner,request,fingerprint,kind,model,name,channel,upstream,price,status,created)
    VALUES(?,?,?,'create',?,'旧模型','legacy','mock-legacy',3,'failed',?)`,
    owner,randomUUID(),'test',store.models()[0].id,Date.now())
  const report = costs(store,new URLSearchParams({q:'mock-legacy',channel:'legacy'}))
  assert.deepEqual(report.channels,['legacy'])
  assert.equal(report.total,1)
  const [r] = report.rows
  assert.deepEqual([r.channel,r.upstream,r.compute_points,r.compute_pricing_id],['legacy','mock-legacy',null,null])
})
