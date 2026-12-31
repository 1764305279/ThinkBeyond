'use strict'
const {test} = require('node:test')
const assert = require('node:assert/strict')
const {readFileSync} = require('node:fs')
const {join} = require('node:path')
const base = join(__dirname, '..')
const file = (...parts)=>readFileSync(join(base,...parts))
const html=file('outputs','ThinkBeyond.html').toString()
const engine=new Function(file('work','src','bridge.js').toString().replace('/*__WASM__*/',
  html.match(/const weft = createWeft\('([A-Za-z0-9+/=]+)'\)/)[1])+'\nreturn weft')()
const packs=new Map([...html.matchAll(/data-spatial="(\w+)" data-cover="data:image\/webp;base64,[^"]+">([^<]+)</g)]
  .map(([,id,data])=>[id,Buffer.from(data,'base64')]))
assert.equal(packs.size,2)
const glb=pack=>packs.get(pack)
const cfg = input=>engine.decodeSpatial(input).cfg

test('each game loads just its own GLB and frees its frame',()=>{
  for(const input of ['3D 钥匙密室','3D 灯塔救援']){
    const spec=cfg(input)
    assert.equal(engine.validate(spec),'')
    const g=engine.newGame(spec)
    assert.throws(()=>g.pixels(480,270),new RegExp(spec.pack))
    assert.throws(()=>g.loadAsset(glb(spec.pack==='ruins1'?'coast1':'ruins1')),new RegExp(spec.pack))
    g.loadAsset(glb(spec.pack))
    const before=g.pixels(480,270,true).slice()
    assert.ok(new Set(before).size>110)
    assert.throws(()=>g.loadAsset(new Uint8Array(16)),/GLB/)
    assert.deepEqual(g.pixels(480,270,true),before)
    assert.notDeepEqual(g.pixels(480,270),before)
    assert.throws(()=>g.tap(12,13))
    assert.throws(()=>g.spatial(1/60,{id:'gate'}))
    g.free()
    assert.throws(()=>g.pixels(480,270),/结束/)
  }
})

function walk(g,right,forward,ticks) {
  while(ticks>0){
    const n=Math.min(30,ticks)
    g.spatial(n/60,{right,forward})
    ticks-=n
  }
}
function use(g,count) {
  const s=g.spatial(1/60,{use_item:true})
  assert.equal(s.count,count,JSON.stringify(s))
  return s
}

test('movement-only routes around wall, lock, beacons and rescue',()=>{
  for(const coast of [false,true]){
    const spec=cfg(coast?'3D 灯塔救援':'3D 密室')
    const g=engine.newGame(spec)
    const up=n=>walk(g,0,1,n), side=n=>walk(g,Math.sign(n),0,Math.abs(n))
    up(36)
    side(-57)
    if(coast)up(42)
    use(g,1)
    use(g,1)
    if(coast)walk(g,0,-1,42)
    side(114)
    if(coast)up(42)
    use(g,2)
    up(coast?18:60)
    side(-57)
    if(!coast)use(g,3)
    up(54)
    assert.equal(use(g,spec.target).outcome,'won')
    g.free()
  }
})
