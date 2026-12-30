'use strict'
const {test,before,after} = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const fs = require('node:fs')
const {pathToFileURL} = require('node:url')
const Zip = require('jszip')
const launch = require('../browser.cjs')
const catalog = require('./catalog.cjs')
const folder = path.resolve(__dirname,'../../outputs/ThinkBeyond-Games')
const url = id => pathToFileURL(path.join(folder,id?'ThinkBeyond-'+id+'.html':'index.html')).href
let browser
before(async()=>{browser=await launch()})
after(async()=>{await browser?.close()})

async function open(t,mobile,width,height){
  const page=await browser.newPage({viewport:{width,height},locale:'zh-CN',isMobile:mobile,hasTouch:mobile,offline:true})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('external request')})
  page.setDefaultTimeout(4000)
  t.after(async()=>{await page.close();assert.deepEqual(errors,[])})
  return page
}
async function fits(page,selector,min=0) {
  const failures=await page.locator(selector).evaluateAll((nodes,min)=>{
    const problems=[]
    for(const el of nodes){
      const r=el.getBoundingClientRect()
      if(!r.width||!r.height)continue
      if(r.left< -1||r.top< -1||r.right>innerWidth+1||r.bottom>innerHeight+1||
          Math.min(r.width,r.height)<min-.5||!el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))){
        problems.push([el.id||el.getAttribute('aria-label'),...[r.x,r.y,r.width,r.height].map(Math.round)])
      }
    }
    return problems
  },min)
  assert.ok(await page.locator(selector).count(),selector)
  assert.deepEqual(failures,[],page.url().split('/').pop()+' '+JSON.stringify(page.viewportSize())+' '+JSON.stringify(failures))
}

test('portable archive contains only the index and listed games',async()=>{
  const zip=await Zip.loadAsync(fs.readFileSync(folder+'.zip'),{checkCRC32:true})
  const files=['index.html',...catalog.map(([id])=>'ThinkBeyond-'+id+'.html')]
  assert.deepEqual(Object.keys(zip.files).sort(),files.sort())
  for(const name of files)assert.ok((await zip.file(name).async('nodebuffer')).equals(fs.readFileSync(path.join(folder,name))),name)
})

for(const mobile of [false,true])test('offline gallery and all games on '+(mobile?'touch':'PC'),async t=>{
  const page=await open(t,mobile,...(mobile?[320,568]:[1366,768]))
  await page.goto(url())
  assert.equal(await page.locator('main a:visible').count(),catalog.length)
  assert.equal(await page.locator(mobile?'.touch:visible':'.pc:visible').count(),catalog.length)
  assert.ok(await page.evaluate(()=>[...document.images].every(i=>i.naturalWidth>0)))
  await page.getByRole('button',{name:'合作'}).click()
  assert.equal(await page.locator('main a:visible').count(),catalog.filter(row=>row[2]==='合作').length)
  await page.getByRole('button',{name:'全部'}).click()
  const urls=await page.locator('main a').evaluateAll(links=>links.map(a=>a.href))
  assert.deepEqual(urls,catalog.map(([id])=>url(id)))
  for(const [id,,,,,edition] of catalog){
    await page.goto(url(id))
    await page.locator('canvas:visible').first().waitFor()
    if(edition)assert.equal(await page.evaluate(()=>JSON.parse(document.getElementById('gift').textContent).id),edition)
    for(const [width,height] of mobile?[[320,568],[844,390]]:[[1366,768],[800,600]]){
      await page.setViewportSize({width,height})
      await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),id+' overflow at '+width)
      if(id==='Turtle')await fits(page,'#left,#right,#start')
      if(id==='SnackHeist')assert.equal(await page.locator('#scene').evaluate(el=>el.getBoundingClientRect().height>el.getBoundingClientRect().width),mobile&&width<height)
    }
  }
})
test('portrait touch menus, combat and rotated controls stay reachable',async t=>{
  const page=await open(t,true,360,740)
  for(const [id,selector,min] of [
    ['Hotpot','#actions button',36],['Overtime','#menu button,#tools button',40],
    ['Flight','.boarding button',35],['Dive','nav button,#home button',34]
  ]){
    await page.goto(url(id))
    await fits(page,selector,min)
  }
  await page.goto(url('Overtime'))
  await page.tap('#guide')
  await fits(page,'#buttons button',36)
  await page.keyboard.press('Escape')
  await page.tap('#start')
  await page.waitForSelector('#stick')
  await fits(page,'#stick,#shoot,#dash,#tools button',36)
  await page.setViewportSize({width:740,height:360})
  await fits(page,'#stick,#shoot,#dash,#tools button',35)
  await page.tap('#pause')
  await fits(page,'#buttons button',36)
})
test('PC portrait windows stay upright and show keyboard controls',async t=>{
  const page=await open(t,false,480,820)
  await page.goto(url('SnackHeist'))
  const rect=await page.locator('#scene').boundingBox()
  assert.ok(rect.width>rect.height)
  await fits(page,'#start,#levels,#help',35)
  await page.goto(url('Starfall'))
  await page.keyboard.press('Enter')
  await page.waitForSelector('#hud')
  assert.equal(await page.isVisible('#pad'),false)
  assert.ok(await page.isVisible('#guide'))
  await page.keyboard.press('Escape')
  assert.ok(await page.isVisible('dialog'))
})
