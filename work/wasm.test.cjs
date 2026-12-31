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

test('cow run accepts discrete actions, isolates seeds and frees stopped games', () => {
  const a = weft.newRun(13), b = weft.newRun(13)
  const start = b.snapshot()
  assert.deepEqual(a.snapshot(), start)
  assert.throws(() => a.step(1, {jump: 1}))
  assert.throws(() => a.step(1, {side: 'left'}))
  const moving = a.step(0.05, {jump: true, side: -1})
  assert.ok(moving.y > 0 && moving.x < 0 && moving.distance > 0)
  assert.deepEqual(b.snapshot(), start)
  b.free()
  b.free()
  assert.throws(() => b.snapshot())
  assert.throws(() => b.step(0.05))
  for (let i = 0; i < 500 && a.snapshot().hearts; ++i) a.step(.1)
  const lost = a.snapshot()
  assert.equal(lost.hearts, 0)
  assert.deepEqual(a.step(.1, {jump: true}), lost)
  a.free()
})

test('starfall validates stages, tracks independent inputs, and frees sessions', () => {
  for (const level of [0,6,1.5]) assert.throws(() => weft.newStarfall(level))
  const a = weft.newStarfall(1), b = weft.newStarfall(5)
  const still = b.snapshot()
  assert.throws(() => a.revive())
  assert.throws(() => a.step(0.05, {attack:1}))
  const moving = a.step(0.05, {dx:1,jump:true,attack:true})
  assert.equal(moving.ticks,3)
  assert.ok(moving.hero.vy < 0 && moving.hero.slash > 0)
  assert.deepEqual(b.snapshot(),still)
  a.free()
  a.free()
  assert.throws(() => a.step(0.05))
  assert.equal(b.snapshot().level,5)
  b.free()
})

test('slingshot sessions isolate launches, reject invalid pulls and release handles', () => {
  for (const stage of [0, 7, 2.5]) assert.throws(() => weft.newCapy(stage))
  const a = weft.newCapy(1), b = weft.newCapy(1)
  const initial = b.snapshot()
  assert.equal(weft.capyAim(-1, 2).ready, false)
  assert.throws(() => a.launch(-1, 2))
  assert.deepEqual(a.snapshot(), initial)
  let s = a.launch(-120, 75)
  assert.throws(() => a.launch(-120, 75))
  for (let i = 0; i < 100 && s.phase === 'flying'; i++) s = a.step(0.05)
  assert.equal(s.phase, 'won')
  assert.equal(s.stars, 3)
  assert.deepEqual(b.snapshot(), initial)
  a.free()
  a.free()
  assert.throws(() => a.snapshot())
  assert.throws(() => a.step(0.05))
  b.free()
})

test('single file with a self-contained module and compatible game fields', () => {
  const module = new WebAssembly.Module(Buffer.from(payload, 'base64'))
  assert.deepEqual(WebAssembly.Module.imports(module), [])
  assert.doesNotMatch(html, /<script\b[^>]*\bsrc=|\/\*__(WASM|SOURCE|STYLE|ART)__\*\//i)
  assert.deepEqual(weft.defaults(), {
    theme: 'sky', mode: 'collect', time: 45, target: 10, lives: 3, speed: 2, item: 'star'
  })
})

test('both offline builds use the same fish simulation, each tap queues one blade', () => {
  const solo = readFileSync(join(__dirname, '..', 'outputs', 'ThinkBeyond-Fish.html'), 'utf8')
  assert.ok(solo.includes(bridge))
  assert.doesNotMatch(solo, /<script\b[^>]*\bsrc=|localStorage|weftarc|__SOURCE__/i)
  const {cfg} = weft.decode('剁鱼，30 秒命中十二刀', weft.defaults())
  const g = weft.newGame(cfg, 28)
  const other = weft.newGame(weft.defaults(), 28)
  assert.ok(!('fish' in other.snapshot()))
  assert.equal(g.snapshot().fish.ribs.length, 17)
  const first = g.tap(480, 283)
  assert.equal(first.fish.blades.length, 1)
  assert.equal(g.tap(40, 46).fish.blades.length, 2)
  g.step(.06, 0, 0, null)
  assert.equal(g.step(.06, 0, 0, null).count, 0)
  const s = g.step(.06, 0, 0, null)
  assert.deepEqual(s.events.map(e => e.bad), [false, true])
  assert.deepEqual([s.count, s.fish.combo, s.fish.misses, s.fish.best], [1, 0, 1, 1])
  const actions = new Set()
  for (let i = 0; i < 180; i++) actions.add(g.step(.06, 0, 0, null).fish.action)
  assert.deepEqual([...actions].sort(), ['head', 'jump', 'rest', 'roll', 'tail'])
  g.free()
  other.free()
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

test('platform input stays separate from classic sessions and carries both players in one frame', () => {
  const classic = weft.newGame(weft.defaults(), 0)
  const {cfg, error} = weft.decode('森林双人闯关，60 秒过两关，5 条命', weft.defaults())
  assert.equal(error, '')
  assert.equal(cfg.mode, 'duo')
  assert.equal(cfg.target, 2)
  const input = [1 / 60, 1, true, -1, true]
  const initial = classic.snapshot()
  assert.equal(initial.stage, undefined)
  assert.throws(() => classic.platformStep(...input))
  assert.deepEqual(classic.snapshot(), initial)
  classic.free()
  const duo = weft.newGame(cfg, 300)
  const first = duo.snapshot()
  assert.equal(first.stage.actors.length, 2)
  assert.equal(first.stage.exit.open, false)
  assert.equal(first.stage.platforms.find(f => f.bridge).active, false)
  const frame = duo.platformStep(...input)
  assert.equal(frame.time, input[0])
  assert.ok(frame.stage.actors[0].x > first.stage.actors[0].x)
  assert.ok(frame.stage.actors[1].x < first.stage.actors[1].x)
  assert.ok(frame.stage.actors.every(a => a.vy < 0))
  assert.deepEqual(duo.snapshot(), frame)
  duo.free()
  assert.throws(() => duo.platformStep(...input), /重新开始/)
})

test('a one-stage template can win, time out and restart without changing its draft', () => {
  for (const [mode, moments] of [['jump', [0.22, 0.92]], ['traps', [0.28, 1.19, 2.06]], ['duo', [0, 0.88]]]) {
    const {cfg, error} = weft.decode('只玩一关，10秒', weft.defaults(), mode)
    assert.equal(error, '')
    assert.equal(weft.validate({...cfg, target: 4}).includes('关'), true)
    assert.match(weft.validate({...cfg, target: 2}), /时间太短/)
    const g = weft.newGame(cfg, 20)
    const idle = weft.newGame(cfg, 20)
    const cover = g.snapshot()
    for (let i = 0; i < 240; i++) {
      const jump = moments.some(t => i / 60 >= t && i / 60 < t + 0.1)
      g.platformStep(1 / 60, 1, jump, -1, jump)
      idle.platformStep(0.05, 0, false)
    }
    const won = g.snapshot(), lost = idle.snapshot()
    assert.deepEqual([won.outcome, won.hp, won.count], ['won', cfg.lives, 1])
    assert.deepEqual([lost.outcome, lost.time, lost.count], ['lost', 10, 0])
    assert.deepEqual(lost.stage.actors, cover.stage.actors)
    assert.deepEqual(idle.platformStep(0.05, 1, true, -1, true), lost)
    g.free()
    idle.free()
    const replay = weft.newGame(cfg, 20)
    assert.deepEqual(replay.snapshot(), cover)
    replay.free()
  }
})

test('flight frames are atomic, correctly typed and isolated from classic game handles', () => {
  assert.throws(() => weft.newFlight(5, 1))
  const flight = weft.newFlight(4, 10)
  const other = weft.newGame(weft.defaults(), 5)
  const start = flight.snapshot()
  assert.deepEqual(start.roles, ['pilot', 'cart', 'service', 'repair'])
  assert.throws(() => flight.step(.02, [{}]))
  assert.throws(() => flight.step(.02, [{act: true}, {}, {y: 3}, {}]))
  assert.deepEqual(flight.snapshot(), start)
  const frame = flight.step(.03, [{act: true}, {act: true}, {}, {}])
  assert.equal(frame.phase, 'takeoff')
  assert.equal(frame.cart.brake, false)
  flight.free()
  flight.free()
  assert.throws(() => flight.snapshot())
  assert.equal(other.snapshot().time, 0)
  other.free()
})

test('overtime handles, rewards, all three loadouts and director fight replay offline', () => {
  assert.throws(() => weft.newOvertime(3, 1))
  function play(hero) {
    const run = weft.newOvertime(hero, 1)
    const other = weft.newOvertime(hero, 1)
    let s = run.snapshot()
    assert.throws(() => run.pick(0))
    assert.deepEqual(s, other.snapshot())
    const seen = new Set()
    for (let i = 0; i < 2800 && s.phase === 'fight'; i++) {
      seen.add(s.floor)
      const dx = Math.cos(s.elapsed * .95) * 140 + 480 - s.pos.x
      const dy = Math.sin(s.elapsed * .95) * 138 + 320 - s.pos.y
      const d = Math.hypot(dx, dy) || 1
      s = run.step(.05, {fire: true, dx: dx / d, dy: dy / d})
      if (s.phase === 'pick') {
        assert.equal(new Set(s.choices).size, 3)
        assert.ok(s.choices.every(n => !s.perks.includes(n) && (hero !== 2 || n !== 5)))
        assert.deepEqual(run.step(.05, {fire: true}), s)
        s = run.pick([2, 0, 1, 3, 7, 8, 5, 4, 6].find(n => s.choices.includes(n)))
      }
    }
    assert.equal(s.phase, 'won')
    assert.equal(s.perks.length, 4)
    assert.deepEqual([...seen], [5, 4, 3, 2, 1])
    assert.deepEqual(run.step(.05, {dash: true}), s)
    assert.equal(other.snapshot().time, 0)
    other.free()
    run.free()
    assert.throws(() => run.snapshot())
    return s
  }
  assert.deepEqual(play(0), play(0))
  play(1)
  play(2)
})
