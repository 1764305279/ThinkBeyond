'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const {mkdtempSync,readFileSync,rmSync} = require('node:fs')
const {tmpdir} = require('node:os')
const {join,resolve} = require('node:path')
const {pathToFileURL} = require('node:url')
const launchBrowser = require('./browser.cjs')

for(const guided of [false,true])test((guided?'guided':'direct')+' offline phones can publish, remix and replay separate 12 and 8 firefly releases',async t=>{
  const browser=await launchBrowser()
  const dir=mkdtempSync(join(tmpdir(),'thinkbeyond-mobile-'))
  const originalIntro='林间试炼，寻找发光的小精灵。'
  const privateMarker='GUIDE_PRIVATE_INPUT_XQ'
  const faults=[]
  t.after(async()=>{
    await browser.close()
    rmSync(dir,{recursive:true,force:true})
    assert.deepEqual(faults,[])
  })
  // A new browser context for each recipient prevents a draft or cached release masking a bad export.
  async function open(file){
    const p=await browser.newPage({viewport:{width:375,height:667},hasTouch:true,isMobile:true,
      locale:'zh-CN',reducedMotion:'reduce',offline:true,acceptDownloads:true})
    p.setDefaultTimeout(6000)
    p.on('pageerror',error=>faults.push(error.message))
    await p.goto(pathToFileURL(file).href)
    assert.deepEqual(await p.evaluate(()=>[db.projects.length,db.releases.length]),[0,0])
    assert.equal(await p.locator('script#gift').count(),1)
    return p
  }
  async function play(p,target,started=false){
    if(!started)await p.tap('[data-a=run]')
    await p.waitForSelector('#playWindow [data-state=run]')
    const box=await p.locator('#surface').boundingBox()
    await p.touchscreen.tap(box.x+290*box.width/960,box.y+280*box.height/540)
    assert.equal(await p.innerText('#score'),'1 / '+target)
    await p.tap('[data-a=exitGame]')
  }
  async function publish(p,name,allow){
    await p.tap('[data-a=publish]')
    if(allow){
      await p.fill('#publishForm [name=intro]',originalIntro)
      await p.tap('#publishForm [name=allow]')
    }
    await p.tap('#publishForm [name=confirm]')
    await p.tap('#publishForm [type=submit]')
    const [download]=await Promise.all([p.waitForEvent('download'),p.tap('#dialog [data-a=export]')])
    const file=join(dir,name+'.html')
    await download.saveAs(file)
    const html=readFileSync(file,'utf8')
    const prompt=await p.evaluate(()=>project().versions[0].q)
    assert.ok(!html.includes(prompt),'private prompt leaked into exported page')
    assert.ok(!html.includes(privateMarker),'a private conversation marker leaked into an export')
    const snapshot=JSON.parse(html.match(/<script type="application\/json" id="gift">([^<]+)<\/script>/)[1])
    assert.deepEqual(Object.keys(snapshot).sort(),['allow','author','avatar','cfg','forks','id','intro','line','pid','plays','rev','title','ui','v'])
    assert.deepEqual(Object.keys(snapshot.cfg).sort(),['item','lives','mode','speed','target','theme','time'])
    assert.equal(html.includes(originalIntro),name==='original','only the selected release includes its introduction')
    if(guided&&allow){
      assert.ok(prompt.includes(privateMarker))
      await p.tap('#dialog .modalHead [data-a=cancel]')
      const saved=()=>p.evaluate(()=>localStorage.getItem(dbkey))
      const before=await saved()
      await p.tap('.assistant [data-a=adjust]')
      await p.tap('#guided [data-id=late]')
      await p.tap('#guided [data-id=time]')
      await p.tap('#guided [data-a=cancel]')
      await p.tap('.studio [data-a=mine]')
      await p.tap('nav [data-a=home]')
      for(const [mode,text] of [['avoid','森林，收集 12 颗星星'],['','两个人联网在森林里点萤火虫']]){
        await p.selectOption('#mode',mode)
        await p.fill('#idea',text)
        await p.tap('[data-a=create]')
        assert.equal(await p.getAttribute('#guided','data-step'),'fix')
        await p.tap('#guided [data-a=cancel]')
        assert.equal(await saved(),before,'withdrawn answers must preserve drafts and releases')
      }
    }
    await p.context().close()
    return file
  }

  const author=await open(resolve('outputs/ThinkBeyond.html'))
  await author.fill('#idea',guided?'森林，'+privateMarker:'做一个森林寻宝游戏，限时 30 秒，点击十二只萤火虫。')
  await author.tap('[data-a=create]')
  if(guided){
    await author.tap('#guided [data-id=tap]')
    await author.tap('#guided [data-id="12"]')
    await author.tap('[data-a=guideConfirm]')
  }
  await play(author,12,guided)
  const original=await publish(author,'original',true)

  const guest=await open(original)
  await play(guest,12)
  await guest.tap('[data-a=remix]')
  await guest.fill('#forkidea','把目标从十二只改成八只萤火虫')
  await guest.tap('#fork [type=submit]')
  await play(guest,8)
  const child=await publish(guest,'child',false)

  const first=await open(original)
  const source=await first.evaluate(()=>gift)
  assert.equal(source.cfg.time,30)
  assert.equal(source.cfg.item,'light')
  assert.equal(source.intro,originalIntro)
  assert.equal(source.allow,true)
  assert.deepEqual(source.line,[])
  await play(first,12)
  assert.equal(await first.innerText('.meta .by'),source.author)
  for(const area of ['.boardBar','.meta']){
    const entry=first.locator(area+' [data-a=remix]')
    assert.equal(await entry.count(),1)
    assert.equal(await entry.getAttribute('data-id'),source.id)
  }
  await first.context().close()

  const second=await open(child)
  const copy=await second.evaluate(()=>gift)
  const {id,title,v,author:credit}=source
  assert.notEqual(copy.id,id)
  assert.notEqual(copy.author,credit)
  assert.deepEqual(copy.line,[{id,title,v,author:credit}])
  assert.deepEqual(copy.cfg,{...source.cfg,target:8})
  assert.equal(copy.allow,false)
  await play(second,8)
  assert.equal(await second.innerText('.meta .by'),copy.author)
  assert.ok((await second.innerText('.meta .lineage')).includes(credit))
  assert.equal(await second.locator('[data-a=remix]').count(),0)
  assert.match(await second.innerText('.locked'),/仅游玩/)
})
