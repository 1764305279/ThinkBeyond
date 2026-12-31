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

test('spatial assets transfer once per instance group, Rust draws both presets and rejects stale handles',()=>{
  const assets=Object.fromEntries(require('./models/catalog.json').map(({file,id,version})=>
    [id+'-v'+version,readFileSync(join(__dirname,'models/generated',file),'base64')]))
  for(const name of ['3D 密室','3D 灯塔救援']){
    const {cfg,error}=weft.decode3d(name)
    assert.equal(error,'')
    assert.equal(weft.validate(cfg),'')
    assert.throws(()=>weft.spatial(cfg,{...assets,'stage-v1':''}),/stage/)
    const game=weft.spatial(cfg,assets)
    const initial=Buffer.from(game.pixels(640,360))
    assert.equal(initial.length,640*360*4)
    assert(new Set(initial).size>140)
    assert(initial.equals(Buffer.from(game.pixels(640,360))))
    assert.equal(game.pixels(960,540).length,960*540*4)
    assert(initial.equals(Buffer.from(game.pixels(640,360))))
    for(let i=0;i<3;i++)game.advance(.5,{dx:0,dz:-1,interact:false})
    const one=game.advance(1/60,{dx:0,dz:0,interact:true})
    assert.equal(one.count,1)
    assert(!initial.equals(Buffer.from(game.pixels(640,360))))
    game.pause()
    assert.deepEqual(game.snapshot(),one)
    game.free()
    assert.throws(()=>game.pixels(640,360),/结束/)
    assert.throws(()=>game.snapshot(),/结束/)
  }
})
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
      const before=g.snapshot()
      assert.throws(()=>g.platformStep(1/60,1,true,-1,true))
      assert.deepEqual(g.snapshot(),before)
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

test('arcade snapshots, inputs and replay work in the embedded module', () => {
  for (const [mode, label] of Object.entries({snake:'贪吃蛇',bricks:'打砖块',memory:'翻牌配对',mole:'打地鼠',fish:'大鱼吃小鱼'})) {
    const {cfg,error} = weft.decode(label+'，目标改为1', weft.defaults())
    assert.equal(error, '')
    assert.equal(cfg.mode, mode)
    const one = weft.newGame(cfg, 123), two = weft.newGame(cfg, 123)
    for (const game of [one,two]) {
      const start = game.snapshot().arcade
      assert.equal(start.kind,mode)
      if (mode === 'fish') {
        assert.equal(cfg.theme, 'sea')
        assert.ok(start.school.some(f => f.danger))
        const food = start.school.find(f => !f.danger)
        game.tap(food.x,food.y)
        for (let i=0;i<18;i++) game.step(0.05,0,0,null)
        assert.ok(game.snapshot().arcade.size > start.size)
      } else if (mode === 'mole') {
        const h = start.holes.find(h => h.open && !h.bad)
        game.tap(h.x,h.y)
      } else {
        for (let i=0;i<65;i++) game.step(0.05,0,0,null)
        if (mode === 'memory') for (const c of start.cards) game.tap(c.x,c.y)
      }
      assert.equal(game.snapshot().outcome,'won',mode)
      assert.equal(game.snapshot().count,1)
    }
    assert.deepEqual(one.snapshot(),two.snapshot())
    one.free()
    two.free()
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

test('guided creation preserves explicit choices even when they equal the recommendations', () => {
  const suggested = weft.analyzeCreation('森林')
  const chosen = weft.analyzeCreation('森林，45 秒', 'collect')
  assert.equal(suggested.error, '')
  assert.equal(chosen.error, '')
  assert.deepEqual(chosen.cfg, suggested.cfg)
  assert.equal(suggested.sources.mode, 'recommended')
  assert.equal(suggested.sources.time, 'recommended')
  assert.deepEqual(chosen.sources, {...suggested.sources, mode: 'explicit', time: 'explicit'})
})

test('guided creation uses Rust analysis for text and selection, while decode stays compatible', () => {
  const tap = weft.analyzeCreation('森林，限时 30 秒，点击 12 只萤火虫')
  assert.equal(tap.error, '')
  assert.deepEqual(tap.cfg, {
    ...weft.defaults(), theme: 'wood', mode: 'tap', time: 30, target: 12, item: 'light'
  })
  assert.deepEqual(tap.sources, {
    theme: 'explicit', mode: 'explicit', time: 'explicit', target: 'explicit',
    lives: 'recommended', speed: 'recommended', item: 'explicit'
  })
  assert.equal(tap.validation.error, '')
  assert.deepEqual(tap.options.modes, ['collect', 'tap', 'avoid'])
  assert(tap.options.fields.includes('target'))

  const avoid = weft.analyzeCreation('森林，坚持 30 秒')
  assert.equal(avoid.cfg.mode, 'avoid')
  assert(!avoid.options.fields.includes('target'))
  assert(!avoid.options.fields.includes('item'))

  assert.match(weft.analyzeCreation('森林，10 秒，点击 12 只萤火虫').error, /时间太短/)
  assert.match(weft.analyzeCreation('森林，目标 12', 'avoid').error, /不一致|躲避/)

  const old = weft.defaults()
  const legacy = weft.decode('森林里点击 8 只萤火虫，限时 30 秒', old)
  assert.equal(legacy.error, '')
  assert.deepEqual(legacy.cfg, {
    ...old, theme: 'wood', mode: 'tap', time: 30, target: 8, item: 'light'
  })
  assert.deepEqual(old, weft.defaults())
})

test('intent coverage survives rejection without extending the seven saved fields', () => {
  const old = weft.defaults()
  const mixed = weft.analyzeCreation('森林寻宝，梦幻氛围，支持双人合作')
  assert.ok(mixed.error)
  assert.equal(mixed.cfg, undefined)
  assert.deepEqual(mixed.coverage, {covered:['theme','mode'],ignored:['梦幻氛围'],unsupported:['支持双人合作']})
  const edit = weft.analyzeEdit('45秒，目标8个，梦幻氛围', old)
  assert.deepEqual(edit.coverage, {covered:['time','target'],ignored:['梦幻氛围'],unsupported:[]})
  assert.deepEqual(edit.cfg, {...old,target:8})
  assert.deepEqual(weft.decode('45秒，目标8个，梦幻氛围', old), {cfg:edit.cfg,error:''})
})

test('registered operations are validated, atomic and bound to one baseline and request', () => {
  const old = weft.defaults(), context = {old,baseRevision:7}
  const next = {...old,theme:'wood',mode:'tap',time:30,target:8,item:'light',lives:5,speed:1}
  const preview = () => weft.previewEdit(context,next)
  for (const candidate of [old,{...next,time:9},{...next,target:50},{...next,author:'demo'},{...next,allow:true}]) {
    assert.ok(weft.previewEdit(context,candidate).error)
  }
  const first = preview()
  assert.equal(first.baseRevision,7)
  assert.deepEqual(first.operations.map(o=>o.op),['setTheme','setMode','setTime','setTarget','setLives','setSpeed','setItem'])
  assert.deepEqual(first.cfg,next)
  const second = preview()
  assert.ok(weft.applyEdit(first.requestId,context).error)
  second.operations[0].value = 'neon'
  second.cfg.theme = 'sea'
  assert.deepEqual(weft.applyEdit(second.requestId,context).cfg,next)
  assert.ok(weft.applyEdit(second.requestId,context).error)
  assert.ok(weft.applyEdit(preview().requestId,{...context,baseRevision:8}).error)
  assert.ok(weft.applyEdit(preview().requestId,{...context,old:{...old,time:46}}).error)
  const last = preview()
  weft.cancelEdit(last.requestId)
  assert.ok(weft.applyEdit(last.requestId,context).error)
  assert.deepEqual(old,weft.defaults())
})

test('selected objects and areas use stable IDs, validate geometry and preserve bindings', () => {
  const old = {version:2,mode:'scene',theme:'wood',time:45,entities:[
    {id:'first',kind:'key',x:120,y:132,visible:true,enabled:true},
    {id:'second',kind:'key',x:300,y:210,visible:true,enabled:true},
    {id:'exit',kind:'door',x:810,y:300,visible:true,enabled:false}
  ],rules:[
    {event:'tap',source:'first',action:'take'}, {event:'tap',source:'second',action:'take'},
    {event:'count',value:2,target:'exit',action:'activate'}, {event:'tap',source:'exit',action:'win'}
  ]}
  const context = {old,baseRevision:1,selection:{id:'second'}}
  const preview = text => weft.previewSelection(context,text)
  const move = preview('把这个改成宝石，并把它移到右上角')
  assert.deepEqual(move.operations,[{op:'setKind',id:'second',value:'gem'},{op:'moveEntity',id:'second',x:840,y:132}])
  assert.deepEqual(move.cfg.rules,old.rules)
  assert.ok(weft.applyEdit(move.requestId,{...context,selection:{id:'first'}}).error)
  assert.match(preview('移到左上角').error,/太近/)
  assert.ok(preview('改成星星，添加怪物').error)
  assert.ok(weft.previewSelection({...context,selection:{id:'missing'}},'改成宝石').error)
  const region = {...context,selection:{region:'topLeft'}}
  const group = weft.previewSelection(region,'把这个区域改成灯塔')
  assert.deepEqual(group.operations.map(o=>o.id),['first','second'])
  assert.deepEqual(weft.applyEdit(group.requestId,region).cfg.entities.map(e=>e.kind),['beacon','beacon','door'])
  const changed = structuredClone(old)
  changed.rules[0].action='light'
  assert.ok(weft.previewEdit({old,baseRevision:1},changed).error)
  assert.equal(old.entities[1].kind,'key')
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
