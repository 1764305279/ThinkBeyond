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

test('hotpot levels use isolated two-player frames and release both kinds of handles', () => {
  for (const level of [-1, 0, 7, 1.5]) assert.throws(() => weft.newKitchen(level))
  const first = weft.newKitchen(1), other = weft.newKitchen(6)
  const classic = weft.newGame(weft.defaults(), 42)
  const snapshot = other.step()
  assert.equal(snapshot.level, 6)
  assert.equal(snapshot.time, 0)
  const frame = first.step(0.05, 1, true, -1, true)
  assert.ok(frame.players.every(p => p.vy < 0))
  assert.ok(frame.players[0].vx > 0 && frame.players[1].vx < 0)
  assert.throws(() => first.step(0.05, 1, true, -1, 1))
  assert.deepEqual(first.step(), frame)
  assert.deepEqual(other.step(), snapshot)
  first.free()
  first.free()
  assert.throws(() => first.step())
  assert.equal(classic.snapshot().time, 0)
  classic.free()
  other.free()
})

const runRoute = require('./hotpot/routes.cjs')
for (let level = 1; level <= 6; level++) {
  test('hotpot solo, three stars and no spills, level ' + level, () => {
    const game = weft.newKitchen(level)
    const tape = runRoute(game, level)
    const replay = weft.newKitchen(level)
    for (const input of tape) replay.step(1/60, ...input)
    assert.deepEqual(replay.step(), game.step())
    game.free()
    replay.free()
  })
}
