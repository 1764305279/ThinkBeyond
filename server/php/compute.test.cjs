'use strict'

const {test} = require('node:test')
const assert = require('node:assert/strict')
const {randomUUID} = require('node:crypto')
const {lab} = require('./lab.cjs')

async function computeLab(t,seed='seed') {
  const {php,serve,query} = await lab(t)
  php(['server/php/install.php'])
  const invoke = (body,reply='normal') => JSON.parse(php(
    ['server/php/fixtures/mock-provider.php',JSON.stringify(body)],{TB_TEST_REPLY:reply}))
  const quote = invoke(seed)
  const order = {owner:1,team:quote.id,revision:quote.revision,request:randomUUID(),kind:'edit',
    prompt:'目标改成 8 个，帮新手平衡难度',
    base:{theme:'sky',mode:'collect',item:'star',time:45,target:10,speed:2,lives:3}}
  return {serve,query,invoke,quote,order,upgrade:()=>php(['server/php/install.php','--upgrade'])}
}

test('v7 groups upgrade once without reassigning historical calls or changing prices',async t=>{
  const {query,invoke,quote,order,upgrade,serve} = await computeLab(t)
  const paid = invoke(order)
  assert.equal(paid.price,14)
  query('DROP TABLE compute_group_members')
  query('ALTER TABLE calls DROP COLUMN compute_account')
  query('UPDATE service_meta SET schema_version=7')
  upgrade()
  assert.equal(query('SELECT schema_version FROM service_meta'),'[[8]]')
  assert.equal(query('SELECT group_id,account_id,priority FROM compute_group_members ORDER BY group_id'),'[[1,1,0],[2,2,0]]')
  assert.equal(query('SELECT compute_account,compute_points FROM calls ORDER BY attempt'),'[[null,2],[null,12]]')
  assert.deepEqual(Object.keys(invoke('stats').usage),[])
  const {api} = await serve()
  assert.deepEqual((await api('catalog')).teams,[quote])
  assert.deepEqual(invoke(order),paid)
  const group = {id:1,revision:1,name:'算力1',pricingId:1,upstream:'model-1',enabled:true}
  assert.equal(invoke({group:{...group,members:[{accountId:2},{accountId:1}]}}).ok,true)
  upgrade()
  assert.equal(query('SELECT account_id,priority FROM compute_group_members WHERE group_id=1 ORDER BY priority'),'[[2,0],[1,1]]')
  const [updated] = (await api('catalog')).teams
  assert.equal(updated.price,quote.price)
  assert.notEqual(updated.revision,quote.revision)
  const {routes,result} = invoke({run:{...order,revision:updated.revision,request:randomUUID()}},'switch')
  assert.deepEqual(routes,[2,2])
  assert.deepEqual([result.price,result.user.balance,result.user.held],[14,92,0])
  assert.equal(query("SELECT delta FROM ledger WHERE kind='generate' ORDER BY id"),'[[-14],[-14]]')
  assert.equal(invoke('stats').usage[2].requests,1)
})

test('PHP routes both stages, holds a maximum and posts one settled debit', async t => {
  const {serve,query,invoke,quote,order} = await computeLab(t)
  const {api} = await serve()
  assert.deepEqual([quote.price,quote.priceCap],[23,true])
  assert.deepEqual((await api('catalog')).teams,[quote])
  assert.doesNotMatch(JSON.stringify(quote),/invalid|model-|group|pricing/i)
  const another = reply => invoke({...order,request:randomUUID()},reply)
  const result = invoke(order)
  assert.equal(result.error,undefined)
  assert.equal(result.status,'success')
  assert.deepEqual([result.price,result.user.held,result.user.balance,result.cfg.target],[14,0,106,8])
  assert.deepEqual(invoke(order),result)
  assert.ok(invoke({...order,prompt:'目标改成 9 个'}).error)
  const report = invoke('report')
  assert.equal(report.total,1)
  const [lead] = report.rows
  assert.deepEqual([lead.upstream,lead.agent_role,lead.compute_pricing_revision,lead.compute_points],
    ['model-2','lead',1,12])
  assert.deepEqual(JSON.parse(query('SELECT agent_role,compute_group,compute_points FROM calls ORDER BY attempt')),
    [['game-designer',1,2],['lead',2,12]])
  assert.equal(another('cap').price,23)
  assert.equal(another('missing').error,'usage')
  assert.equal(another('inconsistent').error,'usage')
  assert.equal(another('truncated').error,'format')
  assert.ok(another('fail').error)
  assert.equal(query('SELECT compute_points FROM calls ORDER BY id DESC LIMIT 1'),'[[12]]')
  assert.equal(another('stale').error,'stale')
  assert.equal(another('normal').error,'stale')
  assert.equal(query("SELECT delta FROM ledger WHERE kind='generate' ORDER BY id"),'[[-14],[-23]]')
  assert.equal(query('SELECT balance FROM accounts'),'[[83]]')
  assert.notEqual((await api('catalog')).teams[0].revision,quote.revision)
})

test('ordered failover meters attempts by account and settles the request once', async t => {
  const {invoke,order,query} = await computeLab(t,'members')
  const {routes,result} = invoke({run:order},'switch')
  assert.deepEqual(routes,[3,1,2,2])
  assert.deepEqual([result.status,result.price,result.user.held,result.user.balance],['success',14,0,106])
  assert.deepEqual(invoke({run:order},'offline'),{routes:[],result})
  assert.equal(query("SELECT delta FROM ledger WHERE kind='generate'"),'[[-14]]')
  const {usage,jobs,calls} = invoke('stats')
  assert.deepEqual(calls.reverse().map(c=>[c.job,c.attempt,c.compute_account,c.status,c.compute_points]),[
    [result.id,1,3,'failed',0],[result.id,2,1,'failed',0],
    [result.id,3,2,'success',2],[result.id,4,2,'success',12]])
  assert.deepEqual(jobs.map(j=>[j.id,j.input,j.output,j.price]),[[result.id,200,40,14]])
  assert.deepEqual(Object.keys(usage),['1','2','3'])
  for (const id of [1,2,3]) {
    const {calls,requests,success,failed,points,input,output} = usage[id]
    assert.deepEqual([calls,requests,success,failed,points,input,output],
      id===2 ? [2,1,2,0,14,200,40] : [1,1,0,1,0,0,0])
  }
})

test('all members offline leave no debit, no hold and no fabricated account', async t => {
  const {invoke,order,query} = await computeLab(t,'members')
  const {routes,result} = invoke({run:order},'offline')
  assert.deepEqual(routes,[3,1,2])
  assert.equal(result.error,'upstream')
  const replay = invoke({run:order},'switch')
  assert.deepEqual(replay.routes,[])
  assert.deepEqual([replay.result.status,replay.result.user.held,replay.result.user.balance],['failed',0,120])
  assert.equal(query("SELECT COUNT(*) FROM ledger WHERE kind='generate'"),'[[0]]')
  const {usage,calls} = invoke('stats')
  assert.deepEqual(Object.keys(usage),['1','2','3'])
  assert.deepEqual(calls.reverse().map(c=>[c.compute_account,c.status,c.compute_points]),
    [[3,'failed',0],[1,'failed',0],[2,'failed',0]])
})

test('stop at the first response and never retry a missing usage meter',async t=>{
  const {invoke,order,query} = await computeLab(t,'members')
  const group = {id:1,revision:2,name:'算力1',accountId:1,pricingId:1,upstream:'model-1',enabled:true}
  assert.ok(invoke({group}).error)
  for (const ids of [[],[3,3],[1,2,3,4,5,6,7,8,9]]) {
    assert.ok(invoke({group:{...group,members:ids.map(accountId=>({accountId}))}}).error)
  }
  const failed = invoke({run:order},'unmetered')
  assert.deepEqual(failed.routes,[3])
  assert.equal(failed.result.error,'usage')
  const next = invoke({run:{...order,request:randomUUID()}},'primary')
  assert.deepEqual(next.routes,[3,2])
  assert.equal(next.result.price,14)
  const {usage} = invoke('stats')
  assert.deepEqual([usage[3].calls,usage[3].requests,usage[3].points],[2,2,2])
  assert.equal(query("SELECT delta FROM ledger WHERE kind='generate'"),'[[-14]]')
})

test('disabled members are skipped and the team disappears only when no eligible member remains',async t=>{
  const {invoke,order} = await computeLab(t,'members')
  const [quote] = invoke({disable:[3,1]})
  assert.ok(quote)
  assert.notEqual(quote.revision,order.revision)
  assert.equal(invoke(order,'switch').error,'stale')
  const {routes,result} = invoke({run:{...order,revision:quote.revision}},'switch')
  assert.deepEqual(routes,[2,2])
  assert.equal(result.price,14)
  assert.deepEqual(Object.keys(invoke('stats').usage),['2'])
  assert.deepEqual(invoke({disable:[2]}),[])
})

test('single-account group input and pre-member rows still route and settle',async t=>{
  const {invoke,order,query} = await computeLab(t)
  const group = {id:1,revision:1,name:'算力1',accountId:1,pricingId:1,upstream:'model-1',enabled:true}
  assert.equal(invoke({group}).ok,true)
  assert.equal(query('SELECT account_id,priority FROM compute_group_members WHERE group_id=1'),'[[1,0]]')
  const [quote] = invoke('legacy')
  const {routes,result} = invoke({run:{...order,revision:quote.revision}})
  assert.deepEqual(routes,[1,2])
  assert.equal(result.price,14)
})
