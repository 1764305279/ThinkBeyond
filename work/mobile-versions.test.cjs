'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const {mkdtempSync,readFileSync,rmSync} = require('node:fs')
const {tmpdir} = require('node:os')
const {join,resolve} = require('node:path')
const {pathToFileURL} = require('node:url')
const {createServer} = require('node:http')
const {devices,webkit} = require('playwright')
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
  async function open(source,device={},engine=browser){
    const url=source instanceof URL ? source : pathToFileURL(source)
    // WebKit's offline emulation also rejects file: navigation, even for a blank page.
    const file=url.protocol==='file:'
    const p=await engine.newPage({viewport:{width:375,height:667},hasTouch:true,isMobile:true,...device,
      locale:'zh-CN',reducedMotion:'reduce',offline:file&&engine===browser,acceptDownloads:true})
    if(file&&engine!==browser)await p.route(/^https?:/,route=>route.abort())
    p.setDefaultTimeout(12000)
    p.on('pageerror',error=>faults.push(error.message))
    // Keep the first tap deterministic for the author and guest as well as the replays.
    await p.clock.install({time:new Date(0)})
    await p.clock.pauseAt(new Date(60000))
    const response=await p.goto(url.href)
    if(url.protocol==='http:')assert.equal(response.status(),200)
    await p.clock.runFor(16)
    assert.deepEqual(await p.evaluate(()=>[db.projects.length,db.releases.length]),[0,0])
    assert.equal(await p.locator('script#gift').count(),1)
    return p
  }
  async function play(p,target,finish=false,started=false){
    // Observe the real Rust snapshots. The phone still taps the rendered canvas.
    if(finish)await p.evaluate(()=>{
      const decode=TextDecoder.prototype.decode
      TextDecoder.prototype.decode=function(...args){
        const raw=decode.apply(this,args)
        if(raw.includes('"objects"')){
          const reply=JSON.parse(raw)
          const frame=reply.state??reply
          if(frame.objects)window.frameForTest=frame
        }
        return raw
      }
    })
    if(!started)await p.tap('[data-a=run]')
    await p.clock.runFor(16)
    await p.waitForSelector('#playWindow [data-state=run]')
    const box=await p.locator('#surface').boundingBox()
    await p.touchscreen.tap(box.x+290*box.width/960,box.y+280*box.height/540)
    await p.clock.runFor(40)
    assert.equal(await p.innerText('#score'),'1 / '+target)
    if(finish){
      for(let i=0;i<80;i++){
        await p.clock.runFor(200)
        const {outcome,objects}=await p.evaluate(()=>window.frameForTest)
        if(outcome!=='running')break
        const item=objects.find(o=>!o.bad)
        if(item)await p.touchscreen.tap(box.x+item.x*box.width/960,box.y+item.y*box.height/540)
      }
      assert.equal(await p.getAttribute('#board','data-state'),'over',await p.evaluate(()=>JSON.stringify({
        count:frameForTest.count,time:frameForTest.time,outcome:frameForTest.outcome,score:$('#score').innerText,
        objects:frameForTest.objects.map(o=>[o.x,o.y,o.bad])
      })))
      assert.match(await p.innerText('#curtain .result'),/挑战成功/)
      assert.equal(await p.innerText('#score'),target+' / '+target)
      await p.tap('#curtain [data-a=favorite]')
      assert.equal(await p.getAttribute('#curtain [data-a=favorite]','aria-pressed'),'true')
      assert.equal(await p.getAttribute('.meta [data-a=favorite]','aria-pressed'),'true')
    }
    await p.tap('[data-a=exitGame]')
  }
  async function publish(p,name,allow){
    const publicEffects=await p.evaluate(()=>weft.normalizeEffects(project().versions[0].effects??{schemaVersion:1},true))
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
    assert.deepEqual(Object.keys(snapshot).sort(),['allow','author','avatar','cfg','effects','forks','id','intro','line','pid','plays','rev','title','ui','v'])
    assert.deepEqual(snapshot.effects,publicEffects)
    assert.deepEqual(snapshot.effects,await p.evaluate(()=>weft.normalizeEffects({schemaVersion:1},true)))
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
      for(const text of ['两个人联网在森林里点萤火虫','两个人联网收集星星']){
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

  // The guided authoring flow is bundled with the desktop editor only.
  const author=await open(resolve(guided?'desktop/src-tauri/dist/index.html':'outputs/ThinkBeyond.html'))
  if(!guided)await author.tap('nav [data-a=home]')
  await author.fill('#idea',guided?'森林，'+privateMarker:'做一个森林寻宝游戏，限时 30 秒，点击十二只萤火虫。')
  await author.tap('[data-a=create]')
  if(guided){
    await author.tap('#guided [data-id=tap]')
    await author.tap('#guided [data-id="12"]')
    await author.tap('[data-a=guideConfirm]')
  }
  await play(author,12,false,guided)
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

  // Serve only the same exported bytes on loopback, never the editor or its drafts.
  const html=readFileSync(original)
  const server=createServer((req,res)=>{
    if(req.url!=='/game.html')return res.writeHead(404).end()
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}).end(html)
  })
  await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve))
  try{
    const web=new URL('http://127.0.0.1:'+server.address().port+'/game.html')
    const safari=process.env.TB_TEST_WEBKIT==='1' ? await webkit.launch() : browser
    if(safari!==browser)t.after(()=>safari.close())
    for(const name of ['Pixel 7','iPhone 14']){
      const device=devices[name],engine=name==='Pixel 7'?browser:safari
      for(const url of [pathToFileURL(original),web]){
        await t.test(engine.browserType().name()+' '+name+' '+url.protocol+' plays the exported 12-firefly release',async t=>{
          const p=await open(url,device,engine)
          t.after(()=>p.context().close())
          assert.deepEqual(await p.evaluate(()=>[navigator.userAgent,innerWidth,innerHeight]),
            [device.userAgent,device.viewport.width,device.viewport.height])
          assert.deepEqual(await p.evaluate(()=>gift),source)
          await p.evaluate(()=>$('#surface').addEventListener('pointerdown',e=>window.lastPointer=e.pointerType))
          await play(p,12,true)
          assert.equal(await p.evaluate(()=>window.lastPointer),'touch')
        })
      }
    }
  }finally{
    await new Promise(resolve=>server.close(resolve))
  }
  await play(first,12,true)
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
  await play(second,8,true)
  assert.equal(await second.innerText('.meta .by'),copy.author)
  assert.ok((await second.innerText('.meta .lineage')).includes(credit))
  assert.equal(await second.locator('[data-a=remix]').count(),0)
  assert.match(await second.innerText('.locked'),/仅游玩/)
  await second.tap('[data-a=full]')
  await second.tap('#curtain [data-a=another]')
  await second.tap('.card[data-id=sky]')
  await second.clock.runFor(16)
  await second.tap('#playWindow [data-a=run]')
  await second.waitForSelector('#playWindow [data-state=run]')
  assert.match(await second.innerText('#score'),/0 \/ 10/)
})
