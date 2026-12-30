'use strict'
// Use the delivered HTML as a player would. These checks need only Node.js.
const assert = require('node:assert/strict')
const {readFileSync} = require('node:fs')
const {join} = require('node:path')
const test = require('node:test')
const html = readFileSync(join(__dirname, '..', 'outputs', 'ThinkBeyond.html'), 'utf8')
const src = readFileSync(join(__dirname, 'src', 'bridge.js'), 'utf8')
const payload = html.match(/const weft = createWeft\('([A-Za-z0-9+/=]+)'\)/)?.[1]
assert.ok(payload, 'The offline file must include a WebAssembly engine')
const bridge = src.replace('/*__WASM__*/', () => payload)
assert.ok(html.includes(bridge), 'Release uses the current JS bridge')
const weft = new Function(bridge + '\nreturn weft')()

test('single file with a self-contained module and compatible game fields', () => {
  const module = new WebAssembly.Module(Buffer.from(payload, 'base64'))
  assert.deepEqual(WebAssembly.Module.imports(module), [])
  assert.doesNotMatch(html, /<script\b[^>]*\bsrc=|\/\*__(WASM|SOURCE|STYLE|ART)__\*\//i)
  assert.deepEqual(weft.defaults(), {
    theme: 'sky', mode: 'collect', time: 45, target: 10, lives: 3, speed: 2, item: 'star'
  })
})

test('UTF-8 edits honor existing versions, explicit modes and error recovery', () => {
  const base = weft.defaults()
  const first = weft.decode('深海里收集８颗宝石，限时１分钟', base, '')
  assert.equal(first.error, '')
  assert.deepEqual(first.cfg, {...base, theme: 'sea', item: 'gem', time: 60, target: 8})
  const next = weft.decode('把场景换成森林，增加两条命，延长十秒', first.cfg, 'tap')
  assert.deepEqual(next.cfg, {...first.cfg, theme: 'wood', lives: 5, time: 70, mode: 'tap'})
  assert.equal(first.cfg.lives, 3)
  assert.match(weft.decode('森林里点击50只萤火虫，限时10秒', base, '').error, /时间太短/)
  assert.match(weft.decode('海'.repeat(20000), base, '').error, /过长/)
  for (const patch of [{speed: 0}, {time: 121}, {target: 1.5}, {mode: 'other'}, {item: null}]) {
    const invalid = {...base, ...patch}
    assert.ok(weft.validate(invalid))
    assert.throws(() => weft.newGame(invalid, 0))
  }
  assert.equal(weft.validate(base), '')
})

test('same seed and recorded inputs give equal frames, independent of other sessions', () => {
  const cfg = {...weft.defaults(), mode: 'avoid', lives: 9, time: 10}
  const a = weft.newGame(cfg, 42), b = weft.newGame(cfg, 42)
  const other = weft.newGame(cfg, 43)
  assert.notDeepEqual(a.snapshot().objects, other.snapshot().objects)
  let state
  for (let i = 0; i < 601; i++) {
    const args = [1 / 60, i < 50 ? 1 : 0, 0, i > 50 ? {x: 220, y: 180} : null]
    state = a.step(...args)
    other.step(0.04, 0, -1, null)
    assert.deepEqual(state, b.step(...args))
  }
  assert.equal(state.outcome, 'won')
  for (const g of [a, b, other]) {
    g.free()
    g.free()
    assert.throws(() => g.snapshot(), /重新开始/)
  }
})

test('tap and collection victories, timeout, and repeated restart', () => {
  const defaults = {...weft.defaults(), time: 10, target: 1}
  const cfg = {...defaults, mode: 'tap'}
  for (let i = 0; i < 100; i++) {
    const g = weft.newGame(cfg, i)
    const s = g.tap(290, 280)
    assert.equal(s.outcome, 'won')
    assert.equal(s.count, 1)
    assert.equal(s.events[0].bad, false)
    g.free()
  }
  const idle = weft.newGame(cfg, 0), moving = weft.newGame(defaults, 1)
  for (let i = 0; i < 201; i++) {
    idle.step(.05, 0, 0, null)
    moving.step(.05, 0, 0, {x: 200, y: 250})
  }
  assert.equal(idle.snapshot().outcome, 'lost')
  assert.equal(moving.snapshot().outcome, 'won')
  idle.free()
  moving.free()
})

test('offline hit feedback is read-only, bounded and independent of game state', () => {
  const cfg = {...weft.defaults(), mode: 'tap', target: 2}
  const layer = {preset:'burst', version:1, id:'blue', delayMs:80,
    params:{color:'#3366FF', count:8, durationMs:500}}
  const effects = {schemaVersion:1, pickup:[layer], damage:[]}
  const normal = weft.newGame(cfg, 17)
  const edited = weft.newGame(cfg, 17, {effects})
  const reduced = weft.newGame(cfg, 17, {reducedMotion:true})
  const off = weft.newGame(cfg, 17, {effects:{...effects, pickup:[]}})
  const damage = normal.tap(456,368)
  assert.equal(damage.feedback.bursts[0].particles.length, 12)
  assert.deepEqual(damage, normal.snapshot())
  const marker = reduced.tap(456,368).feedback
  assert.deepEqual(marker.offset, {x:0,y:0})
  assert.deepEqual(marker.bursts[0].particles, [{x:456,y:368}])
  for (const g of [edited, off]) assert.equal(g.tap(456,368).feedback, undefined)
  for (const g of [normal, edited, reduced, off]) g.tap(290,280)
  assert.equal(edited.snapshot().feedback.bursts[0].alpha, 0)
  for (let i=0; i<2; i++) {
    const expected = off.step(.04,0,0,null)
    for (const g of [normal, edited, reduced]) {
      const {feedback, ...state} = g.step(.04,0,0,null)
      assert.deepEqual(state, expected)
      assert.ok(feedback)
    }
  }
  const burst = edited.snapshot().feedback.bursts[0]
  assert.equal(burst.particles.length, 8)
  assert.equal(burst.color, '#3366FF')
  assert.equal(burst.alpha, 1)
  const {feedback, ...won} = edited.tap(720,177)
  assert.equal(won.outcome, 'won')
  assert.equal(feedback.bursts.length, 2)
  for (let i=0; i<10; i++) edited.settle(.06)
  assert.deepEqual(edited.snapshot(), won)
  assert.equal(edited.settle(.06), null)
  for (const g of [normal, edited, reduced, off]) {
    g.free()
    assert.throws(() => g.settle(.01), /重新开始/)
  }
  for (const invalid of [{...effects, schemaVersion:9}, {...effects, target:1},
    {...effects, pickup:[layer, layer]}, {...effects, pickup:[{...layer, delayMs:-1}]},
    {...effects, pickup:[{...layer, params:{...layer.params, count:65}}]}]) {
    assert.throws(() => weft.newGame(cfg, 17, {effects:invalid}))
  }
})

test('isolated fixed-seed previews share drawing commands with live play and free handles',()=>{
  const effects={schemaVersion:1,pickup:[
    {id:'ring',version:1,preset:'ring',params:{color:'#ffcc88',radiusPx:75,durationMs:320}},
    {id:'stars',version:1,preset:'burst',delayMs:80,params:{shape:'star',color:'#ffeebb',count:8,durationMs:500}}
  ],win:[{id:'party',version:1,preset:'confetti',params:{colors:['#ccaaff','#ffccaa'],count:24,speedPxPerSec:200,durationMs:1400}}],
    loss:[{id:'soft',version:1,preset:'glow',params:{color:'#8899cc',radiusPx:120,durationMs:750}}]}
  const frozen=weft.normalizeEffects(effects,true)
  assert.equal(frozen.damage.length,2)
  assert.equal(frozen.pickup[0].params.lineWidthPx,4)
  assert.equal(frozen.loss[0].params.intensity,75)
  assert.equal(weft.normalizeEffects(effects).damage,undefined)
  const g=weft.newGame({...weft.defaults(),mode:'tap',target:1},42,{effects})
  const before=g.snapshot()
  for(const event of ['pickup','damage','win','loss']){
    const a=weft.previewEffects(effects,event),b=weft.previewEffects(effects,event)
    const first=a.frame(0)
    assert.deepEqual(first,b.frame(0))
    assert.ok(first)
    for(let i=0;i<32;i++)assert.deepEqual(a.frame(.05),b.frame(.05))
    assert.equal(a.frame(0),null)
    a.free();b.free()
    assert.throws(()=>a.frame(.01))
  }
  assert.deepEqual(before,g.snapshot())
  const final=g.tap(290,280)
  assert.equal(final.outcome,'won')
  assert.deepEqual(final.feedback.layers.map(l=>l.kind),['ring','burst','burst'])
  assert.equal(final.feedback.bursts[1].particles.length,24)
  assert.equal(g.settle(.04).bursts[0].alpha,0)
  assert.equal(g.settle(.04).bursts[0].alpha,1)
  g.free()
  for(const bad of [{...effects,loss:effects.win},{...effects,score:99},{...effects,win:[{...effects.win[0],delayMs:1601}]},
    {...effects,pickup:[{...effects.pickup[0],params:{...effects.pickup[0].params,src:'invalid'}}]}]){
    assert.throws(()=>weft.normalizeEffects(bad))
    assert.throws(()=>weft.previewEffects(bad,'pickup'))
  }
})
