'use strict'
// Use the delivered HTML as a player would. These checks need only Node.js.
const assert = require('node:assert/strict')
const {readFileSync} = require('node:fs')
const {join} = require('node:path')
const test = require('node:test')
const html = readFileSync(join(__dirname, '..', 'desktop', 'src-tauri', 'dist', 'index.html'), 'utf8')
const src = readFileSync(join(__dirname, 'src', 'bridge.js'), 'utf8')
const payload = html.match(/const weft = createWeft\('([A-Za-z0-9+/=]+)'\)/)?.[1]
assert.ok(payload, 'The offline file must include a WebAssembly engine')
const bridge = src.replace('/*__WASM__*/', () => payload)
assert.ok(html.includes(bridge), 'Release uses the current JS bridge')
const weft = new Function(bridge + '\nreturn weft')()
const client = ['scenes.js','authoring.js','game.js'].map(file=>readFileSync(join(__dirname,'src',file),'utf8')).join('\n')
const {parseScene,simulationClock} = new Function('weft','copy',client+'\nreturn {parseScene,simulationClock}')(weft,structuredClone)

test('mobile controls reach Rust, replay in both orientations and preserve old step requests',()=>{
  for(const portrait of [false,true]){
    const spawn=()=>weft.newGame({...weft.defaults(),mode:'collect'},73,portrait)
    const original=spawn(), game=spawn(), replay=spawn()
    try{
      const {x,y}=game.snapshot().player
      const move=(pad,dx=0,dy=0,touch=null)=>{
        const args=[.05,dx,dy,touch,pad]
        const state=game.step(...args)
        assert.deepEqual(state,replay.step(...args))
        return state.player
      }
      assert.deepEqual(move({right:true,up:true}),original.step(.05,1,-1,null).player)
      assert.deepEqual(move({left:true,right:true,down:true,boost:true}),{x:x+22,y:y+11})
      assert.deepEqual(move({precision:true,boost:true,left:true},0,-1),{x:x+11,y})
      assert.deepEqual(move({left:true},1),{x:x+11,y})
      assert.deepEqual(move(),{x:x+11,y})
      const drag=move({precision:true},0,0,{x:x+111,y})
      assert.ok(drag.x>x+11&&drag.x<x+50)
      assert.throws(()=>game.step(.05,0,0,null,{up:1}))
      assert.throws(()=>game.step(.05,0,0,null,{speed:99}))
      assert.deepEqual(game.snapshot(),replay.snapshot())
    }finally{original.free();game.free();replay.free()}
  }
})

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

test('portrait games use upright coordinates for spawns, collisions, taps, movement and replay',()=>{
  for (const mode of ['tap','avoid','collect']) {
    const cfg={...weft.defaults(),mode,lives:9,target:8,time:15}
    const wide=weft.newGame(cfg,17), phone=weft.newGame(cfg,17,true)
    const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7)
    function compare(a,b) {
      assert.deepEqual([b.count,b.hp,b.time,b.outcome],[a.count,a.hp,a.time,a.outcome])
      for (const key of ['objects','events','player']) {
        const list=[a[key]].flat(), rotated=[b[key]].flat()
        assert.equal(rotated.length,list.length)
        list.forEach(({x,y,bad},i)=>{
          near(rotated[i].x,y)
          near(rotated[i].y,960-x)
          assert.equal(rotated[i].bad,bad)
        })
      }
    }
    try {
      compare(wide.snapshot(),phone.snapshot())
      if(mode==='tap'){
        compare(wide.tap(290,280),phone.tap(280,670))
        assert.equal(phone.snapshot().count,1)
        assert.equal(phone.tap(280,670).count,1)
      }
      for(let i=0;i<930;i++){
        const drag=i%120<60
        compare(wide.step(1/60,-1,1,drag?{x:500,y:260}:null),
          phone.step(1/60,1,1,drag?{x:260,y:460}:null))
      }
      assert.notEqual(phone.snapshot().outcome,'running')
    } finally {wide.free();phone.free()}
  }
})
