'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync,mkdtempSync,rmSync}=require('node:fs')
const {tmpdir}=require('node:os')
const {join,resolve}=require('node:path')
const {pathToFileURL}=require('node:url')
const launch=require('./browser.cjs')
const {openPC,openAndroid,importRelease,pcURL}=require('./test-clients.cjs')
const web=pathToFileURL(resolve('outputs/ThinkBeyond-Gallery.html')).href
const android=resolve('android/dist/index.html')

async function setup(t){
 const browser=await launch()
 const failures=[]
 const dir=mkdtempSync(join(tmpdir(),'thinkbeyond-roles-'))
 t.after(async()=>{
  await browser.close()
  rmSync(dir,{recursive:true,force:true})
  assert.deepEqual(failures,[])
 })
 async function page(touch=false){
  const p=await browser.newPage({offline:true,hasTouch:touch,isMobile:touch,reducedMotion:'reduce',
   viewport:touch?{width:360,height:740}:{width:1366,height:900}})
  p.setDefaultTimeout(6500)
  p.on('pageerror',e=>failures.push(e.message))
  return p
 }
 return {page,dir}
}
async function noRuntime(p){
 assert.equal(await p.locator('canvas,#idea,#playWindow,[data-a=create],[data-a=remix],[data-a=publish]').count(),0)
 assert.deepEqual(await p.evaluate(()=>[typeof weft,typeof mountGame,typeof actions]),['undefined','undefined','undefined'])
 assert.equal(await p.evaluate(()=>document.body.scrollWidth>innerWidth),false)
}
test('web stays read-only for desktop, phone, direct URLs and bogus client hints',async t=>{
 const {page}=await setup(t)
 const html=readFileSync(resolve('outputs/ThinkBeyond-Gallery.html'),'utf8')
 assert.doesNotMatch(html,/WebAssembly|createWeft|mountGame|localStorage|save_project|data-a="run"/)
 for(const mobile of [false,true]){
  const p=await page(mobile)
  await p.addInitScript(()=>{window.__TAURI__={core:{invoke(){}}};window.inThinkBeyondClient=true})
  await p.goto(web+'?play=1&client=pc')
  await noRuntime(p)
  await p.fill('input[type=search]','青栗')
  assert.equal(await p.locator('.tile').count(),1)
  await p.click('.tile')
  await p.waitForSelector('#download')
  assert.match(await p.innerText('.goal'),/12 只萤火虫/)
  await noRuntime(p)
  await p.click('#how')
  await p.click('dialog button')
  await p.click('.back')
  await p.waitForSelector('.tile')
  assert.equal(await p.inputValue('input'),'青栗')
  await p.click('[data-category=飞行收集]')
  await p.click('#reset')
  assert.equal(await p.locator('.tile').count(),4)
  await p.goto(web+'#game/missing')
  await p.waitForSelector('h1:has-text("未找到")')
  await noRuntime(p)
 }
 const p=await page()
 for(const url of [pcURL,pathToFileURL(android).href]){
  await p.goto(url+'?role=pc')
  assert.equal(await p.evaluate(()=>typeof weft),'undefined')
  assert.equal(await p.locator('canvas,[data-a=create],[data-a=play]').count(),0)
 }
})
test('the same web download opens in both clients, with remix restricted to PC',async t=>{
 const {page,dir}=await setup(t)
 const webPage=await page(),pc=await page(),phone=await page(true)
 await webPage.goto(web+'#game/wood')
 const [download]=await Promise.all([webPage.waitForEvent('download'),webPage.click('#download')])
 const file=join(dir,'wood.tbgame')
 await download.saveAs(file)
 const r=JSON.parse(readFileSync(file,'utf8')).release
 assert.equal(r.cfg.target,12)
 const mobileSource=readFileSync(android,'utf8')
 assert.doesNotMatch(mobileSource,/makeProject|openSceneEditor|save_project|function publish\(|function remix\(|function designForm|weftarc.ui.2|data-service=/)
 await openAndroid(phone)
 await importRelease(phone,file)
 assert.equal(await phone.locator('[data-a=remix],[data-a=export],[data-a=publish],#idea').count(),0)
 await phone.tap('[data-a=run]')
 await phone.waitForSelector('#board[data-state=run]')
 const box=await phone.locator('canvas').boundingBox()
 await phone.touchscreen.tap(box.x+box.width*290/960,box.y+box.height*280/540)
 assert.equal(await phone.innerText('#score'),'1 / 12')
 await phone.tap('[data-a=exitGame]')
 await phone.tap('[data-a=lobby]')
 assert.equal(await phone.locator('.pocketGames button').count(),4)
 assert.equal(await phone.evaluate(()=>localStorage.getItem('weftarc.ui.2')),null)
 await openPC(pc)
 await importRelease(pc,file)
 await pc.click('[data-a=exitGame]')
 await pc.click('[data-a=remix]')
 await pc.fill('#forkidea','目标改为8只萤火虫')
 await pc.click('#fork [type=submit]')
 assert.deepEqual(await pc.evaluate(()=>[gift.cfg.target,newest(project()).target,project().line[0].author]),[12,8,r.author])
})
test('invalid imports leave PC data untouched and HTML imports never execute script',async t=>{
 const {page}=await setup(t)
 const p=await page()
 await openPC(p)
 await p.fill('#idea','30秒内点击12只萤火虫')
 await p.click('[data-a=create]')
 await p.click('[data-a=mine]')
 const original=await p.evaluate(()=>JSON.stringify(db))
 const sample=await p.evaluate(()=>seeds[2])
 const inject=async data=>{
  const [picker]=await Promise.all([p.waitForEvent('filechooser'),p.click('[data-a=openRelease]')])
  await picker.setFiles({name:'test.html',mimeType:'text/html',buffer:Buffer.from(data)})
 }
 const html=r=>'<script type="application/json" id="gift">'+JSON.stringify(r)+'</script><script>window.untrusted=true</script>'
 for(const invalid of [html({...sample,id:'__proto__'}),html({...sample,cfg:{...sample.cfg,time:-1}}),'{}']){
  await inject(invalid)
  await p.waitForSelector('#notice.visible')
  assert.equal(await p.evaluate(()=>JSON.stringify(db)),original)
  await p.evaluate(()=>document.querySelector('#notice').classList.remove('visible'))
 }
 await inject(html({...sample,privateNote:'test-only'}))
 await p.waitForSelector('#board')
 assert.equal(await p.evaluate(()=>!!window.untrusted||!!gift.privateNote),false)
 await p.click('[data-a=exitGame]')
 await p.click('[data-a=leaveRelease]')
 assert.equal(await p.evaluate(()=>JSON.stringify(db)),original)
})
