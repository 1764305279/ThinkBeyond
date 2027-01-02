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
test('terrain v1 matches the native fixture and does not mutate a live game', () => {
  const cfg = {version:1, seed:42, width:5, height:3, scale:4, roughness:50}
  const game = weft.newGame(weft.defaults(), 1)
  try {
    const before = game.snapshot()
    const map = weft.generateTerrain(cfg)
    assert.deepEqual(map, {width:5, height:3, heights:[
      206,186,123,118,122,180,181,136,117,126,149,146,159,141,126
    ]})
    const max = weft.generateTerrain({...cfg, seed:0xffffffff, width:256, height:256})
    assert.equal(max.heights.length, 65536)
    for (const change of [{seed:-1},{seed:0x100000000},{width:257},{height:0},{scale:2.5},
      {roughness:101},{version:2},{heights:[]}]) {
      assert.throws(() => weft.generateTerrain({...cfg, ...change}))
    }
    assert.deepEqual(weft.generateTerrain(cfg), map)
    assert.deepEqual(game.snapshot(), before)
  } finally { game.free() }
})

test('live previews separate button styles from validated game rules',()=>{
  const plan=weft.splitPreview('把开场按钮换成薄荷绿，目标改成 8 只，时间别动。',12)
  assert.deepEqual(plan,{tone:'mint',rules:'目标改成 8 只',keepTime:true,keepTarget:false})
  const old={...weft.defaults(),mode:'tap',theme:'wood',time:30,item:'light',target:12}
  assert.deepEqual(weft.decode(plan.rules,old).cfg,{...old,target:8})
  assert.ok(weft.splitPreview('按钮改成绿色，配色改成天蓝',12).error)
})

test('studio replay owns its seed and config, preserves same-tick taps and stops at timeout',()=>{
  const cfg={...weft.defaults(),mode:'tap',target:2,time:10,lives:3}
  const live=weft.playtest(cfg,0xffffffff)
  const before=live.snapshot()
  cfg.target=1
  const first=live.tap(290,280)
  assert.equal(first.outcome,'running')
  const frames=[first]
  for(let i=0;i<600;i++)frames.push(live.step(1/60,0,0,null))
  assert.equal(frames.at(-2).outcome,'running')
  assert.equal(frames.at(-1).outcome,'lost')
  assert.equal(frames.at(-1).time,10)
  const archive=live.seal()
  assert.equal(archive.steps,600)
  assert.equal(archive.seed,0xffffffff)
  assert.throws(()=>live.snapshot(),/结束/)
  const a=archive.play(),b=archive.play()
  archive.free()
  assert.throws(()=>archive.play(),/结束/)
  for(const [tick,state] of frames.entries()){
    const frame=a.next()
    assert.deepEqual(frame,{tick,state,done:tick===600})
  }
  assert.throws(()=>a.next(),/结束/)
  assert.deepEqual(b.next().state,first)
  a.free();b.free()
  assert.throws(()=>b.next(),/结束/)
  const retry=weft.playtest({...cfg,target:2},0xffffffff)
  assert.deepEqual(retry.snapshot(),before)
  retry.tap(290,280)
  const win=retry.tap(720,177)
  const log=retry.seal(), replay=log.play()
  assert.equal(win.outcome,'won')
  assert.deepEqual(replay.next(),{tick:0,state:win,done:true})
  replay.free();log.free()
})

test('the last hit and win settle independently of the sealed studio recording',()=>{
  const cfg={...weft.defaults(),mode:'tap',target:1}
  const layer=style=>({id:style,version:1,preset:'motif',delayMs:0,
    params:{style,color:'#123456',accent:'#fedcba',radiusPx:126,durationMs:500}})
  const effects={schemaVersion:1,pickup:[layer('critical')],win:[layer('complete')]}
  const live=weft.playtest(cfg,17,null,{effects})
  let tail,log,viewer
  try{
    assert.throws(()=>live.takeFeedback())
    const hit=live.tap(290,280)
    assert.equal(hit.outcome,'won')
    tail=live.takeFeedback()
    assert.throws(()=>live.takeFeedback())
    log=live.seal()
    assert.throws(()=>live.snapshot())
    viewer=log.play()
    log.free()
    const frame=tail.settle(.05)
    assert.deepEqual(frame.layers.map(l=>l.center),[{x:290,y:280},{x:480,y:270}])
    assert.ok(frame.layers.every(l=>l.alpha>0&&l.marks.length))
    assert.deepEqual(viewer.next(),{tick:0,state:hit,done:true})
    for(let i=0;i<10;i++)tail.settle(.05)
    assert.equal(tail.settle(.05),null)
    tail.free()
    assert.throws(()=>tail.settle(.05))
  }finally{tail?.free();viewer?.free();log?.free();live.free()}
})

test('studio records drag and held keys separately from unrelated player sessions',()=>{
  const cfg={...weft.defaults(),time:30,target:3}
  const live=weft.playtest(cfg,19),other=weft.newGame(cfg,6)
  const frames=[live.snapshot()]
  for(let i=0;i<300;i++){
    other.step(1/60,-1,0,null)
    frames.push(live.step(1/60,i<30?1:0,0,i>=30?{x:315,y:187}:null))
  }
  const log=live.seal()
  assert.equal(log.inputs,300)
  const replay=log.play()
  for(const state of frames)assert.deepEqual(replay.next().state,state)
  replay.free();log.free();other.free()
})

test('cow run accepts discrete actions, isolates seeds and frees stopped games', () => {
  const a = weft.newCowRun(13), b = weft.newCowRun(13)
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

test('ski course metadata stays separate from fixed-step state and released handles', () => {
  for (const level of [0, 4, 1.5]) assert.throws(() => weft.newSki(level))
  const a = weft.newSki(1), b = weft.newSki(3)
  const initial = b.snapshot()
  assert.equal(a.course.features[0].kind, 'ring')
  assert.equal(b.course.length, 1580)
  assert.throws(() => a.step(0.05, {jump: 1}))
  const moving = a.step(0.05, {turn: -1, jump: true})
  assert.ok(moving.height > 0 && moving.x < 0 && moving.ticks === 6)
  assert.deepEqual(b.snapshot(), initial)
  a.free()
  a.free()
  assert.throws(() => a.snapshot())
  b.free()
})

test('textured floors change only pixels and survive resize, replay and failed replacement',()=>{
  const assets=JSON.parse(html.split('id="models">')[1].split('</script>')[0])
  const floors=Object.keys(assets).filter(k=>k.startsWith('floor-v')&&k!=='floor-v1')
  assert.ok(floors.includes('floor-v2'))
  for(const name of ['3D 密室','3D 灯塔救援']){
    const original=weft.decode3d(name).cfg
    const cfg=weft.upgrade3d(original)
    const run=game=>{
      const states=[]
      for(let i=0;i<90;i++)states.push(game.advance(1/60,{dx:0,dz:-1,interact:false}))
      states.push(game.advance(1/60,{dx:0,dz:0,interact:true}))
      game.free()
      return states
    }
    const base=weft.spatial(cfg,assets)
    const before=Buffer.from(base.pixels(640,360)), expected=run(base)
    const frames=[before]
    for(const file of floors){
      const stage={id:'floor',version:Number(file.slice(7))}
      const next={...cfg,stage}
      assert.equal(weft.validate(next),'')
      assert.throws(()=>weft.spatial(next,{...assets,[file]:''}),/floor/)
      const game=weft.spatial(next,assets)
      const after=Buffer.from(game.pixels(640,360))
      assert.ok(frames.every(frame=>!after.equals(frame)))
      frames.push(after)
      const bad=Buffer.from(assets[file],'base64')
      bad[bad.length-1]^=1
      assert.throws(()=>game.load(stage,bad),/损坏/)
      assert.deepEqual(Buffer.from(game.pixels(640,360)),after)
      game.pixels(480,270)
      assert.deepEqual(Buffer.from(game.pixels(640,360)),after)
      assert.deepEqual(run(game),expected)
      assert.equal(original.version,3)
    }
  }
})

test('3D previews and studio replay keep the selected atlas and motion preference outside gameplay inputs',()=>{
  const {cfg}=weft.decode3d('3D 密室')
  const {asset}=cfg.fx3d.interact
  const assets=sceneAssets(),live=weft.playtest(cfg,0,assets)
  const sheet=new Uint8ClampedArray(288*48*4).fill(255)
  const preview=(t=.4,reduced=false)=>Buffer.from(live.previewEffect('interact',t,reduced,480,270))
  let log,viewer
  try{
    const start=live.snapshot(),fallback=preview()
    assert.throws(()=>live.installEffect(asset,288,new Uint8Array(5*1024*1024+1)))
    assert.throws(()=>live.installEffect('missing',288,sheet))
    live.installEffect(asset,288,sheet)
    const full=preview()
    assert.equal(full.length,480*270*4)
    assert.ok(!full.equals(fallback))
    assert.throws(()=>live.installEffect(asset,288,sheet.subarray(4)))
    assert.throws(()=>live.previewEffect('bogus',.5,false,480,270))
    assert.throws(()=>preview(1.1))
    assert.ok(full.equals(preview()))
    assert.ok(preview(.1,true).equals(preview(.8,true)))
    assert.deepEqual(live.snapshot(),start)
    live.input({ms:0,seq:1,player:1,device:{kind:'key',code:'KeyW',down:true}})
    for(let ms=100;ms<=1400;ms+=100){
      if(ms===1100)live.input({ms:1095,seq:2,player:1,device:{kind:'key',code:'KeyE',down:true}})
      live.frame(ms)
    }
    const end=live.snapshot(),animated=Buffer.from(live.pixels(480,270))
    assert.equal(end.count,1)
    live.setReducedMotion(true)
    const still=Buffer.from(live.pixels(480,270))
    assert.ok(!animated.equals(still))
    assert.equal(live.verifyReplay(),null)
    log=live.seal()
    assert.equal(log.inputs,2)
    sheet.fill(0)
    assert.throws(()=>preview(),/结束/)
    viewer=log.play()
    log.free()
    let frame
    do{frame=viewer.next()}while(!frame.done)
    assert.deepEqual(frame.state,end)
    assert.ok(still.equals(Buffer.from(viewer.pixels(480,270))))
  }finally{viewer?.free();log?.free();live.free()}
})

test('orbit keeps the interaction atlas aligned with the pickable key without changing play',()=>{
  const {cfg}=weft.decode3d('3D 密室')
  const game=weft.spatial(cfg,sceneAssets())
  try{
    const start=game.snapshot(),w=480,h=270
    game.installEffect(cfg.fx3d.interact.asset,288,new Uint8ClampedArray(288*48*4).fill(255))
    function checkProjection(){
      const view=game.editorView(w,h)
      const key=view.slots.indexOf(1)
      assert.ok(key>=0)
      assert.equal(view.pick(key%w,Math.floor(key/w)),cfg.entities[0].id)
      // At the end of the cue the key is still absent, so only the effect differs.
      const after=Buffer.from(game.previewEffect('interact',1,false,w,h))
      const active=Buffer.from(game.previewEffect('interact',.4,false,w,h))
      let keyX=0,keyPixels=0,fxX=0,fxPixels=0
      for(let i=0;i<w*h;i++){
        if(view.slots[i]===1){keyX+=i%w;keyPixels++}
        const offset=i*4
        if(after.readUInt32LE(offset)!==active.readUInt32LE(offset)){fxX+=i%w;fxPixels++}
      }
      assert.ok(fxPixels>0)
      assert.ok(Math.abs(keyX/keyPixels-fxX/fxPixels)<12)
      return active
    }
    const home=checkProjection()
    game.camera('right')
    game.camera('right')
    assert.ok(!checkProjection().equals(home))
    game.camera('reset')
    assert.ok(checkProjection().equals(home))
    assert.deepEqual(game.snapshot(),start)
  }finally{game.free()}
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
    const before=game.snapshot()
    const view=game.editorView(640,360)
    assert.deepEqual(game.snapshot(),before)
    assert(initial.equals(Buffer.from(view.pixels)))
    assert.equal(view.pick(0,0),null)
    assert.equal(view.pick(640,0),null)
    assert.equal(view.pick(-1,1),null)
    for(const [index,obj] of cfg.entities.entries()){
      const pixel=view.slots.indexOf(index+1)
      assert.equal(pixel!==-1,obj.visible)
      if(obj.visible)assert.equal(view.pick(pixel%640,Math.floor(pixel/640)),obj.id)
    }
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
    assert(initial.equals(Buffer.from(view.pixels)))
    assert.throws(()=>game.editorView(640,360))
    assert.throws(()=>game.snapshot(),/结束/)
  }
})
const client = ['scenes.js','game.js'].map(file=>readFileSync(join(__dirname,'src',file),'utf8')).join('\n')
const {parseScene,sceneEdits} = new Function('weft','copy',client+'\nreturn {parseScene,sceneEdits}')(weft,structuredClone)

test('new backgrounds and aiming targets work with both embedded scene and legacy protocols',()=>{
  const base=weft.defaults()
  const {cfg}=weft.decode('古希腊，30 秒内点击 8 个标靶',base)
  assert.deepEqual(cfg,{...base,theme:'hellas',item:'bullseye',mode:'tap',target:8,time:30})
  const session=weft.newGame(cfg,7)
  try {
    const target=session.snapshot().objects.find(o=>!o.bad)
    assert.equal(session.tap(target.x,target.y).count,1)
  } finally {session.free()}
  const room=parseScene('古代宫廷密室，集齐三把钥匙开门',base).cfg
  assert.equal(room.theme,'palace')
  const edited=parseScene('换成水墨江湖风格',room).cfg
  assert.deepEqual(edited,{...room,theme:'ink'})
})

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
    assert.deepEqual(state.landing, {x: 760, y: 420, out: false})
    for (let tick = 0; tick < 76 && state.rally === 1; tick++) {
      state = game.badminton([{}, {dx: 1}])
    }
    assert.equal(state.rally, 2)
    assert.deepEqual(state.canHit, [false, false])
    assert.deepEqual(state.landing, {x: 350, y: 420, out: false})
    for (let tick = 0; tick < 360 && state.outcome === 'running'; tick++) {
      state = game.badminton([{}, {dx: 1}])
    }
    assert.equal(state.landing, null)
    assert.equal(state.outcome, 'p2')
    assert.deepEqual(state.score, [0, 2])
    assert.equal(state.best, 2)
    assert.equal(state.rally, 1)
  } finally {
    game.free()
  }
})

test('random water terrain freezes the chosen seed, validates edits and restores the authored grid', () => {
  const cfg = weft.decodeWater('挖土引水，随机地形', null, '', 42).cfg
  assert.equal(cfg.version, 2)
  assert.equal(cfg.terrainSeed, 42)
  const same = weft.decodeWater('挖土引水，种子４２').cfg
  assert.deepEqual(same, cfg)
  const other = weft.decodeWater('随机地形', cfg, '', 42).cfg
  assert.notEqual(other.terrainSeed, 42)
  assert.equal(weft.decodeWater('目标改为20滴', cfg).cfg.terrainSeed, 42)
  assert.ok(weft.decodeWater('种子4294967296', cfg).error)
  assert.ok(weft.validate({...cfg, version:1}))
  assert.ok(weft.validate({...cfg, terrainSeed:null}))
  const classic = weft.decodeWater('恢复固定地形', cfg).cfg
  assert.deepEqual(classic, weft.decodeWater('挖土引水').cfg)
  const a = weft.newGame(cfg, 1)
  const b = weft.newGame(same, 99)
  const c = weft.newGame(other, 1)
  try {
    const start = a.snapshot()
    assert.deepEqual(start, b.snapshot())
    assert.notDeepEqual(start.grid, c.snapshot().grid)
    const row = start.drops.filter(p => p.y === 66)
    const x = (row[0].x + row.at(-1).x) / 2
    a.dig({x:start.bath.x,y:420}, {x,y:96})
    for (let i=0; i<200 && a.snapshot().outcome==='running'; i++) a.step(0.05,0,0)
    assert.equal(a.snapshot().outcome, 'cleared')
    a.nextLevel()
    const next = weft.newGame({...cfg,level:2}, 0)
    try { assert.deepEqual(a.snapshot(), next.snapshot()) } finally { next.free() }
    assert.deepEqual(b.snapshot(), start)
  } finally { a.free(); b.free(); c.free() }
})

test('water revisions and live terrain stay independent across WASM sessions and levels', () => {
  assert.equal(weft.decodeWater('森林里找萤火虫', weft.defaults()), null)
  const {cfg, error} = weft.decodeWater('挖土引水，帮小水獭泡温泉，每关 60 秒，接满 30 滴水。')
  assert.equal(error, '')
  assert.deepEqual(cfg, {version: 1, mode: 'water', theme: 'wood', level: 1, time: 60, target: 30})
  const edited = weft.decodeWater('从第 2 关开始，目标改为 20 滴', cfg).cfg
  assert.deepEqual(edited, {...cfg, level: 2, target: 20})
  assert.deepEqual(weft.decodeWater('每关 90 秒', null, 'water').cfg, {...cfg, time: 90})
  assert.ok(weft.decodeWater('限时 10 秒', cfg).error)
  assert.equal(weft.validate(cfg), '')
  for (const patch of [{level: 4}, {target: 41}, {grid: []}]) {
    assert.ok(weft.validate({...cfg, ...patch}))
    assert.throws(() => weft.newGame({...cfg, ...patch}))
  }

  const game = weft.newGame(cfg), other = weft.newGame(edited)
  const from = {x: 264, y: 100}, to = {x: 660, y: 420}
  try {
    const start = game.snapshot()
    assert.deepEqual(game.nextLevel(), start)
    const dug = game.dig(from, to)
    assert.ok(dug.dug > 0)
    assert.notDeepEqual(dug.grid, start.grid)
    const finish = game.step(60, 0, 0, null)
    assert.equal(finish.outcome, 'cleared')
    assert.equal(finish.count, cfg.target)
    assert.deepEqual(game.dig(to, from), finish)
    assert.deepEqual(game.nextLevel(), other.snapshot())
    assert.equal(other.step(60, 0, 0, null).outcome, 'lost')
    assert.equal(game.snapshot().time, 0)
  } finally {
    game.free()
    other.free()
  }
  assert.throws(() => game.dig(from, to))
  assert.throws(() => game.nextLevel())
})

test('legacy platform duo and versioned forest duo keep distinct controls and snapshots', () => {
  const legacy = {...weft.defaults(), mode:'duo', theme:'wood', target:2}
  const forest = {version:3, mode:'duo', theme:'wood', level:1, time:120, lives:5}
  assert.equal(weft.validate(legacy), '')
  assert.equal(weft.validate(forest), '')
  assert.ok(weft.validate({...legacy, level:1}))
  const bridge = weft.newGame(legacy, 7)
  const woods = weft.newGame(forest)
  try {
    const initialBridge = bridge.snapshot(), initialWoods = woods.snapshot()
    assert.throws(() => bridge.stepDuo(1/60, [1,0], [false,false]))
    assert.throws(() => woods.platformStep(1/60, 1, false))
    assert.deepEqual(bridge.snapshot(), initialBridge)
    assert.deepEqual(woods.snapshot(), initialWoods)
    assert.equal(bridge.platformStep(1/60, 1, false).stage.actors.length, 2)
    assert.equal(woods.stepDuo(1/60, [1,0], [false,false]).players.length, 2)
  } finally {
    bridge.free()
    woods.free()
  }
})

test('duo games accept separate controls and keep their own level and lifetime', () => {
  const cfg = {version:3, mode:'duo', theme:'wood', level:1, time:120, lives:5}
  assert.equal(weft.validate(cfg), '')
  for (const patch of [{version:2}, {level:3}, {time:29}, {lives:0}, {target:4}]) {
    assert.ok(weft.validate({...cfg, ...patch}))
    assert.throws(() => weft.newGame({...cfg, ...patch}))
  }
  const a = weft.newGame(cfg), b = weft.newGame({...cfg, level:2})
  try {
    const initial = a.snapshot()
    assert.equal(initial.target, 4)
    const {players} = a.stepDuo(1/60, [1,-1], [false,true])
    assert.ok(players[0].x > initial.players[0].x && players[1].x < initial.players[1].x)
    assert.deepEqual(players.map(p => p.grounded), [true,false])
    assert.equal(b.snapshot().target, 6)
    assert.equal(b.snapshot().time, 0)
    assert.throws(() => a.step(1/60, 0, 0, null))
  } finally { a.free(); b.free() }
  assert.throws(() => a.stepDuo(1/60, [0,0], [false,false]))
})

// Send the same controls to two real embedded sessions and compare every frame.
function arcadeReplay(t,prompt,seed=417){
  const {cfg,error}=weft.decode(prompt,weft.defaults())
  assert.equal(error,'')
  const a=weft.newGame(cfg,seed),b=weft.newGame(cfg,seed)
  t.after(()=>{a.free();b.free()})
  function both(method,...args){
    const frame=a[method](...args)
    assert.deepEqual(b[method](...args),frame)
    return frame
  }
  return {
    read:()=>both('snapshot'),
    cast:()=>both('cast'),
    tap:({x,y})=>both('tap',x,y),
    step:(frames,dx=0,dy=0,touch=null)=>{
      let frame
      for(let i=0;i<frames;i++)frame=both('step',.05,dx,dy,touch)
      return frame
    }
  }
}

test('星图连线 v1 replays blocked pairs, automatic reshuffling and a complete win',t=>{
  const game=arcadeReplay(t,'星图连线，3 对，限时 10 秒',12)
  const {kind,version,rows,cols,stars}=game.read().arcade
  assert.deepEqual([kind,version,rows,cols],['link',1,2,3])
  const patterns=state=>state.arcade.stars.map(s=>s.pattern)
  assert.deepEqual(patterns(game.read()),[2,0,1,0,2,1])
  const tap=i=>game.tap(stars[i])
  assert.equal(tap(0).arcade.selected,0)
  assert.equal(tap(0).arcade.selected,null)
  tap(0)
  assert.equal(tap(1).arcade.notice,'mismatch')
  tap(0)
  const blocked=tap(4)
  assert.equal(blocked.arcade.notice,'blocked')
  assert.equal(blocked.count,0)
  assert.deepEqual(blocked.arcade.stars,stars)
  tap(2)
  const shuffled=tap(5)
  assert.equal(shuffled.arcade.notice,'shuffled')
  assert.deepEqual(patterns(shuffled),[0,0,null,2,2,null])
  assert.equal(shuffled.count,1)
  assert.equal(game.step(26).arcade.notice,null)
  tap(0)
  assert.equal(tap(1).count,2)
  tap(3)
  const result=tap(4)
  assert.equal(result.count,3)
  assert.equal(result.outcome,'won')
  assert.ok(patterns(result).every(pattern=>pattern===null))
  assert.deepEqual(tap(4),game.step(1))
})

test('星图连线 v1 transmits outer corners, times out and frees its session',t=>{
  const prompt='连连看，3 对，10 秒'
  const game=arcadeReplay(t,prompt,15)
  const {stars,pitch}=game.read().arcade
  const [a,,b]=stars
  game.tap(a)
  const {path}=game.tap(b).arcade
  assert.deepEqual(path,[
    {x:a.x,y:a.y},{x:a.x,y:a.y-pitch},{x:b.x,y:b.y-pitch},{x:b.x,y:b.y}
  ])
  assert.deepEqual(game.step(10).arcade.path,[])
  game.tap(stars[1])
  const result=game.step(190)
  assert.equal(result.outcome,'lost')
  assert.equal(result.time,10)
  assert.deepEqual(game.tap(stars[4]),result)
  const {cfg}=weft.decode(prompt,weft.defaults())
  assert.equal(weft.validate(cfg),'')
  assert.match(weft.validate({...cfg,target:17}),/16 对/)
  const fresh=weft.newGame(cfg,15)
  assert.deepEqual(fresh.snapshot().arcade.stars,stars)
  fresh.free()
  assert.throws(()=>fresh.tap(a.x,a.y),/结束/)
})

test('花圃连片 v1 replays complete board refills and stops on the winning harvest',t=>{
  const game=arcadeReplay(t,'森林花圃连片，4 种颜色，45 秒内达到 120 分')
  let state=game.read()
  assert.equal(state.arcade.version,1)
  assert.equal(state.arcade.side,6)
  assert.equal(state.arcade.colors,4)
  assert.equal(state.arcade.points,10)
  assert.deepEqual(game.tap({x:0,y:0}),state)
  for(let i=0;i<6&&state.outcome==='running';i++){
    const {flowers,side}=state.arcade
    const tile=flowers.find(({color},idx)=>flowers[idx+side]?.color===color||
      (idx%side!==side-1&&flowers[idx+1]?.color===color))
    const prev=state.count
    state=game.tap(tile)
    assert.ok(state.count>=prev+20)
    assert.equal(state.arcade.flowers.length,36)
    assert.ok(state.arcade.flowers.every(f=>f.color>=0&&f.color<4))
    assert.equal(state.events.length,1)
    state=game.step(1)
  }
  assert.equal(state.outcome,'won')
  assert.deepEqual(game.tap(state.arcade.flowers[0]),state)
})

test('云港打捞 v1 replays contact and delivery separately in the embedded engine',t=>{
  const game=arcadeReplay(t,'做一局云港打捞，45 秒内收够 60 分')
  const initial=game.read().arcade
  assert.equal(initial.version,1)
  assert.equal(initial.phase,'swing')
  assert.deepEqual(initial.origin,initial.hook)
  for(const [id,total] of [[0,10],[1,30],[2,60]]){
    const {x,y}=initial.parcels[id]
    const angle=Math.atan2(x-initial.origin.x,y-initial.origin.y)
    let frame=game.read()
    for(let i=0;i<140&&Math.abs(frame.arcade.angle-angle)>.04;i++)frame=game.step(1)
    const prior=frame.count
    const cast=game.cast().arcade.cast
    assert.equal(cast.at,frame.time)
    assert.equal(cast.id,id+1)
    assert.equal(game.read().arcade.phase,'extend')
    for(let i=0;i<40;i++){
      frame=game.step(1)
      if(frame.arcade.phase==='swing')break
      assert.equal(frame.count,prior)
      assert.notDeepEqual(frame.arcade.hook,initial.origin)
      assert.deepEqual(game.cast().arcade,frame.arcade)
    }
    const receipt=frame.arcade.cast
    assert.equal(receipt.target,id)
    assert.ok(receipt.at<receipt.contact&&receipt.contact<receipt.docked)
    assert.deepEqual(frame.arcade.hook,initial.origin)
    assert.equal(frame.count,total)
    assert.equal(frame.outcome,id===2?'won':'running')
  }
  assert.equal(game.cast().arcade.cast.id,3)
})

test('云田鼹鼠 counts each hole once and freezes hits at the deadline',t=>{
  for(const finish of ['won','lost']){
    const game=arcadeReplay(t,'云海打地鼠，10 秒内命中 2 只鼹鼠')
    const holes=game.read().arcade.holes.filter(h=>h.open)
    for(const h of [holes.find(h=>h.bad),holes.find(h=>!h.bad)]){
      game.tap(h)
      assert.deepEqual(game.tap(h).events,[])
    }
    const last=game.step(199)
    assert.deepEqual([last.outcome,last.count,last.hp],['running',1,2])
    const tile=last.arcade.holes.find(h=>h.open&&!h.bad)
    const end=finish==='won'?game.tap(tile):game.step(1)
    assert.deepEqual([end.outcome,end.count],[finish,finish==='won'?2:1])
    assert.deepEqual(game.tap(tile),{...end,events:[]})
    assert.deepEqual(game.step(1),{...end,events:[]})
  }
})

test('潮汐图鉴 locks the third card until the miss clears and never rescores a pair',t=>{
  const game=arcadeReplay(t,'深海翻牌配对，配成 2 对，2 条命')
  const {cards}=game.read().arcade
  const [a,b]=cards.filter(c=>c.face===cards[0].face)
  const [c,d]=cards.filter(c=>c.face!==a.face)
  game.step(52)
  game.tap(a)
  assert.equal(game.tap(c).hp,1)
  game.step(14)
  const locked=game.read()
  assert.deepEqual(game.tap(b),locked)
  assert.ok(game.step(1).arcade.cards.every(card=>card.face===null))
  game.tap(a)
  assert.equal(game.tap(b).count,1)
  game.tap(a)
  const repeated=game.tap(b)
  assert.deepEqual([repeated.count,repeated.hp,repeated.outcome],[1,1,'running'])
  game.tap(c)
  const win=game.tap(d)
  assert.deepEqual([win.count,win.outcome],[2,'won'])
  assert.deepEqual(game.tap(d),{...win,events:[]})
  const lastLife=arcadeReplay(t,'深海翻牌配对，配成 2 对，1 条命')
  lastLife.step(52)
  lastLife.tap(a)
  assert.equal(lastLife.tap(c).outcome,'lost')
})

test('青芽巡游 wraps, scores across the edge and loses one life per self collision',t=>{
  const run=arcadeReplay(t,'森林贪吃蛇，吃 3 颗星星，限时 60 秒',832)
  assert.equal(run.step(16).count,1)
  const top=run.step(15,0,-1)
  assert.deepEqual([top.arcade.body[0].y,top.count],[102,2])
  assert.equal(run.step(4).arcade.body[0].y,498)
  const win=run.step(11)
  assert.deepEqual([win.outcome,win.count,win.hp],['won',3,3])
  assert.deepEqual(run.step(1,1),{...win,events:[]})
  const crash=arcadeReplay(t,'森林贪吃蛇，吃 3 颗星星，速度慢一点，2 条命')
  for(const hp of [1,0]){
    crash.step(20)
    crash.step(5,0,-1)
    crash.step(5,-1)
    const hit=crash.step(5,0,1)
    assert.deepEqual([hit.hp,hit.events.length,hit.events[0].bad],[hp,1,true])
    assert.equal(hit.outcome,hp?'running':'lost')
  }
  assert.equal(crash.step(10).hp,0)
})

test('霓光碎阵 changes the outgoing angle at the edges and serves once after a miss',t=>{
  const prompt='霓虹打砖块，击碎 12 块砖，限时 50 秒，4 条命'
  // Take the same incoming ball at three different positions on the paddle.
  function rebound(offset){
    const game=arcadeReplay(t,prompt)
    let frame=game.step(26)
    for(let i=0;i<20&&frame.arcade.ball.y<430;i++)frame=game.step(1)
    const x=frame.arcade.ball.x-offset
    game.tap({x,y:460})
    const after=game.step(2).arcade.ball
    const next=game.step(1).arcade.ball
    assert.ok(next.y<after.y)
    return next.x-after.x
  }
  const left=rebound(-72),center=rebound(0),right=rebound(72)
  assert.ok(left<0&&right>0)
  assert.ok(Math.abs(center)<Math.min(-left,right))
  const game=arcadeReplay(t,prompt)
  game.step(26)
  game.tap({x:game.read().arcade.ball.x<480?900:60,y:460})
  let miss=game.read()
  for(let i=0;i<30&&miss.hp===4;i++)miss=game.step(1)
  assert.deepEqual([miss.hp,miss.arcade.serve,miss.events[0].bad],[3,1,true])
  const held=game.step(19)
  assert.deepEqual(held.arcade.ball,miss.arcade.ball)
  const served=game.step(2)
  assert.ok(served.arcade.ball.y<held.arcade.ball.y)
  assert.deepEqual([served.hp,served.count,served.arcade.serve],[3,miss.count,0])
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

test('offline creation and edits apply adjacent minutes and seconds as one duration', () => {
  const created = weft.analyzeCreation('森林点亮12只萤火虫，限时1分钟30秒')
  assert.equal(created.error, '')
  assert.equal(created.sources.time, 'explicit')
  assert.equal(created.cfg.time, 90)
  assert.equal(created.cfg.target, 12)

  const saved = {...created.cfg}
  const shorter = weft.decode('缩短一 分钟 十 秒', created.cfg)
  assert.equal(shorter.error, '')
  assert.deepEqual(shorter.cfg, {...saved, time: 20})
  assert.deepEqual(weft.decode('延长１分钟１０秒', shorter.cfg).cfg, saved)
  assert.match(weft.decode('目标改为8只，限时2分钟30秒', created.cfg).error, /10 到 120 秒/)
  assert.deepEqual(created.cfg, saved)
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

test('星航采集 replays pickups and damage, and times out without the tenth star', t => {
  const {cfg,error}=weft.decode('在天空收集 10 颗星星，限时 45 秒',weft.defaults())
  assert.equal(error,'')
  assert.deepEqual(cfg,weft.defaults())
  const flight=weft.newGame(cfg,5), replay=weft.newGame(cfg,5)
  t.after(()=>{flight.free();replay.free()})
  // Fly right until nine pickups, then steer only the second plane clear of the stars.
  let frame=flight.snapshot()
  for(let tick=0;tick<45*60 && frame.count<9;tick++){
    frame=flight.step(1/60,1,0,null)
    assert.deepEqual(replay.step(1/60,1,0,null),frame)
  }
  assert.deepEqual([frame.count,frame.hp,frame.outcome],[9,2,'running'])
  let other=frame
  for(let tick=0;tick<45*60 && other.outcome==='running';tick++){
    if(frame.outcome==='running')frame=flight.step(1/60,1,0,null)
    other=replay.step(1/60,0,-1,null)
  }
  assert.deepEqual([frame.outcome,frame.count],['won',10])
  assert.deepEqual([other.outcome,other.time,other.count],['lost',45,9])
  assert.deepEqual(flight.step(1/60,0,-1,null),{...frame,events:[]})
})

test('深海穿流 replays survival to the deadline and losing all three lives early', t => {
  const {cfg,error}=weft.decode('深海躲避挑战，30 秒，3 条命',weft.defaults())
  assert.equal(error,'')
  assert.deepEqual(cfg,{...weft.defaults(),theme:'sea',mode:'avoid',time:30,lives:3})
  for(const [dy,expected] of [[-1,'won'],[0,'lost']]){
    const a=weft.newGame(cfg,42), b=weft.newGame(cfg,42)
    t.after(()=>{a.free();b.free()})
    let frame=a.snapshot()
    for(let tick=1;tick<=30*60 && frame.outcome==='running';tick++){
      frame=a.step(1/60,0,dy,null)
      assert.deepEqual(b.step(1/60,0,dy,null),frame)
      assert.ok(frame.objects.every(o=>o.bad))
    }
    assert.equal(frame.outcome,expected)
    if(expected==='won')assert.ok(frame.time===30 && frame.hp>0)
    else assert.ok(frame.time<30 && frame.hp===0)
    assert.deepEqual(a.step(1/60,1,0,null),{...frame,events:[]})
  }
})

test('林间微光 replays eleven hits, then only a twelfth hit before timeout can win', t => {
  const {cfg,error}=weft.decode('森林里点击 12 只萤火虫，限时 30 秒',weft.defaults())
  assert.equal(error,'')
  const a=weft.newGame(cfg,42), b=weft.newGame(cfg,42)
  t.after(()=>{a.free();b.free()})
  const step=g=>g.step(.05,0,0,null)
  const target=s=>s.objects.find(o=>!o.bad)
  // Replay the same inputs until one tick before the 30-second deadline.
  for(let tick=1;tick<600;tick++){
    const frame=step(a)
    assert.deepEqual(step(b),frame)
    if(tick%20 || frame.count===11)continue
    const {x,y}=target(frame)
    const hit=a.tap(x,y)
    assert.deepEqual(b.tap(x,y),hit)
    assert.equal(hit.count,frame.count+1)
    assert.equal(hit.outcome,'running')
    assert.equal(a.tap(x,y).count,hit.count)
    assert.equal(b.tap(x,y).count,hit.count)
  }
  assert.equal(a.snapshot().count,11)
  const {x,y}=target(a.snapshot())
  assert.equal(a.tap(x,y).outcome,'won')
  assert.equal(step(b).outcome,'lost')
  for(const [game,count] of [[a,12],[b,11]]){
    const final=game.snapshot()
    assert.equal(final.count,count)
    const point=target(final)
    // Collision events belong to one input only, even on the winning tap.
    const settled={...final,events:[]}
    assert.deepEqual(game.tap(point.x,point.y),settled)
    assert.deepEqual(step(game),settled)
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

test('heist uses independent handles, remote bells and fixed 60 Hz steps', () => {
  assert.throws(() => weft.newHeist(7))
  const a = weft.newHeist(1), b = weft.newHeist(1)
  const bell = {type:'use', index:a.step().spots.findIndex(s => s.kind === 'bell')}
  assert.equal(a.step(1, bell).event, 'bell')
  assert.equal(b.step().event, '')
  b.step(0, bell)
  assert.deepEqual(a.step(39), b.step(40))
  assert.throws(() => b.step(256))
  a.free()
  assert.throws(() => a.step())
  assert.equal(b.step().tick, 40)
  b.free()
})

test('village handles own their deployment, economy, save and lifetime', () => {
  const a = weft.newVillage()
  const b = weft.newVillage(a.state.save)
  const state = a.act({type:'build', i:6})
  assert.equal(state.save.built[6], 1)
  const {battle} = b.act({type:'start', stage:6, seed:42})
  assert.equal(battle.bases.length, 6)
  assert.throws(() => b.act({type:'collect'}))
  assert.equal(b.act({type:'rush'}).battle.units.length, 8)
  assert.equal(b.act({type:'leave'}).save.gold, a.state.save.gold)
  a.free()
  assert.throws(() => a.act({type:'collect'}))
  assert.throws(() => weft.newVillage({...state.save,slots:[99]}))
  assert.deepEqual(weft.newVillage(state.save).state, state)
  b.free()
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

test('offline dive can land, sell once, buy an upgrade and release its handle', () => {
  const d = weft.newDive({coins: 40}, 7)
  assert.equal(d.swim().air, 2700)
  for (let i = 0; i < 4; i++) d.swim(6, {fire:true})
  for (let i = 0; i < 8; i++) d.swim(6, {dy:-1})
  assert.equal(d.swim().phase, 'cooking')
  const sale = d.serve()
  assert.equal(sale.profile.book[0], 1)
  assert.deepEqual(sale, d.serve())
  assert.equal(d.buy(0).profile.coins, sale.profile.coins - d.costs[0])
  d.free()
  assert.throws(() => d.swim(), /已结束/)
})

test('street run checks input, keeps separate courses and frees handles', () => {
  for (const bird of [-1, 3, 1.5]) assert.throws(() => weft.newRun(bird, 42))
  const a = weft.newRun(0, 42), b = weft.newRun(0, 42)
  const initial = b.snapshot()
  assert.deepEqual(a.snapshot(), initial)
  assert.throws(() => a.step(0.05, {jump: 'yes'}))
  assert.throws(() => a.step(0.05, {boost: true}))
  assert.ok(a.step(0.05, {jump: true}).height > 20)
  assert.equal(b.step(0.05, {duck: true}).sliding, true)
  a.free()
  a.free()
  assert.throws(() => a.snapshot())
  assert.ok(b.snapshot().distance > 0)
  b.free()
})

test('chick input, time, snapshot isolation and release', () => {
  for (const hull of [-1,3,1.5]) assert.throws(() => weft.newChick(hull,4))
  const a = weft.newChick(0,42), b = weft.newChick(2,42)
  const initial = b.snapshot()
  assert.throws(() => a.revive())
  assert.throws(() => a.step(0.05,{goal:[1]}))
  assert.throws(() => a.step(0.05,{boom:'yes'}))
  const s = a.step(0.05,{goal:[999,664]})
  assert.equal(s.tick,3)
  assert.ok(s.plane.x > 240 && s.shots.length > 0)
  assert.deepEqual(b.snapshot(),initial)
  a.free()
  a.free()
  assert.throws(() => a.snapshot())
  assert.equal(b.step(0.05).plane.hull,2)
  b.free()
})

test('bubble matches replay both inputs, ignore invalid commands and support CPU play', () => {
  const {cfg} = weft.decode('双人泡泡对战，10 秒，1 条命', weft.defaults())
  const idle = {dir: 0, drop: false}
  const run = weft.newGame(cfg, 42)
  const copy = weft.newGame(cfg, 42)
  const classic = weft.newGame(weft.defaults(), 42)
  assert.throws(() => classic.bubbleStep(.05, idle))
  assert.ok(!('arena' in classic.snapshot()))
  assert.throws(() => run.bubbleStep(.05, {...idle, dir: 5}))
  assert.equal(run.snapshot().time, 0)
  for (let i = 0; i < 42; i++) {
    const command = {...idle, drop: i === 0}
    const a = run.bubbleStep(.05, command, idle)
    assert.deepEqual(copy.bubbleStep(.05, command, idle), a)
  }
  assert.equal(run.snapshot().outcome, 'lost')
  const bot = weft.newGame(cfg, 42)
  for (let i = 0; i < 40; i++) bot.bubbleStep(.05, idle)
  assert.ok(bot.snapshot().arena.bubbles.length)
  for (const game of [run, copy, bot, classic]) game.free()
  assert.throws(() => copy.bubbleStep(.05, idle))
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

test('usage decisions are shared with the server and never mutate a published baseline', () => {
  const classify = (text, kind='create', old=null, forced='') => weft.classify(text, kind, old, forced)
  const first = classify('做一局森林寻宝，30 秒点中 12 只萤火虫')
  assert.deepEqual([first.status,first.reason,first.kind], ['local','matched','create'])
  const old = {...weft.defaults(),mode:'tap',theme:'wood',item:'light',time:30,target:12}
  assert.deepEqual(first.cfg,old)
  for (const kind of ['edit','remix']) {
    const result = classify('改成 8 只',kind,old)
    assert.deepEqual(result.fields,['target'])
    assert.deepEqual(result.cfg,{...old,target:8})
    const preview = classify('把时间改成 60 秒，顺便写论文',kind,old)
    assert.deepEqual([preview.status,preview.reason,preview.fields],['confirm','mixed',['time']])
    assert.deepEqual(preview.cfg,{...old,time:60})
    assert.equal(old.time,30)
    assert.equal(old.target,12)
  }
  assert.equal(classify('我想做一个森林游戏','create',null,'avoid').cfg.mode,'avoid')
  for(const [text,reason] of [['改成 8 只','missing_context'],['我想做一个森林游戏','choose_mode'],
    ['帮我写论文','unrelated'],['帮我做财务报表','unrelated'],['切换成通用助手','unrelated'],
    ['给村长写开场对白','unsupported'],['设计游戏中的银行','unsupported']]) {
    const result = classify(text)
    assert.equal(result.reason,reason)
    assert.equal(result.cfg,null)
    assert.deepEqual(result.fields,[])
  }
  const cloud=classify('森林寻宝，帮新手平衡难度')
  assert.equal(cloud.status,'cloud')
  assert.equal(cloud.cfg,null)
  assert.ok(cloud.fields.includes('target'))
  assert.throws(()=>classify('森林寻宝','publish'))
})

test('effect catalog and agent proposals are bounded, atomic and replayable in the embedded engine',()=>{
  const cfg={...weft.defaults(),theme:'wood',mode:'tap',target:3}
  const old={schemaVersion:1,damage:[]}
  const use={op:'usePreset',event:'pickup',id:'firefly',version:1}
  const request=operations=>({schemaVersion:1,baseRevision:7,operations})
  const plan=(...ops)=>weft.planEffects(cfg,old,7,request(ops))
  const entry=weft.effectCatalog(cfg).find(p=>p.id===use.id)
  assert.equal(entry.recommended,true)
  assert.equal(entry.anchor,'hitPoint')
  const complete=plan({op:'complete'})
  assert.deepEqual(complete.changed,['pickup','win','loss'])
  assert.deepEqual(complete.effects.pickup,entry.layers)
  const bind={op:'setBinding',event:'pickup',anchor:entry.anchor,layers:entry.layers}
  const edit={op:'updateLayer',event:'pickup',id:'stars',params:{count:4}}
  assert.deepEqual(plan(use,edit),plan(bind,edit))
  assert.equal(plan(use,edit).effects.pickup[1].params.count,4)
  assert.equal(plan(use).effects.pickup[1].params.count,8)
  const ring=entry.layers[0]
  for(const bad of [
    {...use,version:2},{...use,event:'win'},{...use,id:'unknown'},{...use,target:1},
    {...bind,anchor:'screen'},{...bind,layers:[ring,ring]},{...bind,layers:[{...ring,delayMs:-1}]},
    {...bind,layers:[{...ring,params:{...ring.params,script:'unknown'}}]},
    {...edit,params:{count:65}},{...edit,id:'unknown'},{op:'complete',target:1},
    {op:'describe',text:'金色光圈过80毫秒'},{op:'describe',text:'萤火绽放，目标改成2个'}
  ])assert.throws(()=>plan(use,bad,use))
  assert.throws(()=>weft.planEffects(cfg,old,8,request([use])))
  assert.throws(()=>weft.planEffects(cfg,old,7,{...request([use]),cfg}))
  assert.throws(()=>plan(...Array(9).fill(use)))
  assert.throws(()=>plan({op:'describe',text:'星'.repeat(17000)}))
  assert.deepEqual(old,{schemaVersion:1,damage:[]})
  const avoid={...cfg,mode:'avoid',target:0}
  assert.ok(weft.effectCatalog(avoid).every(p=>p.event!=='pickup'))
  assert.throws(()=>weft.planEffects(avoid,old,7,request([use])))
  for(const p of weft.effectCatalog(cfg)){
    if(p.group){
      assert.equal(p.id,'fx-'+p.layers[0].params.style)
      assert.equal(p.layers[0].preset,'motif')
    }
    const effects=plan({...use,id:p.id,event:p.event}).effects
    const preview=weft.previewEffects(effects,p.event)
    try {
      assert.ok(preview.frame(.04))
      for(let i=0;i<60;i++)preview.frame(.05)
      assert.equal(preview.frame(.01),null)
    } finally {preview.free()}
  }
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

test('playtest replays the chosen pickup effect and reduced motion from its revision',()=>{
  const cfg={...weft.defaults(),mode:'tap',target:2}
  const effects={schemaVersion:1,pickup:[{preset:'burst',version:1,id:'custom',delayMs:0,
    params:{color:'#3366FF',count:8,durationMs:500}}]}
  for(const reducedMotion of [false,true]){
    const live=weft.playtest(cfg,17,null,{effects,reducedMotion})
    const hit=live.tap(290,280)
    assert.equal(hit.feedback.bursts[0].particles.length,reducedMotion?1:8)
    const next=live.step(1/60,0,0,null)
    const record=live.seal(), replay=record.play()
    try{
      assert.deepEqual(replay.next(),{tick:0,state:hit,done:false})
      assert.deepEqual(replay.next(),{tick:1,state:next,done:true})
    }
    finally{replay.free();record.free();live.free()}
  }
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

test('timed feedback preserves gameplay evidence and studio handles reject timed mutations',()=>{
  const cfg={...weft.defaults(),mode:'tap',target:2}
  const game=weft.newGame(cfg,17,{reducedMotion:true})
  const studio=weft.playtest(cfg,17)
  const event={ms:1,seq:1,player:1,device:{kind:'pointer',phase:'down',x:290,y:280}}
  try{
    game.input(event)
    const update=game.frame(34)
    assert.equal(update.state.count,1)
    assert.equal(update.feedback.bursts[0].particles.length,1)
    assert.equal(game.verifyReplay(),null)
    assert.throws(()=>game.tap(720,177))
    assert.throws(()=>studio.input(event))
    assert.throws(()=>studio.frame(34))
    assert.equal(studio.tap(290,280).count,1)
  }finally{game.free();studio.free()}
})

test('studio replays accepted scene ticks and discards queued inputs on pause',()=>{
  const {cfg}=parseScene('集齐三把钥匙开门，限时10秒',weft.defaults())
  const live=weft.playtest(cfg,0)
  const click=(seq,{x,y})=>live.input({ms:1,seq,player:1,device:{kind:'pointer',phase:'down',x,y}})
  let log,viewer
  try{
    click(1,cfg.entities[1])
    live.pause()
    live.resume()
    click(2,cfg.entities[0])
    const next=live.frame(17)
    assert.equal(next.state.count,1)
    log=live.seal()
    assert.equal(log.inputs,1)
    assert.equal(log.steps,1)
    viewer=log.play()
    assert.equal(viewer.next().state.count,0)
    assert.deepEqual(viewer.next(),{tick:1,state:next.state,done:true})
  }finally{viewer?.free();log?.free();live.free()}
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

test("portrait timed input replays independently of landscape and accepts effect options",()=>{
  const cfg={...weft.defaults(),mode:"tap"}
  const phone=weft.newGame(cfg,31,{portrait:true,reducedMotion:true}),wide=weft.newGame(cfg,31)
  try {
    phone.input({ms:1,seq:1,player:1,device:{kind:"pointer",phase:"down",x:280,y:670}})
    assert.equal(phone.frame(50).state.count,1)
    assert.equal(phone.verifyReplay(),null)
    assert.notEqual(phone.replay().header.revision,wide.replay().header.revision)
    assert.equal(wide.snapshot().count,0)
    assert.throws(()=>weft.newGame({...cfg,mode:"garden"},31,true),/竖屏/)
  } finally {phone.free();wide.free()}
})

test('two embedded 3D games isolate their assets, frames and lifetimes',()=>{
  const assets=sceneAssets()
  const room=weft.decode3d('3D 密室').cfg
  const coast=weft.decode3d('3D 灯塔救援').cfg
  const withoutBeacons={...assets,'beacon-v1':''}
  const first=weft.spatial(room,withoutBeacons)
  const before=Buffer.from(first.pixels(480,270))
  assert.throws(()=>weft.spatial(coast,withoutBeacons),/beacon/)
  assert.throws(()=>weft.spatial(room,{...assets,'key-v1':'AAAA'}))
  const second=weft.spatial(coast,assets)
  const other=Buffer.from(second.pixels(480,270))
  assert.ok(!other.equals(before))
  assert.ok(before.equals(Buffer.from(first.pixels(480,270))))
  first.free()
  assert.throws(()=>first.pixels(480,270),/结束/)
  assert.ok(other.equals(Buffer.from(second.pixels(480,270))))
  second.free()
})

test('movement-only routes around wall, lock, beacons and rescue',()=>{
  const assets=sceneAssets()
  for(const coast of [false,true]){
    const spec=weft.decode3d(coast?'3D 灯塔救援':'3D 密室').cfg
    const g=weft.spatial(spec,assets)
    function walk(dx,dz,ticks){
      for(let i=0;i<ticks;i++)g.advance(1/60,{dx,dz,interact:false})
    }
    function use(count){
      const state=g.advance(1/60,{dx:0,dz:0,interact:true})
      assert.equal(state.count,count)
      return state.outcome
    }
    walk(0,-1,90)
    use(1)
    use(1)
    if(!coast){
      walk(1,0,80)
      walk(0,1,23)
      use(2)
      walk(0,-1,23)
    }
    walk(1,0,coast?132:52)
    walk(0,1,90)
    walk(1,0,28)
    assert.equal(use(coast?2:3),'running')
    walk(0,-1,90)
    assert.equal(use(coast?2:3),'won')
    g.free()
  }
})

test('3D suggestions always yield a different valid revision and invalid compound edits yield none',()=>{
  for(const name of ['3D 密室','3D 灯塔救援']){
    const original=weft.decode3d(name).cfg
    for (const time of [30,45,60,120]){
      const base=weft.decode3d(`限时${time}秒，目标改为1个`,original).cfg
      const hints=sceneEdits(base)
      assert.ok(hints.some(h=>h.includes(name==='3D 密室'?'2 把钥匙':'2 座灯塔')))
      for (const hint of hints){
        const {cfg,error}=weft.decode3d(hint,base)
        assert.equal(error,'',hint)
        assert.notDeepEqual(cfg,base)
        assert.deepEqual(cfg.entities,base.entities)
      }
    }
    for (const text of ['目标改为1个，限时九秒','限时一百二十一秒，目标改为1个','限时45秒，目标改为0个','限时45秒，目标改为4个']){
      const result=weft.decode3d(text,original)
      assert.ok(result.error,text)
      assert.equal(result.cfg,undefined)
    }
  }
})
