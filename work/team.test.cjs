'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const {pathToFileURL}=require('node:url')
const {resolve}=require('node:path')
const {snapshot,describe}=require('./version.cjs')
const launch=require('./browser.cjs')
const pagePath=resolve(__dirname,'../outputs/ThinkBeyond.html')

test('a build records its exact source, not just a revision number',()=>{
 const html=fs.readFileSync(pagePath,'utf8')
 const data=snapshot(html)
 assert.deepEqual(data,describe())
 if(data.sha)assert.match(data.sha,/^[a-f0-9]{40}$/)
 assert.throws(()=>snapshot('<html></html>'))
 if(data.revision)assert.ok(data.features.some(([name,ok])=>name==='桌面更新检查'&&ok))
})
test('only main can identify a shared build', () => {
 const {execFileSync}=require('node:child_process')
 const describeWith=(channel,ref)=>execFileSync(process.execPath,[resolve(__dirname,'version.cjs')],{
  env:{...process.env,THINKBEYOND_CHANNEL:channel,GITHUB_REF:ref,GITHUB_SHA:'0'.repeat(40)},
  stdio:['ignore','pipe','pipe'],encoding:'utf8'
 })
 assert.throws(()=>describeWith('develop','refs/heads/develop'),/Invalid build channel/)
 if(fs.existsSync(resolve(__dirname,'../.git'))){
  assert.throws(()=>describeWith('main','refs/heads/other'),/must match/)
  assert.throws(()=>describeWith('main','refs/heads/main'),/must match/)
  assert.equal(JSON.parse(describeWith('local','refs/heads/other')).channel,'local')
 }
})
test('the offline version panel works at phone and desktop sizes and preserves input',async t=>{
 const browser=await launch()
 t.after(()=>browser.close())
 for(const width of [390,1366]){
  const page=await browser.newPage({offline:true,viewport:{width,height:820}})
  page.setDefaultTimeout(8000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto(pathToFileURL(resolve('desktop/src-tauri/dist/index.html')).href)
  if(await page.locator('.gameCatalog').count())await page.click('.workspaceSwitch [data-a=home]')
  const btn=page.locator('[data-a="teamVersion"]').first()
  await page.fill('#idea','森林里找萤火虫')
  if(await page.locator('.pcCreate').count())await page.click('.creationTools summary')
  await btn.click()
  const panel=page.locator('dialog[open] .teamBuild')
  const info=await page.evaluate(()=>JSON.parse(document.querySelector('#buildInfo').textContent))
  assert.equal(await panel.locator('.teamIdentity b').innerText(),info.channel==='main'?'正式版':'本地构建')
  assert.equal(await page.locator('dialog[open] .teamLink').getAttribute('href'),'https://tb.jihutuku.cn/download')
  if(info.sha)assert.ok((await panel.innerText()).includes(info.sha.slice(0,12)))
  assert.equal(await panel.locator('li').count(),info.features.length)
  assert.ok(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('#idea').inputValue(),'森林里找萤火虫')
  assert.equal(await page.evaluate(()=>shell.querySelector('#buildInfo')===null),true)
  assert.deepEqual(errors,[])
  await page.close()
 }
})
