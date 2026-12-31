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
