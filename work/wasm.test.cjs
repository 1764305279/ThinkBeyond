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
const client = ['scenes.js','game.js'].map(file=>readFileSync(join(__dirname,'src',file),'utf8')).join('\n')
const {parseScene,simulationClock} = new Function('weft','copy',client+'\nreturn {parseScene,simulationClock}')(weft,structuredClone)

test('fixed 60 Hz steps preserve five seconds at different display rates and pause on a long stall',()=>{
  let replay
  for (const hz of [5,10,15,30,60,90,120,144]) {
    const g=weft.newGame({...weft.defaults(),mode:'avoid',lives:9},42)
    const advance=simulationClock()
    const step=dt=>g.step(dt,0,0,null)
    try {
      for (let i=0;i<hz*5;i++) assert.equal(advance(1/hz,step),true)
      const snapshot=g.snapshot()
      assert.ok(Math.abs(snapshot.time-5)<1e-8)
      replay??=snapshot
      assert.deepEqual(snapshot,replay)
      assert.equal(advance(2,step),false)
      assert.deepEqual(g.snapshot(),snapshot)
    } finally {g.free()}
  }
})

test('scene requests validate references, preserve edits and execute the same tap and count logic',()=>{
  const base=weft.defaults()
  for (const [prompt,n,kind] of [['集齐三把钥匙开门，限时 45 秒',3,'door'],['点亮两座灯塔后出现救援船，限时 30 秒',2,'boat']]) {
    const {cfg,error}=parseScene(prompt,base)
    assert.equal(error,'')
    assert.equal(cfg.entities.length,n+1)
    const exit=cfg.entities.at(-1)
    assert.equal(exit.kind,kind)
    assert.equal(weft.validate(cfg),'')
    const edited=parseScene('目标改为 1 个，限时 60 秒',cfg).cfg
    assert.equal(edited.time,60)
    assert.equal(edited.rules[n].value,1)
    assert.equal(cfg.rules[n].value,n)
    assert.ok(parseScene('限时 15 秒，增加一只怪物',cfg).error)
    const bad=structuredClone(cfg)
    bad.rules[n].target='missing'
    assert.ok(weft.validate(bad))
    assert.throws(()=>weft.newGame(bad))
    const g=weft.newGame(cfg),other=weft.newGame(edited)
    try {
      assert.equal(g.tap(exit.x,exit.y).outcome,'running')
      for (const [i,e] of cfg.entities.slice(0,n).entries()) {
        assert.equal(g.tap(e.x,e.y).count,i+1)
        assert.equal(g.tap(e.x,e.y).count,i+1)
      }
      assert.equal(g.snapshot().entities.at(-1).enabled,true)
      assert.equal(g.tap(exit.x,exit.y).outcome,'won')
      assert.equal(other.snapshot().count,0)
      assert.equal(other.step(60,0,0,null).outcome,'lost')
    } finally {g.free();other.free()}
    assert.throws(()=>g.snapshot())
  }
  for(let i=1;i<=11;i++)assert.equal(parseScene('收集'+i+'把钥匙开门',base).error,'')
  const forest=parseScene('在森林里加一扇门，找到钥匙才能开门',base).cfg
  assert.equal(forest.theme,'wood')
  assert.equal(forest.rules.find(r=>r.event==='count').value,1)
  const room=parseScene('做一个森林密室。30 秒内点三把钥匙，门就打开。点门过关。第二把钥匙藏到右上角。',base).cfg
  assert.equal(room.time,30)
  assert.deepEqual(room.entities.slice(0,3).map(e=>[e.x,e.y]),[[186,212],[840,132],[558,166]])
  const before=structuredClone(room)
  assert.ok(parseScene('限时 20 秒，把第四把钥匙移到左下角',room).error)
  assert.ok(parseScene('把第一把钥匙放到右上角',room).error)
  assert.deepEqual(room,before)
  for(const prompt of ['钥匙密室','灯塔救援','森林密室，30秒内点三把钥匙，门就打开。点门过关。']) {
    assert.equal(parseScene(prompt,base).error,'',prompt)
  }
  for(const prompt of ['集齐一把钥匙开门，每点一次加时2秒','限时 10.5 秒，点亮两座灯塔后出现救援船','集齐三把钥匙开门，限时20秒再改为40秒']) {
    assert.ok(parseScene(prompt,base).error,prompt)
  }
  for(const text of ['集齐12把钥匙开门','集齐2.5把钥匙开门','集齐三把钥匙开门并联机'])assert.ok(parseScene(text,base).error)
})

test('two local fighters replay the same inputs through the embedded engine', () => {
  const base = weft.decodeDuel('做一个双人对战游戏，限时 60 秒，每人 100 点生命值')
  assert.deepEqual(base, {cfg: {mode: 'duel', time: 60, hp: 100}, error: ''})
  const {cfg} = weft.decodeDuel('血量改为 18 点', base.cfg)
  assert.equal(weft.validate(cfg), '')
  assert.equal(base.cfg.hp, 100)
  for (const invalid of [{...cfg, hp: 0}, {...cfg, time: 1}, {...cfg, target: 1}]) {
    assert.ok(weft.validate(invalid))
    assert.throws(() => weft.newGame(invalid))
  }

  const game = weft.newGame(cfg), replay = weft.newGame(cfg)
  try {
    const start = game.snapshot()
    assert.deepEqual(start.fighters.map(f => f.hp), [18, 18])
    assert.throws(() => game.duel([{}]))
    assert.throws(() => game.step(1 / 60, 0, 0, null))
    assert.throws(() => game.tap(0, 0))
    assert.deepEqual(game.snapshot(), start)
    let state = start
    for (let i = 0; i < 60 && state.outcome === 'running'; i++) {
      const inputs = [{skill: i === 0}, {dx: -1}]
      state = game.duel(inputs)
      assert.deepEqual(replay.duel(inputs), state)
    }
    assert.equal(state.outcome, 'p1')
    assert.equal(state.fighters[1].pose, 'ko')
    assert.equal(state.events[0].blocked, false)
    assert.deepEqual(game.snapshot(), state)
  } finally {
    game.free()
    replay.free()
  }
  assert.throws(() => game.duel([{}, {}]), /重新开始/)
})

test('badminton edits, two-player replays and freed sessions use the embedded Rust engine', () => {
  const base = weft.decodeBadminton('帮我加入打羽毛球小游戏')
  assert.deepEqual(base, {cfg: {mode: 'badminton', players: 1, target: 5}, error: ''})
  const {cfg} = weft.decodeBadminton('改为双人同屏，先得一分获胜', base.cfg)
  assert.deepEqual(cfg, {mode: 'badminton', players: 2, target: 1})
  assert.equal(weft.validate(cfg), '')
  assert.ok(weft.decodeBadminton('改成单人，增加一分钟', cfg).error)
  for (const invalid of [{...cfg, players: 3}, {...cfg, target: 22}, {...cfg, target: 1.5}, {...cfg, time: 10}]) {
    assert.ok(weft.validate(invalid))
    assert.throws(() => weft.newGame(invalid))
  }

  const game = weft.newGame(cfg), replay = weft.newGame(cfg)
  try {
    const start = game.snapshot()
    assert.equal(start.phase, 'serve')
    assert.deepEqual(start.canHit, [true, false])
    assert.throws(() => game.badminton([{}]))
    assert.throws(() => game.badminton([{jump: true}, {}]))
    assert.throws(() => game.duel([{}, {}]))
    assert.throws(() => game.step(1 / 60, 0, 0, null))
    assert.throws(() => game.tap(0, 0))
    assert.deepEqual(game.snapshot(), start)
    let state = start
    for (let tick = 0; tick < 180 && state.outcome === 'running'; tick++) {
      const inputs = [{hit: tick === 0}, {hit: true}]
      state = game.badminton(inputs)
      assert.deepEqual(replay.badminton(inputs), state)
    }
    assert.equal(state.outcome, 'p2')
    assert.equal(state.reason, 'landed')
    assert.equal(state.best, 2)
    assert.deepEqual(state.score, [0, 1])
    assert.deepEqual(game.snapshot(), state)
  } finally {
    game.free()
    replay.free()
  }
  assert.throws(() => game.badminton([{}, {}]), /重新开始/)
})

test('solo badminton ignores second-player input, returns the serve and serves again after scoring', () => {
  const {cfg} = weft.decodeBadminton('单人羽毛球，抢两分')
  const game = weft.newGame(cfg)
  try {
    let state = game.badminton([{hit: true}, {}])
    assert.equal(state.phase, 'rally')
    for (let tick = 0; tick < 360 && state.outcome === 'running'; tick++) {
      state = game.badminton([{}, {dx: 1}])
    }
    assert.equal(state.outcome, 'p2')
    assert.deepEqual(state.score, [0, 2])
    assert.equal(state.best, 2)
    assert.equal(state.rally, 1)
  } finally {
    game.free()
  }
})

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
