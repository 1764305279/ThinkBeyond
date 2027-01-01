'use strict'

const {test} = require('node:test')
const assert = require('node:assert/strict')
const {randomUUID} = require('node:crypto')
const {lab} = require('./lab.cjs')

test('PHP routes both stages, holds a maximum and posts one settled debit', async t => {
  const {php,serve,query} = await lab(t)
  php(['server/php/install.php'])
  const {api} = await serve()
  const invoke = (body,reply='normal') => JSON.parse(php(
    ['server/php/fixtures/mock-provider.php',JSON.stringify(body)],{TB_TEST_REPLY:reply}))
  const quote = invoke('seed')
  assert.deepEqual([quote.price,quote.priceCap],[23,true])
  assert.deepEqual((await api('catalog')).teams,[quote])
  assert.doesNotMatch(JSON.stringify(quote),/invalid|model-|group|pricing/i)
  const order = {owner:1,team:quote.id,revision:quote.revision,request:randomUUID(),kind:'edit',
    prompt:'目标改成 8 个，帮新手平衡难度',
    base:{theme:'sky',mode:'collect',item:'star',time:45,target:10,speed:2,lives:3}}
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
