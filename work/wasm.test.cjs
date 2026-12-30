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

test('arcade snapshots, inputs and replay work in the embedded module', () => {
  for (const [mode, label] of Object.entries({snake:'贪吃蛇',bricks:'打砖块',memory:'翻牌配对',mole:'打地鼠'})) {
    const {cfg,error} = weft.decode(label+'，目标改为1', weft.defaults())
    assert.equal(error, '')
    assert.equal(cfg.mode, mode)
    const one = weft.newGame(cfg, 123), two = weft.newGame(cfg, 123)
    for (const game of [one,two]) {
      const start = game.snapshot().arcade
      assert.equal(start.kind,mode)
      if (mode === 'mole') {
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
const {parseScene} = new Function('weft','copy',client+'\nreturn {parseScene}')(weft,structuredClone)

test('fixed 60 Hz steps preserve five seconds at different display rates and pause on a long stall',()=>{
  let replay
  for (const hz of [5,10,15,30,60,90,120,144]) {
    const g=weft.newGame({...weft.defaults(),mode:'avoid',lives:9},42)
    try {
      for (let i=1;i<=hz*5;i++) assert.equal(g.frame(i*1000/hz).paused,false)
      const snapshot=g.snapshot()
      assert.ok(Math.abs(snapshot.time-5)<1e-8)
      assert.equal(g.replay().steps.length,300)
      replay??=snapshot
      assert.deepEqual(snapshot,replay)
      assert.equal(g.frame(7000).paused,true)
      assert.deepEqual(g.snapshot(),snapshot)
      g.resume()
      assert.equal(g.frame(100).tick,306)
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

test('ordered scene clicks at the deadline, replay evidence, pause and stale handles',()=>{
  const {cfg}=parseScene('集齐三把钥匙开门，限时10秒',weft.defaults())
  const click=(ms,seq,{x,y})=>({ms,seq,player:1,device:{kind:'pointer',phase:'down',x,y}})
  const door=cfg.entities.at(-1)
  for(const [ms,expected] of [[9995,'won'],[10000,'won'],[10000.1,'lost'],[10025,'lost']]){
    const g=weft.newGame(cfg)
    try{
      for(let t=500;t<=9500;t+=500)g.frame(t)
      g.frame(9900)
      const batch=[door,...cfg.entities.slice(0,-1),door]
      batch.forEach((obj,i)=>g.input(click(ms,i+1,obj)))
      const result=g.frame(10100)
      assert.equal(result.tick,600)
      assert.equal(result.state.outcome,expected)
      assert.equal(result.state.time,10)
      assert.equal(result.hits.length,expected==='won'?4:0)
      assert.deepEqual(g.frame(10700).hits,[])
      assert.equal(g.verifyReplay(),null)
      const {header,steps}=g.replay()
      assert.equal(header.version,1)
      assert.equal(header.hz,60)
      assert.equal(header.seed,0)
      assert.deepEqual(steps.at(-1).objects,expected==='won'?cfg.entities.map(e=>e.id):[])
      assert.throws(()=>g.tap(door.x,door.y))
    }finally{g.free()}
    assert.throws(()=>g.replay())
  }
  const g=weft.newGame(cfg)
  try{
    const ev=click(8,1,cfg.entities[0])
    assert.throws(()=>g.input({...ev,object:door.id}))
    assert.throws(()=>g.input({...ev,device:{kind:'won'}}))
    g.input(ev)
    g.pause()
    assert.equal(g.frame(30000).paused,true)
    g.resume()
    assert.equal(g.frame(50).state.count,0)
    g.input(click(50,2,cfg.entities[0]))
    assert.equal(g.frame(100).state.count,1)
    assert.equal(g.verifyReplay(),null)
  }finally{g.free()}
})

test('timed controls drive both platform players independently in real WASM',()=>{
  const cfg={...weft.defaults(),mode:'duo',target:1}
  const g=weft.newGame(cfg,987)
  try{
    const initial=g.snapshot().stage.actors
    for(const [player,code] of [[1,'KeyD'],[2,'ArrowUp']]){
      g.input({ms:0,player,seq:player,device:{kind:'key',code,down:true}})
    }
    const {state:{stage:{actors}}}=g.frame(100)
    assert.ok(actors[0].x>initial[0].x)
    assert.ok(actors[1].y<initial[1].y)
    assert.equal(g.verifyReplay(),null)
  }finally{g.free()}
})

test('moving the upgraded wall changes the rendered scene, movement and interaction together',()=>{
  const assets=Object.fromEntries(require('./models/catalog.json').map(({file,id,version})=>
    [id+'-v'+version,readFileSync(join(__dirname,'models/generated',file),'base64')]))
  const {cfg}=weft.decode3d('3D 密室')
  const edited=weft.upgrade3d(cfg)
  assert.equal(cfg.version,3)
  assert.equal(edited.version,4)
  assert.throws(()=>weft.spatial(edited,{...assets,'wall-v1':''}),/wall/)
  const moved=structuredClone(edited)
  moved.wall.x=21
  const pixels=[]
  for(const spec of [cfg,edited,moved]){
    const g=weft.spatial(spec,assets)
    try{
      pixels.push(Buffer.from(g.pixels(480,270)))
      for(const [dx,dz,ticks] of [[1,0,80],[0,-1,41]]){
        for(let i=0;i<ticks;i++)g.advance(1/60,{dx,dz,interact:false})
      }
      assert.equal(g.snapshot().nearby,spec===moved?'key-2':null)
      const state=g.advance(1/3,{dx:0,dz:-1,interact:true})
      assert.equal(state.count,spec===moved?1:0)
      assert.equal(state.player[1]<0,spec===moved)
    }finally{g.free()}
  }
  assert.ok(pixels[0].equals(pixels[1]))
  assert.ok(!pixels[1].equals(pixels[2]))
})

test('secondary group is part of timed snapshots and replay, even with a shared model',()=>{
  const assets=Object.fromEntries(require('./models/catalog.json').map(({file,id,version})=>
    [id+'-v'+version,readFileSync(join(__dirname,'models/generated',file),'base64')]))
  const cfg=weft.upgrade3d(weft.decode3d('3D 密室').cfg)
  cfg.secondary={sources:['key-1'],value:1}
  cfg.rules.find(r=>r.event==='count').value=2
  const g=weft.spatial(cfg,assets)
  try{
    g.input({ms:0,seq:1,player:1,device:{kind:'key',code:'KeyW',down:true}})
    for(let ms=100;ms<=1500;ms+=100){
      if(ms===1100)g.input({ms:1095,seq:2,player:1,device:{kind:'key',code:'KeyE',down:true}})
      g.frame(ms)
    }
    const state=g.snapshot()
    assert.equal(state.count,0)
    assert.equal(state.secondaryCount,1)
    assert.equal(state.entities.find(e=>e.id==='door').enabled,false)
    assert.deepEqual(g.replay().steps.flatMap(step=>step.objects),['key-1'])
    assert.equal(g.verifyReplay(),null)
  }finally{g.free()}
})

// The exact same level is exercised by native Rust and the delivered module.
// Only submit device inputs here. All targeting and rules live in Rust.
const rescue = () => structuredClone(require('../crates/weft-engine/tests/fixtures/rescue.json'))
function planarRescue() {
  const {time,theme,entities,behaviors}=rescue()
  return {version:2,mode:'scene',time,theme,behaviors,rules:[],
    entities:entities.map(({id,kind,visible,enabled},i)=>({id,kind,visible,enabled,x:100+i*100,y:200}))}
}
function sceneAssets() {
  return Object.fromEntries(require('./models/catalog.json').map(({file,id,version})=>
    [id+'-v'+version,readFileSync(join(__dirname,'models/generated',file),'base64')]))
}

test('embedded behavior validation rejects missing references, cycles, unknown versions and excessive events',()=>{
  for(const make of [planarRescue,rescue]){
    for(const [edit,reason] of [
      [b=>{b.events[0].trigger.entity='missing'},/missing/],
      [b=>{b.events[0].actions[0].entity='absent'},/absent/],
      [b=>{b.version=9},/版本/],
      [b=>{b.events[1].trigger=b.events[0].trigger},/重复/],
      [b=>{b.events.find(e=>e.id==='power-on').actions=[{action:'set_variable',variable:'power',value:2}]},/循环/],
      [b=>{b.events=Array(65).fill({id:'x',trigger:{trigger:'start'},conditions:[],actions:[{action:'win'}]})},/上限/]
    ]){
      const cfg=make()
      edit(cfg.behaviors)
      assert.match(weft.validate(cfg),reason)
      assert.throws(()=>cfg.mode==='scene'?weft.newGame(cfg,1):weft.spatial(cfg,{}),reason)
    }
    assert.equal(weft.validate(make()),'')
  }
})

test('one embedded 2D tick handles ordered inputs, repeated targets and independent sessions',()=>{
  const cfg=planarRescue()
  const g=weft.newGame(cfg,1),other=weft.newGame(cfg,1)
  try{
    let seq=0
    const click=(i,ms)=>g.input({ms,seq:++seq,player:1,device:{kind:'pointer',phase:'down',x:100+i*100,y:200}})
    for(const i of [7,5,4,0,0,2,1,3,4,6,6,7])click(i,1)
    const first=g.frame(17).state
    assert.equal(first.outcome,'running')
    assert.deepEqual(first.behaviors.counters,{keys:3,beacons:1})
    assert.equal(first.behaviors.variables.power,1)
    assert.equal(first.behaviors.timers.rescue,599)
    assert.equal(first.entities[7].visible,false)
    assert.deepEqual(other.snapshot().behaviors.counters,{keys:0,beacons:0})
    click(5,18)
    click(7,19)
    const end=g.frame(34).state
    assert.equal(end.outcome,'won')
    assert.equal(end.behaviors.timers.rescue,0)
    assert.deepEqual(g.replay().steps.flatMap(step=>step.objects),
      ['key-1','key-3','key-2','door','battery','east','west','boat'])
    assert.equal(g.verifyReplay(),null)
    assert.deepEqual(cfg,planarRescue())
  }finally{g.free();other.free()}
})

test('embedded 3D rescue uses real movement, models, timers and replay in one level',()=>{
  const cfg=rescue()
  const g=weft.spatial(cfg,sceneAssets())
  try{
    const initial=Buffer.from(g.pixels(640,360))
    let seq=0
    for(let tick=1;tick<=360;tick++){
      const ms=(tick-1)*1000/60
      const key=(code,down)=>g.input({ms,seq:++seq,player:1,device:{kind:'key',code,down}})
      if(tick===1)key('KeyW',true)
      if(tick===101){key('KeyW',false);key('KeyD',true)}
      if(tick===261){key('KeyD',false);key('KeyS',true)}
      if([1,40,41,80,140,180,220,260,261,310,360].includes(tick)){
        key('KeyE',true)
        key('KeyE',false)
      }
      if(tick%10===0)g.frame(tick*1000/60)
      if(tick===180)assert.equal(g.snapshot().entities[4].visible,true)
      if(tick===260)assert.equal(g.snapshot().entities[7].visible,false)
      if(tick===310){
        assert.equal(g.snapshot().entities[7].visible,true)
        assert.equal(g.snapshot().outcome,'running')
      }
    }
    const end=g.snapshot()
    assert.equal(end.outcome,'won')
    assert.deepEqual(end.behaviors.counters,{keys:3,beacons:2})
    assert.deepEqual(g.replay().steps.flatMap(step=>step.objects),cfg.entities.map(e=>e.id))
    assert.equal(g.verifyReplay(),null)
    assert(!initial.equals(Buffer.from(g.pixels(640,360))))
  }finally{g.free()}
})

test('v2, v3 and v4 without behavior blocks retain legacy snapshot fields',()=>{
  const planar=parseScene('集齐三把钥匙开门',weft.defaults()).cfg
  const old=weft.decode3d('3D 密室').cfg
  const assets=sceneAssets()
  for(const cfg of [planar,old,weft.upgrade3d(old)]){
    assert(!Object.hasOwn(cfg,'behaviors'))
    const g=cfg.mode==='scene'?weft.newGame(cfg,1):weft.spatial(cfg,assets)
    try{
      const state=g.snapshot()
      assert(!Object.hasOwn(state,'behaviors'))
      assert(!Object.hasOwn(state,'secondaryCount'))
      assert.equal(state.count,0)
      assert.equal(state.outcome,'running')
      assert.equal(g.verifyReplay(),null)
    }finally{g.free()}
  }
})
