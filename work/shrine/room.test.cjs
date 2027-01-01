'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const {once} = require('node:events')
const room = require('./room.cjs')
const {models} = require('./eci.json')

test('one player has one vote across retries, transfers, invalid submissions and withdrawal', async t => {
  const server = room().listen(0,'127.0.0.1')
  t.after(() => server.close())
  await once(server,'listening')
  const origin = 'http://127.0.0.1:'+server.address().port
  const identity = async () => (await fetch(origin)).headers.get('set-cookie').split(';')[0]
  const first = await identity(), second = await identity()
  const submit = (cookie,model,site=origin) => fetch(origin+'/faith',{
    method:'PUT',headers:{cookie,origin:site,'content-type':'application/json'},
    body:JSON.stringify({model})
  })
  const [a,b] = models.map(m=>m.name)
  assert.equal((await submit('',a)).status,403)
  assert.equal((await submit(first,a,'http://invalid.example')).status,403)
  assert.equal((await submit(first,'invalid')).status,400)
  await Promise.all([submit(first,a),submit(first,a)])
  const both = await (await submit(second,a)).json()
  assert.deepEqual(both,{mine:a,counts:{[a]:2}})
  const moved = await (await submit(first,b)).json()
  assert.deepEqual(moved,{mine:b,counts:{[a]:1,[b]:1}})
  assert.deepEqual((await (await submit(first,null)).json()).counts,{[a]:1})
  assert.equal((await fetch(origin+'/shrine.sqlite')).status,404)
})

test('offline catalog and room use the pantheon template independently of the camera viewer', () => {
  const {build} = require('./build.cjs')
  for (const shared of [false, true]) {
    const html = build(shared)
    assert.match(html, /id="vote"/)
    assert.match(html, /\.tablet\s*\{/)
    assert.ok(html.includes('const shared = ' + shared))
    assert.ok(html.includes('function sanctuary('))
    assert.doesNotMatch(html, /\/\*(?:VIEWER|MODEL|WASM|STYLE|DATA|SCRIPTS)\*\//)
  }
})
