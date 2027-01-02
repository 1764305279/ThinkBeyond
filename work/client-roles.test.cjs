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
  // Allow cold file navigation the browser default without slowing UI checks.
  p.setDefaultNavigationTimeout(30000)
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

test('APK version matches the Windows release train and preserves local builds',()=>{
 const {versionManifest}=require('./android.cjs')
 const xml=readFileSync('android/AndroidManifest.xml','utf8')
 assert.match(xml,/android\.permission\.INTERNET/)
 assert.equal(versionManifest(xml,undefined,'0.3.0'),xml)
 assert.match(versionManifest(xml,'32','0.3.0'),/versionCode="32" android:versionName="0\.3\.32"/)
 for(const v of ['-1','0','01','1.2','100000'])assert.throws(()=>versionManifest(xml,v,'0.3.0'))
})
test('Android offers verified newer APKs only, with a data warning before user navigation',async t=>{
 const {page}=await setup(t),p=await page(true)
 await p.addInitScript(()=>{
  window.calls=[]
  window.ThinkBeyondPlayer={setImmersive(){},checkUpdate(){calls.push('check')},openDownloads(){calls.push('open')}}
 })
 await openAndroid(p)
 const row=p.locator('#playerUpdate'),download=row.locator('[data-a=downloadUpdate]')
 const report=(v,data)=>p.evaluate(([v,data])=>window.playerUpdate(v,data&&JSON.stringify(data)),[v,data])
 const index=(version,fields={})=>({tag:'main-555555555555',version,
  files:{'ThinkBeyond-Player-debug.apk':{size:1024,sha256:'e'.repeat(64),...fields}}})
 assert.deepEqual(await p.evaluate(()=>window.calls),['check'])
 for(const data of [null,{},index('0.3.9'),index('0.3.8'),index('0.3.1.10'),index('0.3.10',{sha256:'z'.repeat(64)}),
                    index('0.3.10',{size:0}),{...index('0.3.10'),tag:'unknown'}]){
  await report('0.3.9',data)
  assert.ok(await download.isHidden())
 }
 await report('0.1.0',index('0.3.10'))
 assert.match(await row.innerText(),/本地测试版/)
 assert.ok(await download.isHidden())
 await row.locator('[data-a=checkUpdate]').click()
 await report('0.3.9',index('0.3.10'))
 assert.match(await row.innerText(),/0\.3\.10.*不能覆盖安装.*清除本机数据/)
 assert.equal(await p.evaluate(()=>document.body.scrollWidth>innerWidth),false)
 assert.deepEqual(await p.evaluate(()=>window.calls),['check','check'])
 await download.click()
 assert.deepEqual(await p.evaluate(()=>window.calls),['check','check','open'])
})

test('Android compares numeric version segments and drops stale offers during a refresh',async t=>{
 const {page}=await setup(t),p=await page(true)
 await p.addInitScript(()=>{
  window.ThinkBeyondPlayer={setImmersive(){},checkUpdate(){},openDownloads(){throw Error('unexpected download')}}
 })
 await openAndroid(p)
 const row=p.locator('#playerUpdate'),download=row.locator('[data-a=downloadUpdate]')
 const report=(current,version)=>p.evaluate(([current,version])=>window.playerUpdate(current,JSON.stringify({
  tag:'main-012345abcdef',version,files:{'ThinkBeyond-Player-debug.apk':{size:3,sha256:'a'.repeat(64)}}
 })),[current,version])
 for(const [current,version] of [['0.5.9','0.5.11'],['0.9.9','0.10.11'],['9.9.9','10.0.11']]){
  await report(current,version)
  assert.ok(await download.isVisible(),version)
 }
 for(const version of ['0.5.9','0.5.8','0.4.11','00.5.11','0.05.11','0.5.011','0.6.9']){
  await report('0.5.9',version)
  assert.ok(await download.isHidden(),version)
 }
 await report('1.0.9','0.10.11')
 assert.ok(await download.isHidden())
 await report('0.5.9','0.5.11')
 await row.locator('[data-a=checkUpdate]').click()
 assert.ok(await download.isHidden())
 await p.evaluate(()=>window.playerUpdate(null,null))
 assert.ok(await download.isHidden())
 assert.ok(await row.locator('[data-a=checkUpdate]').isEnabled())
})

test('failed Android checks leave built-in and imported games playable offline',async t=>{
 const {page}=await setup(t),p=await page(true)
 await p.addInitScript(()=>{
  window.ThinkBeyondPlayer={setImmersive(){},checkUpdate(){},openDownloads(){throw Error('unexpected download')}}
 })
 await openAndroid(p)
 const extra=await p.evaluate(()=>({...seeds[2],id:'offline-extra',title:'离线作品'}))
 for(const external of [false,true]){
  if(external){
   await p.tap('[data-a=checkUpdate]')
   await importRelease(p,{name:'extra.tbgame',mimeType:'application/octet-stream',
    buffer:Buffer.from(JSON.stringify({format:'ThinkBeyondRelease',version:1,release:extra}))})
   assert.equal(await p.innerText('h1'),extra.title)
  }else{
   await p.evaluate(()=>window.playerUpdate(null,null))
   await p.locator('.pocketGames [data-a=play]').first().tap()
  }
  await p.tap('[data-a=run]')
  if(external)await p.evaluate(()=>window.playerUpdate(null,null))
  await p.waitForSelector('#board[data-state=run]')
  await p.tap('[data-a=exitGame]')
  await p.tap('[data-a=lobby]')
  assert.match(await p.innerText('#playerUpdate'),/网络不可用/)
  assert.ok(await p.locator('[data-a=downloadUpdate]').isHidden())
 }
 await p.tap('[data-a=library][data-id=recent]')
 assert.equal(await p.locator('.pocketGames [data-a=play]').count(),2)
})
