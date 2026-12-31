'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const start = require('./start.cjs')
const {once} = require('node:events')

async function connect(t,origin,hello) {
  const socket = new WebSocket(origin + '/ws', {headers:{Origin:origin}})
  t.after(()=>socket.close())
  const messages = []
  let check = () => {}
  socket.onmessage = event => {
    messages.push(JSON.parse(event.data))
    check()
  }
  const send = data => socket.send(JSON.stringify(data))
  await once(socket,'open')
  send(hello)
  function next(type, filter=()=>true, expected=type) {
    return new Promise((resolve,reject)=>{
      let last = 'none'
      const timer = setTimeout(()=>reject(new Error('未收到预期消息 '+expected+'，最后状态 '+last)),6000)
      check = () => {
        while (messages.length) {
          const m = messages.shift()
          if (m.type==='state') last = m.phase+' countdown='+m.countdown+' tick='+m.tick
          if (m.type===type && filter(m)) {
            check = ()=>{}
            clearTimeout(timer)
            resolve(m)
            break
          }
        }
      }
      check()
    })
  }
  return {socket,send,next,phase:phase=>next('state', m=>m.phase===phase, 'state '+phase)}
}

const create = {type:'create',cfg:{mode:'duel',time:10,hp:10}}
test('two sockets share one fixed release, pause, resume and settle once', async t=>{
  const origin = await start(t)
  const a = await connect(t,origin,create)
  const first = await a.next('welcome')
  const join = {type:'join',code:first.code}
  const b = await connect(t,origin,join)
  const second = await b.next('welcome')
  assert.deepEqual([first.seat,second.seat],[0,1])
  const waiting = await b.phase('waiting')
  assert.equal(waiting.version,'duel-v1')
  assert.deepEqual(waiting.cfg,create.cfg)
  const third = await connect(t,origin,join)
  assert.equal((await third.next('error')).reason,'full')
  const ready = {type:'ready',epoch:waiting.epoch}
  a.send(ready)
  b.send(ready)
  await a.phase('playing')
  a.send({type:'input',epoch:1,seq:4,input:{dx:1}})
  a.send({type:'input',epoch:1,seq:3,input:{dx:-1}})
  const step = await b.next('state',m=>m.ack[0]===4,'state ack[0]=4')
  assert.ok(step.game.fighters[0].x > 242)
  b.socket.close()
  const paused = await a.phase('paused')
  assert.ok(paused.epoch>waiting.epoch)
  const c = await connect(t,origin,{type:'resume',code:first.code,key:second.key})
  assert.equal((await c.next('welcome')).seat,1)
  const resumed = await c.phase('waiting')
  assert.deepEqual(resumed.game,paused.game)
  assert.deepEqual(resumed.ack,[0,0])
  for (const client of [a,c]) client.send({type:'ready',epoch:resumed.epoch})
  await c.phase('playing')
  c.send({type:'input',seq:1,epoch:resumed.epoch,input:{skill:true}})
  const result = await a.phase('finished')
  assert.deepEqual(result,await c.phase('finished'))
  assert.equal(result.game.outcome,'p2')
  a.send({type:'ready',epoch:resumed.epoch})
  assert.equal((await a.phase('finished')).tick,result.tick)
  c.send({type:'leave'})
  assert.equal((await a.next('closed')).reason,'left')
  const late = await connect(t,origin,join)
  assert.equal((await late.next('error')).reason,'missing')
})

test('a room only accepts same-origin connections and validated duel rules',{timeout:20000},async t=>{
  const origin = await start(t)
  const socket = new WebSocket(origin+'/ws',{headers:{Origin:'https://example.invalid'}})
  t.after(()=>socket.close())
  await once(socket,'error')
  const bad = await connect(t,origin,{...create,cfg:{...create.cfg,hp:0}})
  assert.equal((await bad.next('error')).reason,'rules')
  const client = await connect(t,origin,create)
  await client.next('welcome')
  const closed = new Promise(resolve=>client.socket.addEventListener('close', resolve, {once:true}))
  client.send({type:'ready',epoch:1,outcome:'p1'})
  assert.equal((await client.next('error')).reason,'invalid')
  assert.equal((await closed).wasClean,true)
})

test('two clients agree with 100 ms simulated RTT and 2% of input samples omitted',async t=>{
  const origin = await start(t)
  const host = await connect(t,origin,create)
  const {code} = await host.next('welcome')
  const guest = await connect(t,origin,{type:'join',code})
  const {epoch} = await guest.phase('waiting')
  for (const peer of [host,guest]) peer.send({type:'ready',epoch})
  await host.phase('playing')
  // Model application samples lost before transmission. WebSocket itself is
  // reliable. A 50 ms delay each way is independent of server clock time.
  const sleep = ms=>new Promise(resolve=>setTimeout(resolve,ms))
  await sleep(50)
  for (let seq=1;seq<=50;seq++) {
    if (seq!==25) {
      const input = {type:'input',epoch,seq,input:{skill:seq===50}}
      setTimeout(()=>host.send(input),50)
    }
    await sleep(17)
  }
  const [a,b] = await Promise.all([host.phase('finished'),guest.phase('finished')])
  await sleep(50)
  assert.deepEqual(a,b)
  assert.equal(b.game.outcome,'p1')
  assert.deepEqual(b.ack,[50,0])
})
