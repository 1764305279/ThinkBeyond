'use strict'

// Exercise actual Windows pipes with the same executable shipped in the installer.
const {test} = require('node:test')
const assert = require('node:assert/strict')
const {spawn, execFileSync} = require('node:child_process')
const {once} = require('node:events')
const {createInterface} = require('node:readline')
const path = require('node:path')

const root = path.resolve(__dirname, '..')
const profile = process.env.THINKBEYOND_MCP_PROFILE === 'release' ? 'release' : 'debug'

test('PC MCP stdio handshake, play, project, isolation and shutdown', {
  skip: process.platform !== 'win32',
  timeout: 30000
}, async t => {
  const metadata = JSON.parse(execFileSync('cargo', ['metadata', '--locked', '--no-deps', '--format-version', '1'], {cwd: root}))
  const exe = path.join(metadata.target_directory, profile, 'thinkbeyond-desktop.exe')
  async function connect(version) {
    const proc = spawn(exe, ['--mcp'], {cwd: __dirname, windowsHide: true, stdio: 'pipe'})
    const exit = once(proc, 'close')
    const timer = setTimeout(() => proc.kill(), 15000)
    t.after(() => {
      clearTimeout(timer)
      if (proc.exitCode === null) proc.kill()
    })
    proc.stderr.resume()
    const lines = createInterface({input: proc.stdout, crlfDelay: Infinity})[Symbol.asyncIterator]()
    let sequence = 0
    function send(body) {
      proc.stdin.write(JSON.stringify({jsonrpc: '2.0', ...body}) + '\n')
    }
    async function request(method, params) {
      const id = 'test-' + ++sequence
      send({id, method, params})
      const {value, done} = await lines.next()
      assert.equal(done, false, 'Server closed its output during ' + method)
      const response = JSON.parse(value)
      assert.equal(response.jsonrpc, '2.0')
      assert.equal(response.id, id)
      assert.equal(response.error, undefined)
      return response.result
    }
    const init = await request('initialize', {
      protocolVersion: version, capabilities: {}, clientInfo: {name: 'local-test', version: '1'}
    })
    assert.equal(init.protocolVersion, version)
    assert.equal(init.serverInfo.name, 'ThinkBeyond')
    assert.deepEqual(Object.keys(init.capabilities), ['tools'])
    send({method: 'notifications/initialized'})
    return {
      request,
      async call(name, args, fail = false) {
        const result = await request('tools/call', {name: 'thinkbeyond_' + name, arguments: args})
        assert.equal(result.isError, fail, name + ' ' + result.content[0].text.slice(0, 100))
        if (fail) return
        assert.deepEqual(JSON.parse(result.content[0].text), result.structuredContent)
        return result.structuredContent
      },
      async finish() {
        proc.stdin.end()
        assert.deepEqual(await exit, [0, null])
        assert.equal((await lines.next()).done, true)
      }
    }
  }
  const primary = await connect('2025-11-25')
  const other = await connect('2025-06-18')
  const {call} = primary
  const {tools} = await primary.request('tools/list')
  assert.equal(new Set(tools.map(tool => tool.name)).size, 12)
  for (const tool of tools) {
    assert.equal(tool.inputSchema.type, 'object')
    assert.equal(tool.inputSchema.additionalProperties, false)
    assert.equal(tool.annotations.openWorldHint, false)
  }
  const {cfg} = await call('decode', {text: '森林里点击 8 只萤火虫，限时 30 秒'})
  assert.equal(cfg.target, 8)
  assert.equal((await call('validate', {cfg})).valid, true)
  const {presets}=await call('effect_catalog',{cfg})
  assert.ok(presets.some(p=>p.recommended&&p.id==='firefly'&&p.anchor==='hitPoint'))
  const graphic=presets.find(p=>p.name==='羽化飞升')
  assert.equal(graphic.group,'飞行修仙')
  const applied=await call('effects',{cfg,revision:1,request:{schemaVersion:1,baseRevision:1,
    operations:[{op:'usePreset',event:'win',id:graphic.id,version:graphic.version}]}})
  assert.deepEqual(applied.effects.win,graphic.layers)
  assert.deepEqual(applied.changed,['win'])
  const request={schemaVersion:1,baseRevision:1,operations:[{op:'complete'}]}
  const {effects,changed}=await call('effects',{cfg,revision:1,request})
  assert.deepEqual(changed,['pickup','damage','win','loss'])
  await call('effects',{cfg,revision:2,request},true)
  await call('effects',{cfg,revision:1,request:{...request,operations:[{op:'complete',target:1}]}},true)
  await call('start',{cfg,effects:{...effects,win:[{preset:'unknown'}]}},true)
  const demo=await call('start',{cfg,effects,seed:42})
  const hit=await call('tap',{id:demo.id,x:290,y:280})
  assert.equal(hit.snapshot.feedback.layers[0].kind,'ring')
  await call('close',{id:demo.id})
  const styled=await call('project',{title:'萤火',cfg,effects})
  assert.deepEqual(styled.project.effects,[effects])
  assert.deepEqual(styled.project.versions,[cfg])
  await call('validate', {cfg: {...cfg, speed: 0}}, true)
  const {id} = await call('start', {cfg, seed: 42})
  await other.call('snapshot', {id}, true)
  await call('step', {id, input: {op: 'free'}}, true)
  let snap
  for (let i = 0; i < 30; i++) {
    snap = (await call('step', {id, frames: 20})).snapshot
    const target = snap.objects.find(o => !o.bad)
    if (target) snap = (await call('tap', {id, x: target.x, y: target.y})).snapshot
    if (snap.outcome === 'won') break
  }
  assert.equal(snap.outcome, 'won')
  assert.equal(snap.count, 8)
  const {project} = await call('project', {title: '本地测试', cfg})
  assert.deepEqual(project.versions, [cfg])
  await call('close', {id})
  await call('snapshot', {id}, true)

  const scene = {mode: 'scene', version: 2, theme: 'wood', time: 30, entities: [
    {id: 'exit', kind: 'door', x: 900, y: 470, visible: true, enabled: false},
    {id: 'key', kind: 'key', x: 60, y: 100, visible: true, enabled: true}
  ], rules: [
    {event: 'count', value: 1, target: 'exit', action: 'activate'},
    {event: 'tap', source: 'exit', action: 'win'},
    {event: 'tap', source: 'key', action: 'take'}
  ]}
  const room = await other.call('start', {cfg: scene})
  await other.call('tap', {id: room.id, x: 60, y: 100})
  const door = await other.call('tap', {id: room.id, x: 900, y: 470})
  assert.equal(door.snapshot.outcome, 'won')
  await other.finish()
  assert.deepEqual(await primary.request('ping'), {})
  const spatial = await call('decode', {template: 'scene3d', text: '三维点亮两座灯塔后出现救援船，限时三十秒'})
  const game = await call('start', spatial)
  const move = await call('step', {id: game.id, frames: 30, input: {dx: 1}})
  assert.equal(move.snapshot.tick, 30)
  assert.deepEqual(await call('snapshot', {id: game.id}), move)
  await primary.finish()
})
