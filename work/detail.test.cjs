'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const launch=require('./browser.cjs')
const {resolve}=require('node:path')
const {pathToFileURL}=require('node:url')
const {mkdirSync}=require('node:fs')
const file=pathToFileURL(resolve('outputs/ThinkBeyond.html')).href
test('game details, gallery, real WASM clips, launch/exit and offline discussion',async t=>{
 const browser=await launch()
 t.after(()=>browser.close())
 const p=await browser.newPage({reducedMotion:'reduce',hasTouch:true,viewport:{width:1366,height:920}})
 p.setDefaultTimeout(45000)
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 await p.goto(file)
 await p.click('[data-a=catalog]')
 await p.waitForSelector('.featured')
 await p.tap('[data-a=play][data-id=wood]')
 assert.equal(await p.locator('.gameDetail .meta [data-a=remix],#board').count(),0)
 assert.equal(await p.locator('.detailCommunity [data-a=remix]').count(),1)
 assert.ok(await p.evaluate(()=>$('.playNow').getBoundingClientRect().left>=$('.feature').getBoundingClientRect().right))
 mkdirSync('work/shots',{recursive:true})
 await p.screenshot({path:'work/shots/game-detail.png',fullPage:true})
 assert.deepEqual(errors,[])
 await p.tap('[data-slide="1"]')
 await p.waitForFunction(()=>!document.querySelector('.feature canvas').hidden||document.querySelector('.mediaError').textContent)
 assert.equal(await p.innerText('.mediaError'),'')
 assert.match(await p.getAttribute('[data-slide="1"] img','src'),/^data:image\/webp/)
 await p.tap('[data-slide="2"]')
 await p.waitForFunction(()=>document.querySelector('progress')?.value>0.2)
 await p.tap('.clipTools button')
 assert.equal(await p.evaluate(()=>stat(lookup('wood'),'plays')),8149)
 await p.tap('.playNow')
 await p.waitForSelector('#playWindow [data-state=run]')
 await p.tap('[data-a=exitGame]')
 await p.waitForSelector('.feature')
 await p.fill('.commentForm textarea','<b>点亮十二只！</b>')
 await p.click('.commentForm button')
 await p.waitForSelector('.comment')
 assert.equal(await p.innerText('.comment p'),'<b>点亮十二只！</b>')
 for(const width of [390,320,780,1024]){
  await p.setViewportSize({width,height:820})
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'width '+width)
  if(width===390)await p.screenshot({path:'work/shots/game-detail-mobile.png',fullPage:true})
 }
 const issues=await p.evaluate(async()=>{
  const issues=[]
  for(const r of allReleases()){
   go('player',r.id)
   for(const i of [1,2]){
    document.querySelector('[data-slide="'+i+'"]').click()
    const start=performance.now()
    while(!$('.mediaError').textContent&&(i===1?$('.feature canvas').hidden:!$('progress').value)&&performance.now()-start<4000)
     await new Promise(resolve=>setTimeout(resolve,30))
    if($('.mediaError').textContent||performance.now()-start>=4000)issues.push([r.id,i])
   }
  }
  return issues
 })
 assert.deepEqual(errors,[])
 assert.deepEqual(issues,[])
})
