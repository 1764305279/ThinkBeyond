'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const launch=require('./browser.cjs')
const {openAndroid,importRelease}=require('./test-clients.cjs')
const key='thinkbeyond.android.library.1'

async function player(t){
 const browser=await launch()
 const p=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:360,height:740}})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 t.after(async()=>{await browser.close();assert.deepEqual(errors,[])})
 p.setDefaultTimeout(12000)
 await openAndroid(p)
 return p
}
const tab=(p,id)=>p.tap('[data-a=library][data-id='+id+']')
const ids=p=>p.locator('.pocketGames [data-a=play]').evaluateAll(nodes=>nodes.map(n=>n.dataset.id))
const file=release=>({name:'game.tbgame',mimeType:'application/octet-stream',
 buffer:Buffer.from(JSON.stringify({format:'ThinkBeyondRelease',version:1,release}))})
async function back(p){
 assert.equal(await p.evaluate(()=>androidBack()),true)
}

test('Android saves fixed public versions, records actual starts and preserves favorites when clearing history',async t=>{
 const p=await player(t)
 assert.equal(await p.locator('[data-a=library]').count(),3)
 const first=await p.evaluate(()=>({...seeds[2],id:'forest-1',pid:'forest',title:'森林 <12>',privateNote:'omit-me',
   line:[{id:'origin',v:1,title:'原版',author:'初夏',draft:'omit-me'}]}))
 await importRelease(p,file(first))
 await back(p) // Leave fullscreen without playing.
 await p.tap('[data-a=favorite]')
 assert.equal(await p.getAttribute('[data-a=favorite]','aria-pressed'),'true')
 await back(p)
 await tab(p,'recent')
 assert.deepEqual(await ids(p),[])
 await tab(p,'favorites')
 assert.deepEqual(await ids(p),['forest-1'])
 await importRelease(p,file({...first,id:'forest-2',v:2,cfg:{...first.cfg,target:8}}))
 await p.tap('[data-a=run]')
 await p.waitForSelector('#board[data-state=run]')
 assert.equal(await p.innerText('#score'),'0 / 8')
 await back(p)
 await back(p)
 assert.deepEqual(await ids(p),['forest-1'])
 await p.reload()
 await tab(p,'favorites')
 await p.tap('[data-a=play]')
 await p.tap('[data-a=run]')
 await p.waitForSelector('#board[data-state=run]')
 assert.equal(await p.innerText('#score'),'0 / 12')
 await back(p)
 assert.match(await p.innerText('main'),/源自《原版》 v1 · 初夏/)
 await back(p)
 await tab(p,'recent')
 assert.deepEqual(await ids(p),['forest-1','forest-2'])
 assert.doesNotMatch(await p.evaluate(key=>localStorage.getItem(key),key),/omit-me/)
 await p.tap('[data-a=clearRecent]')
 await back(p)
 assert.equal((await ids(p)).length,2)
 await p.tap('[data-a=clearRecent]')
 await p.tap('[data-a=confirmClear]')
 assert.deepEqual(await ids(p),[])
 await tab(p,'favorites')
 assert.deepEqual(await ids(p),['forest-1'])
 await p.tap('[data-a=play]')
 await back(p)
 await p.tap('[data-a=favorite]')
 await back(p)
 assert.deepEqual(await ids(p),[])
 assert.equal(await p.evaluate(key=>localStorage.getItem(key).includes('forest-1'),key),false)
})

test('Android isolates malformed entries and failed writes without redirecting an existing version',async t=>{
 const p=await player(t)
 assert.equal(await p.locator('[data-a=library]').count(),3)
 await p.evaluate(key=>{
  const records=[{...seeds[2],title:'旧版',id:'fixed'},null,{...seeds[1],id:'broken',cfg:null}]
  localStorage.setItem(key,JSON.stringify({records,favorites:['fixed','broken','fixed'],recent:[]}))
 },key)
 await p.reload()
 await tab(p,'favorites')
 assert.deepEqual(await ids(p),['fixed'])
 assert.match(await p.innerText('main'),/损坏/)
 const changed=await p.evaluate(()=>({...seeds[2],title:'另一个版本',id:'fixed'}))
 await importRelease(p,file(changed))
 await back(p)
 await p.tap('[data-a=favorite]')
 assert.match(await p.innerText('#notice'),/同号/)
 await back(p)
 assert.match(await p.innerText('.pocketGames'),/旧版/)
 await p.evaluate(()=>{Storage.prototype.setItem=()=>{throw new Error('storage full')}})
 await p.tap('[data-a=play]')
 await back(p)
 await p.tap('[data-a=favorite]')
 assert.equal(await p.getAttribute('[data-a=favorite]','aria-pressed'),'true')
 assert.match(await p.innerText('#notice'),/存储/)
 await p.evaluate(()=>delete Storage.prototype.setItem)
 await p.reload()
 await p.evaluate(key=>localStorage.setItem(key,'{broken'),key)
 await p.reload()
 assert.equal((await ids(p)).length,4)
 await p.tap('[data-id=wood]')
 await p.tap('[data-a=run]')
 await p.waitForSelector('#board[data-state=run]')
 assert.equal(await p.evaluate(key=>localStorage.getItem(key),key),'{broken')
})

test('Android keeps the intact list playable without overwriting a broken index',async t=>{
 const p=await player(t)
 for(const [valid,broken] of [['favorites','recent'],['recent','favorites']]){
  const raw=await p.evaluate(({key,valid,broken})=>{
   const r={...seeds[2],id:'saved'}
   const text=JSON.stringify({records:[r],[valid]:[r.id],[broken]:null})
   localStorage.setItem(key,text)
   return text
  },{key,valid,broken})
  await p.reload()
  await tab(p,valid)
  assert.deepEqual(await ids(p),['saved'])
  assert.match(await p.innerText('main'),/只读/)
  await p.tap('[data-a=play]')
  await p.tap('[data-a=run]')
  await p.waitForSelector('#board[data-state=run]')
  await back(p)
  await p.tap('[data-a=favorite]')
  await back(p)
  await tab(p,broken)
  assert.deepEqual(await ids(p),[])
  assert.equal(await p.evaluate(key=>localStorage.getItem(key),key),raw)
 }
})

test('Android ignores unreferenced snapshots when saving a new favorite with the same ID',async t=>{
 const p=await player(t)
 await p.evaluate(key=>{
  const wood=seeds.find(r=>r.id==='wood')
  const orphan={...wood,title:'旧记录'}
  localStorage.setItem(key,JSON.stringify({records:[orphan],favorites:[],recent:[]}))
 },key)
 await p.reload()
 await p.tap('[data-id=wood]')
 await back(p)
 await p.tap('[data-a=favorite]')
 assert.equal(await p.getAttribute('[data-a=favorite]','aria-pressed'),'true')
 await p.reload()
 await tab(p,'favorites')
 assert.deepEqual(await ids(p),['wood'])
 assert.doesNotMatch(await p.innerText('.pocketGames'),/旧记录/)
})

test('Android bounds and deduplicates recent games and fits narrow screens',async t=>{
 const p=await player(t)
 assert.equal(await p.locator('[data-a=library]').count(),3)
 await p.evaluate(key=>{
  const records=Array.from({length:20},(_,i)=>({...seeds[2],id:'item-'+i,title:'作品'.repeat(80)}))
  localStorage.setItem(key,JSON.stringify({records,favorites:['item-19'],recent:records.map(r=>r.id)}))
 },key)
 await p.reload()
 await p.tap('[data-id=wood]')
 await p.tap('[data-a=run]')
 await p.waitForSelector('#board[data-state=run]')
 await back(p)
 await back(p)
 await tab(p,'recent')
 assert.deepEqual(await ids(p),['wood',...Array.from({length:19},(_,i)=>'item-'+i)])
 for(const [width,height] of [[320,640],[740,360]]){
  await p.setViewportSize({width,height})
  assert.equal(await p.evaluate(()=>document.body.scrollWidth>innerWidth),false)
 }
 await tab(p,'favorites')
 assert.deepEqual(await ids(p),['item-19'])
})
