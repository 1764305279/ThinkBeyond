'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const {randomUUID} = require('node:crypto')
const {isDeepStrictEqual} = require('node:util')
const {openStore} = require('../store.cjs')
const {jobService} = require('../jobs.cjs')
const {makeAdapter} = require('../providers.cjs')

const base = {theme:'wood',mode:'tap',item:'light',time:30,target:12,lives:3,speed:1}
const choice = {finish_reason:'stop',message:{content:JSON.stringify(base)}}
const channels = {deepseek:{ready:false},openai:{name:'模拟渠道',ready:true}}
const engine = {
  validate:cfg=>!isDeepStrictEqual(cfg,base),
  decodeWater:()=>null,
  defaults:()=>base,
  classify:()=>({kind:'create',status:'cloud',reason:'balance',fields:['time','target','lives','speed'],cfg:null})
}

// Split the last byte into a separate chunk. The limit applies to UTF-8 bytes, not characters.
function chunked(size) {
  const body = Buffer.from(JSON.stringify({id:'模拟响应',choices:[choice]}))
  const bytes = Buffer.concat([body,Buffer.alloc(size-body.length,32)])
  return new Response(new ReadableStream({start(stream) {
    stream.enqueue(bytes.subarray(0,-1))
    stream.enqueue(bytes.subarray(-1))
    stream.close()
  }}))
}

const cases = [
  ['multiple completions', ()=>Response.json({choices:[choice,choice]})],
  ['unexpected tool call', ()=>Response.json({choices:[{...choice,message:{...choice.message,tool_calls:[{}]}}]})],
  ['empty body', ()=>new Response(null,{status:204})],
  ['partial HTTP response', ()=>Response.json({choices:[choice]},{status:206})],
  ['object in place of choices array', ()=>Response.json({choices:{0:choice}})],
  ['truncated completion', ()=>Response.json({choices:[{...choice,finish_reason:'length'}]})],
  ['refused completion', ()=>Response.json({choices:[{...choice,message:{...choice.message,refusal:'拒绝'}}]})],
  ['oversized body', ()=>chunked(65537)],
  ['rate limit with failed body cleanup', ()=>new Response(new ReadableStream({
    cancel(){throw new Error('simulated cleanup failure')}
  }),{status:429}),503,'limited']
]

for (const [name,reply,status=502,code='format'] of cases) {
  test(name+' releases the reservation and replays without a second call',async t=>{
    const store = openStore(':memory:',channels)
    t.after(()=>store.db.close())
    const owner = store.insertUser('虚构创作者','fixture','user',20)
    require('./fixtures.cjs').fund(store,store.insertUser('模拟运营','test','admin',0))
    const model = store.catalog().find(m=>m.ready)
    const reservations = []
    const generate = makeAdapter(channels,engine,async()=>{
      reservations.push(store.account(owner).held)
      return reply()
    })
    const {execute} = jobService(store,channels,engine,generate)
    const order = {kind:'create',prompt:'森林中点击 12 只萤火虫，帮新手平衡难度',base,
      model:model.id,revision:model.revision,request:randomUUID()}
    await assert.rejects(execute(owner,order),{status,code})
    const replay = await execute(owner,order)
    assert.deepEqual(reservations,[model.price])
    assert.deepEqual([replay.status,replay.reason,replay.cfg],['failed',code,null])
    assert.equal(replay.user.held,0)
    assert.equal(replay.user.balance,20)
    assert.equal(store.one("SELECT count(*) n FROM ledger WHERE kind='generate'").n,0)
  })
}

test('a complete response of exactly 64 KiB is accepted',async()=>{
  const generate = makeAdapter(channels,engine,async()=>chunked(65536))
  assert.deepEqual(await generate({channel:'openai',upstream:'mock'},{},{}),base)
})
