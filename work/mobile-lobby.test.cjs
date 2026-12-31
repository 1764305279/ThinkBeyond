'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const {resolve} = require('node:path')
const {pathToFileURL} = require('node:url')
const launchBrowser = require('./browser.cjs')

const url=pathToFileURL(resolve('outputs/ThinkBeyond.html')).href
const key='weftarc.ui.2'
const cfg={theme:'wood',mode:'tap',time:30,target:12,lives:3,speed:1,item:'light'}
function release(id,changes={}){
  return {id,pid:'project-'+id,title:'林间寻光 '+id,author:'测试玩家',avatar:0,
    intro:'点亮萤火虫',cfg,allow:true,line:[],plays:0,forks:0,v:1,rev:1,...changes}
}

let browser
test.before(async()=>{browser=await launchBrowser()})
test.after(()=>browser?.close())

async function lobby(t,releases=[],projects=[]){
  const p=await browser.newPage({viewport:{width:375,height:667},hasTouch:true,isMobile:true,
    reducedMotion:'reduce',locale:'zh-CN',offline:true})
  t.after(()=>p.context().close())
  p.setDefaultTimeout(30000)
  const faults=[]
  p.on('pageerror',error=>faults.push(error.message))
  t.after(()=>assert.deepEqual(faults,[]))
  // Old stores have no library fields. Never repopulate them on reload.
  await p.addInitScript(({key,db})=>{
    if(localStorage.getItem(key)===null)localStorage.setItem(key,JSON.stringify(db))
  },{key,db:{projects,releases,stats:{}}})
  // Session lifetime checks should not depend on the host's animation frame rate.
  await p.clock.install({time:new Date(0)})
  await p.clock.pauseAt(new Date(60000))
  await p.goto(url)
  return p
}

const card=(p,id)=>p.locator('.card[data-id="'+id+'"]')
async function library(p,id){
  await p.tap('nav [data-a=mine]')
  await p.tap('[data-a=library][data-id='+id+']')
  return p.locator('.card[data-a=play]').evaluateAll(nodes=>nodes.map(n=>n.dataset.id))
}
async function detail(p,id,play=false){
  await card(p,id).tap()
  await p.clock.runFor(16)
  if(play){
    await p.tap('#playWindow [data-a=run]')
    await p.waitForSelector('#playWindow [data-state=run]')
  }
  await p.tap('#playWindow [data-a=exitGame]')
  await p.locator('#playWindow').waitFor({state:'hidden'})
}

test('back from a game restores the filtered phone list and its position',async t=>{
  const p=await lobby(t,Array.from({length:16},(_,i)=>release('r'+i)))
  await p.tap('nav [data-a=discover]')
  await p.tap('[data-a=filter][data-id=tap]')
  await p.fill('#search','林间寻光')
  const item=card(p,'r8')
  await item.evaluate(el=>el.scrollIntoView({block:'center'}))
  const before=await p.evaluate(()=>scrollY)
  assert.ok(before>100)
  await detail(p,'r8',true)
  await p.tap('[data-a=back]')
  assert.equal(await p.inputValue('#search'),'林间寻光')
  assert.equal(await p.getAttribute('[data-a=filter].on','data-id'),'tap')
  assert.equal(await p.locator('#results .card').count(),16)
  await item.waitFor()
  await p.clock.runFor(32)
  const after=await p.evaluate(()=>scrollY)
  assert.ok(Math.abs(after-before)<=1,`scroll changed from ${before} to ${after}`)
})

test('favorites keep the selected release when a newer version is published',async t=>{
  const first=release('first')
  const p=await lobby(t,[first])
  await p.tap('nav [data-a=discover]')
  await detail(p,first.id)
  await p.tap('[data-a=favorite]')
  assert.equal(await p.getAttribute('.meta .favorite','aria-pressed'),'true')
  assert.deepEqual(await library(p,'recent'),[],'viewing details did not start a game')
  const next=release('second',{pid:first.pid,v:2,rev:2,cfg:{...cfg,target:8}})
  await p.evaluate(({key,next})=>{
    const db=JSON.parse(localStorage.getItem(key))
    db.releases.unshift(next)
    localStorage.setItem(key,JSON.stringify(db))
  },{key,next})
  await p.reload()
  await p.tap('nav [data-a=discover]')
  assert.equal(await card(p,next.id).count(),1)
  assert.equal(await card(p,first.id).count(),0)
  await detail(p,next.id,true)
  assert.match(await p.innerText('.instructions'),/8 只/)
  assert.deepEqual(await library(p,'favorites'),[first.id])
  await detail(p,first.id,true)
  assert.match(await p.innerText('.instructions'),/12 只/)
  await p.tap('[data-a=favorite]')
  assert.equal(await p.getAttribute('.meta .favorite','aria-pressed'),'false')
  await p.reload()
  assert.deepEqual(await library(p,'favorites'),[])
  assert.deepEqual(await library(p,'recent'),[first.id,next.id])
  await detail(p,next.id,true)
  await p.reload()
  assert.deepEqual(await library(p,'recent'),[next.id,first.id])
})

test('invalid releases do not hide playable games or erase old drafts on save',async t=>{
  const draft={id:'legacy',title:'旧版草稿',avatar:0,line:[],
    versions:[{cfg,q:'旧版测试描述',note:'保留原稿'}]}
  const valid=release('valid')
  const p=await lobby(t,[null,release('missing',{cfg:null}),
    release('invalid',{cfg:{...cfg,target:0}}),valid],[draft])
  await p.tap('nav [data-a=discover]')
  assert.equal(await card(p,valid.id).count(),1)
  assert.equal(await card(p,'missing').count(),0)
  assert.equal(await card(p,'invalid').count(),0)
  await detail(p,valid.id,true)
  await p.reload()
  await p.tap('nav [data-a=mine]')
  await card(p,draft.id).tap()
  assert.equal(await p.innerText('.projectName'),draft.title)
  assert.equal(await p.innerText('.ask'),draft.versions[0].q)
  assert.deepEqual(await p.evaluate(key=>JSON.parse(localStorage.getItem(key)).projects,key),[draft])
  assert.equal(await p.evaluate(key=>JSON.parse(localStorage.getItem(key)).releases.length,key),4)
})

test('a damaged share can return to discovery without starting or remixing',async t=>{
  const p=await lobby(t)
  const {readFileSync}=require('node:fs')
  const html=readFileSync(resolve('outputs/ThinkBeyond.html'),'utf8')
  for(const data of ['{',JSON.stringify(release('bad',{cfg:{...cfg,target:0}}))]){
    await p.route('http://127.0.0.1/example.html',route=>route.fulfill({
      contentType:'text/html; charset=utf-8',
      body:html.replace('id="gift">null','id="gift">'+data)
    }),{times:1})
    await p.goto('http://127.0.0.1/example.html')
    assert.match(await p.innerText('.blank'),/无法打开/)
    assert.equal(await p.locator('[data-a=run],[data-a=remix]').count(),0)
    await p.tap('.blank [data-a=discover]')
    assert.equal(await card(p,'wood').count(),1)
  }
})

test('a winning touch cannot click the replay button that appears under it',async t=>{
  const p=await lobby(t,[release('short',{cfg:{...cfg,target:1}})])
  await p.setViewportSize({width:320,height:568})
  await p.tap('nav [data-a=discover]')
  await card(p,'short').tap()
  await p.clock.runFor(16)
  await p.tap('#playWindow [data-a=run]')
  await p.waitForSelector('#playWindow [data-state=run]')
  // The right edge of the first firefly overlaps the replay button on this phone.
  const box=await p.locator('#surface').boundingBox()
  await p.touchscreen.tap(box.x+310*box.width/960,box.y+287*box.height/540)
  await p.clock.runFor(32)
  assert.equal(await p.getAttribute('#board','data-state'),'over')
  assert.equal(await p.innerText('#score'),'1 / 1')
  await p.tap('#curtain [data-a=run]')
  assert.equal(await p.getAttribute('#board','data-state'),'run')
  assert.equal(await p.innerText('#score'),'0 / 1')
})

test('recent plays stay bounded and unavailable favorites never open a newer version',async t=>{
  const releases=Array.from({length:21},(_,i)=>release('r'+i))
  const p=await lobby(t,releases)
  await p.evaluate(key=>{
    const db=JSON.parse(localStorage.getItem(key))
    db.recent=db.releases.slice(1).map(r=>r.id)
    db.favorites=['missing','missing',null]
    // The old version is gone. A newer release for the same project is still available.
    db.releases[0].pid='project-missing';
    db.releases[0].v=2;
    localStorage.setItem(key,JSON.stringify(db))
  },key)
  await p.reload()
  assert.deepEqual(await library(p,'favorites'),[])
  assert.match(await p.innerText('.libraryNote'),/1 个版本在本机不可用/)
  await p.tap('nav [data-a=discover]')
  await detail(p,'r0',true)
  await p.reload()
  assert.deepEqual(await library(p,'recent'),releases.slice(0,20).map(r=>r.id))
  assert.deepEqual(await p.evaluate(()=>db.favorites),['missing'])
})

test('switching games keeps one live Rust session and releases it on return',async t=>{
  const p=await lobby(t)
  // Opening discovery renders posters with their own short-lived Rust previews.
  await p.tap('nav [data-a=discover]')
  await p.evaluate(()=>{
    const encode=TextEncoder.prototype.encode
    window.calls=[]
    TextEncoder.prototype.encode=function(value){
      if(typeof value==='string'&&value.startsWith('{"op":')){
        const {op}=JSON.parse(value)
        if(['newGame','free'].includes(op))window.calls.push(op)
      }
      return encode.apply(this,arguments)
    }
  })
  for(let i=0;i<10;i++){
    await detail(p,i%2?'wood':'sky',true)
    await p.tap('[data-a=back]')
  }
  assert.deepEqual(await p.evaluate(()=>window.calls),Array(10).fill(['newGame','free']).flat())
  assert.deepEqual(await library(p,'recent'),['wood','sky'])
})
