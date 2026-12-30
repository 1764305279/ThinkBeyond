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

test('forest revisions replay complete winning and losing routes without changing the original', () => {
  const first = weft.decode('森林里，30 秒内点击 12 只萤火虫，避开尖刺。', weft.defaults(), '')
  assert.equal(first.error, '')
  const original = {...weft.defaults(), theme: 'wood', mode: 'tap', item: 'light', time: 30, target: 12}
  assert.deepEqual(first.cfg, original)
  const edit = text => weft.decode(text, first.cfg, '')
  assert.equal(edit('10 秒点亮 9 只萤火虫').error, '')
  assert.match(edit('10 秒点亮 10 只萤火虫').error, /时间太短/)
  assert.ok(edit('改成多人联网寻宝').error)
  const fork = edit('把目标改为 8 只萤火虫')
  assert.deepEqual(fork.cfg, {...original, target: 8})
  assert.deepEqual(first.cfg, original)

  function play(cfg, seed, active) {
    const game = weft.newGame(cfg, seed)
    const replay = weft.newGame(cfg, seed)
    try {
      let state = game.snapshot()
      assert.deepEqual(state, replay.snapshot())
      // Pick a visible target from the actual engine, then replay only the input.
      for (let tick = 0; tick < 620 && state.outcome === 'running'; tick++) {
        state = game.step(.05, 0, 0, null)
        assert.deepEqual(state, replay.step(.05, 0, 0, null))
        if (!active || tick % 5 || state.outcome !== 'running') continue
        const hit = state.objects.find(o => !o.bad)
        if (!hit) continue
        const before = state.count
        state = game.tap(hit.x, hit.y)
        assert.deepEqual(state, replay.tap(hit.x, hit.y))
        assert.equal(state.count, before + 1)
        if (state.count < cfg.target) assert.equal(state.outcome, 'running')
      }
      assert.equal(state.outcome, active ? 'won' : 'lost')
      assert.equal(state.count, active ? cfg.target : 0)
      if (!active) assert.equal(state.time, cfg.time)
      const end = game.snapshot()
      game.tap(290, 280)
      game.step(.05, 0, 0, null)
      assert.deepEqual(game.snapshot(), {...end, events: []})
    } finally {
      game.free()
      replay.free()
    }
  }
  for (const cfg of [first.cfg, fork.cfg]) {
    for (const seed of [0, 42, 12345]) play(cfg, seed, true)
    play(cfg, 42, false)
  }
})
