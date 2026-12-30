'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const {resolve} = require('node:path')
const {pathToFileURL} = require('node:url')
const {readFileSync,mkdirSync} = require('node:fs')
const launchBrowser = require('./browser.cjs')

const url = pathToFileURL(resolve('outputs/ThinkBeyond.html')).href
const shot = async (page,name)=>{
  mkdirSync('work/shots',{recursive:true})
  await page.screenshot({path:'work/shots/'+name+'.png'})
}
async function player(t, options={}, file=url, browser=null) {
  if (!browser) {
    browser = await launchBrowser()
    t.after(() => browser.close())
  }
  const p = await browser.newPage({locale:'zh-CN', ...options})
  const faults=[]
  p.on('pageerror', e=>faults.push(e.message))
  t.after(()=>assert.deepEqual(faults,[]))
  await p.context().setOffline(true)
  p.setDefaultTimeout(4000)
  await p.goto(file)
  return p
}

test('opening a game fills the app, loads without starting the timer and returns to details', async t=>{
  const p=await player(t)
  await p.click('[data-a=play][data-id=wood]')
  assert.equal(await p.locator('#playWindow[open]').count(),1)
  assert.equal(await p.locator('.gameLoading').isVisible(),true)
  await shot(p,'loading')
  await p.waitForSelector('#playWindow [data-a=run]')
  await shot(p,'intro')
  assert.equal(await p.evaluate(()=>document.fullscreenElement),null)
  assert.deepEqual(await p.locator('#playWindow').boundingBox(),{x:0,y:0,...p.viewportSize()})
  assert.equal(await p.evaluate(()=>stat(lookup('wood'),'plays')),8149)
  await p.click('[data-a=exitGame]')
  await p.click('[data-a=remix]')
  assert.equal(await p.locator('#fork').isVisible(),true)
})

test('device settings affect sound, pixels and draw rate without changing simulation or hit testing',async t=>{
  const p=await player(t,{reducedMotion:'reduce',viewport:{width:844,height:390},hasTouch:true})
  await p.clock.install()
  await p.evaluate(()=>{
    window.effects=0
    const make=AudioContext.prototype.createOscillator
    AudioContext.prototype.createOscillator=function(){effects++;return make.call(this)}
  })
  await p.click('[data-a=play][data-id=wood]')
  await p.waitForSelector('[data-state=new] .intro')
  await p.click('[data-a=run]')
  await p.waitForFunction(()=>window.effects>0)
  await p.click('[data-a=settings]')
  assert.equal(await p.getAttribute('#board','data-state'),'pause')
  const time=await p.innerText('#time')
  await p.clock.runFor(2000)
  assert.equal(await p.innerText('#time'),time)
  await p.focus('[name=volume]')
  await p.keyboard.press('End')
  assert.equal(await p.innerText('#playPrefs output'),'100%')
  await p.check('[name=muted]')
  await p.selectOption('[name=resolution]','1920')
  await p.selectOption('[name=fps]','30')
  await p.check('[name=showFps]')
  const prefs=await p.evaluate(()=>JSON.parse(localStorage.getItem(playerKey)))
  assert.deepEqual(prefs,{volume:100,muted:true,resolution:1920,fps:30,showFps:true})
  assert.deepEqual(await p.locator('canvas').evaluate(c=>[c.width,c.height]),[1920,1080])
  await p.keyboard.press('Escape')
  assert.equal(await p.getAttribute('#board','data-state'),'pause')
  const effects=await p.evaluate(()=>window.effects)
  await p.click('[data-a=run]')
  const r=await p.locator('canvas').boundingBox()
  assert.ok(Math.abs(r.width/r.height-16/9)<.001)
  await p.touchscreen.tap(r.x+r.width*290/960,r.y+r.height*280/540)
  assert.equal(await p.innerText('#score'),'1 / 12')
  assert.equal(await p.evaluate(()=>window.effects),effects)
  await p.clock.runFor(2100)
  const fps=parseInt(await p.innerText('#fps'),10)
  assert.ok(fps>=27&&fps<=32,'measured rate '+fps)
  assert.ok(parseInt(await p.innerText('#time'),10)<=28)
  await p.keyboard.press('Escape')
  assert.equal(await p.getAttribute('#board','data-state'),'pause')
  await p.keyboard.press('Escape')
  assert.equal(await p.locator('#playWindow').isVisible(),false)
  await p.reload()
  assert.deepEqual(await p.evaluate(()=>playerSettings),prefs)
  await p.click('[data-a=play][data-id=wood]')
  await p.click('[data-a=settings]')
  await p.click('[data-a=resetPrefs]')
  assert.ok(await p.evaluate(()=>JSON.stringify(playerSettings)===JSON.stringify(playerDefaults)))
  await p.click('#playPrefs [data-a=cancel]')
  assert.equal(await p.locator('#dialog').isVisible(),false)
})

test('design-only versions survive publish, offline export and remix independently of player preferences',async t=>{
  const p=await player(t)
  const click=action=>p.locator('[data-a='+action+']').first().click()
  const select=(k,v)=>p.locator('#design input[name='+k+'][value='+v+']+span').click()
  await p.fill('#idea','在森林中点击12只萤火虫，限时30秒')
  await click('create')
  await click('design')
  const ui={skin:'pixel',tone:'gold',dock:'bl',align:'right',loader:'dots',display:'fill'}
  for(const [k,v] of Object.entries(ui))await select(k,v)
  await shot(p,'design')
  await click('previewIntro')
  await p.waitForSelector('.gameLoading')
  await click('exitGame')
  await p.waitForTimeout(900)
  assert.equal(await p.getAttribute('#board','data-state'),'new')
  assert.equal(await p.evaluate(()=>project().versions.length),1)
  await p.click('#design [type=submit]')
  assert.deepEqual(await p.evaluate(()=>project().versions[0].ui),ui)
  await click('history')
  await click('restore')
  assert.ok(await p.evaluate(()=>project().versions[0].ui.skin==='glass'))
  await click('history')
  await click('restore')
  assert.deepEqual(await p.evaluate(()=>project().versions[0].ui),ui)
  await p.fill('#say','目标改为8只萤火虫')
  await click('send')
  assert.deepEqual(await p.evaluate(()=>project().versions[0].ui),ui)
  await click('settings')
  await p.selectOption('[name=fps]','120')
  await p.check('[name=muted]')
  await shot(p,'settings')
  await p.click('#playPrefs [data-a=cancel]')
  await click('publish')
  await p.check('[name=allow]')
  await p.check('[name=confirm]')
  await p.click('#publishForm [type=submit]')
  const [download]=await Promise.all([p.waitForEvent('download'),click('export')])
  const file=resolve('work/shots/design-gift.html')
  await download.saveAs(file)
  const html=readFileSync(file,'utf8')
  const snap=JSON.parse(html.match(/<script type="application\/json" id="gift">([^<]+)<\/script>/)[1])
  assert.deepEqual(snap.ui,ui)
  assert.equal(snap.cfg.target,8)
  assert.ok(!html.includes('目标改为8只萤火虫'))
  assert.doesNotMatch(JSON.stringify(snap),/volume|muted|fps|resolution|showFps/)
  await p.goto(pathToFileURL(file).href)
  await p.waitForSelector('#playWindow [data-a=run]')
  const controls=await p.locator('.gameControls').boundingBox()
  assert.ok(controls.x<60&&controls.y>600)
  assert.equal(await p.getAttribute('#board','data-tone'),'gold')
  await click('exitGame')
  await click('remix')
  await p.click('#fork button[type=submit]')
  assert.deepEqual(await p.evaluate(()=>project().versions[0].ui),ui)
  await click('design')
  await click('resetDesign')
  await select('display','inline')
  await select('loader','off')
  await p.click('#design [type=submit]')
  await click('run')
  await p.waitForSelector('.gameSlot [data-state=run]')
  assert.equal(await p.locator('#playWindow').isVisible(),false)
  await click('pause')
  assert.equal(await p.evaluate(()=>project().versions[0].ui.skin),'glass')
  assert.deepEqual(await p.evaluate(()=>gift.ui),ui)
  assert.equal(await p.evaluate(()=>project().line[0].author),snap.author)
})

test('separately reopened offline releases keep 12 and 8 fireflies and the original credit',async t=>{
  const author=await player(t)
  const browser=author.context().browser()
  const touch={hasTouch:true,viewport:{width:844,height:390}}
  const click=(p,action)=>p.locator('[data-a='+action+']').first().click()
  const tryGame=async (p,target)=>{
    await click(p,'run')
    await p.waitForSelector('#board[data-state=run]')
    assert.equal(await p.innerText('#score'),'0 / '+target)
    await click(p,'pause')
    await click(p,'exitGame')
  }
  const publishFile=async (p,allow)=>{
    await click(p,'publish')
    await p.setChecked('[name=allow]',allow)
    await p.check('[name=confirm]')
    await p.click('#publishForm [type=submit]')
    const [download]=await Promise.all([p.waitForEvent('download'),click(p,'export')])
    // Browser-managed downloads have no extension. Reopen the actual HTML file.
    const file=resolve('work/shots',allow?'fireflies-original.html':'fireflies-remix.html')
    await download.saveAs(file)
    return pathToFileURL(file).href
  }
  const idea='在森林中点击12只萤火虫，限时30秒'
  const edit='目标改为8只萤火虫'
  await author.fill('#idea',idea)
  await click(author,'create')
  await tryGame(author,12)
  const original=await publishFile(author,true)
  const source=await author.evaluate(()=>db.releases[0])
  const guest=await player(t,touch,original,browser)
  await tryGame(guest,12)
  await click(guest,'remix')
  await guest.fill('#forkidea',edit)
  await guest.click('#fork [type=submit]')
  await tryGame(guest,8)
  const child=await publishFile(guest,false)
  const credit={id:source.id,title:source.title,v:source.v,author:source.author}
  for(const [file,target] of [[original,12],[child,8]]) {
    const p=await player(t,touch,file,browser)
    const snap=await p.evaluate(()=>gift)
    assert.equal(await p.evaluate(()=>db.projects.length+db.releases.length),0)
    assert.deepEqual(snap.cfg,{...source.cfg,target})
    assert.equal(snap.allow,target===12)
    assert.deepEqual(snap.line,target===12?[]:[credit])
    if(target===8) {
      assert.notEqual(snap.id,source.id)
      assert.notEqual(snap.author,source.author)
    }
    const html=await p.content()
    assert.ok(!html.includes(idea)&&!html.includes(edit))
    await tryGame(p,target)
    assert.equal(await p.locator('[data-a=remix]').count(),target===12?1:0)
  }
  await author.reload()
  assert.deepEqual(await author.evaluate(()=>db.releases),[source])
})

test('older drafts, invalid preferences, failed decoding and interrupted loads remain playable',async t=>{
  const p=await player(t)
  await p.evaluate(()=>{
    makeProject('离线测试',defaults)
    delete project().versions[0].ui
    save()
    localStorage.setItem(playerKey,JSON.stringify({resolution:-32,volume:900,muted:'false',fps:'bad',showFps:1}))
  })
  await p.reload()
  assert.deepEqual(await p.evaluate(()=>playerSettings),await p.evaluate(()=>playerDefaults))
  await p.click('nav [data-a=mine]')
  await p.click('[data-a=open]')
  assert.equal(await p.getAttribute('#board','data-skin'),'glass')
  await p.click('[data-a=run]')
  await p.evaluate(()=>window.dispatchEvent(new Event('blur')))
  await p.waitForSelector('[data-state=new] .intro')
  await p.click('[data-a=run]')
  await p.waitForSelector('#board[data-state=run]')
  await p.click('[data-a=exitGame]')
  await p.click('[data-a=design]')
  await p.evaluate(()=>{
    const original=Image.prototype.decode
    Image.prototype.decode=function(){
      Image.prototype.decode=original
      return Promise.reject(new Error('test image'))
    }
  })
  await p.click('[data-a=previewIntro]')
  await p.waitForSelector('.curtain [role=alert]')
  await p.click('[data-a=run]')
  await p.waitForSelector('#board[data-state=run]')
  await p.click('[data-a=pause]')
  await p.click('#playWindow [data-a=restart]')
  await p.waitForSelector('#playWindow [data-state=run]')
  await p.click('[data-a=exitGame]')
  await p.click('[data-a=previewIntro]')
  await p.click('[data-a=exitGame]')
  await p.click('[data-a=mine]')
  await p.waitForTimeout(950)
  assert.equal(await p.evaluate(()=>game===null&&!$('#playWindow').open),true)
})

test('small portrait and landscape windows keep the controls, title and play surface in bounds',async t=>{
  const p=await player(t,{reducedMotion:'reduce',hasTouch:true})
  await p.evaluate(()=>{
    seeds[2].title='测试长标题'.repeat(5).slice(0,24)
    go('player','wood')
  })
  await p.waitForSelector('[data-state=new] .intro')
  for(const [width,height] of [[320,568],[390,844],[568,320],[844,390],[1024,700],[1440,900]]){
    await p.setViewportSize({width,height})
    const issues=await p.evaluate(()=>{
      const problems=[]
      const rect=s=>$(s).getBoundingClientRect()
      const intersects=(a,b)=>a.right>b.left&&b.right>a.left&&a.bottom>b.top&&b.bottom>a.top
      const c=rect('canvas')
      if(Math.abs(c.width/c.height-16/9)>.001||Math.min(c.left,c.top)<-1)problems.push('canvas')
      for(const dock of Object.keys(designOptions.dock)){
        for(const align of Object.keys(designOptions.align)){
          game.setDesign({dock,align})
          const controls=rect('.gameControls')
          for(const el of ['.introText h2','.playGuide','.playPrimary','.gameMode','.introText p']){
            const r=rect(el)
            if(r.width&&(r.top<0||r.bottom>innerHeight+1||r.left<0||r.right>innerWidth+1||intersects(r,controls)))problems.push([el,dock,align])
          }
        }
      }
      game.settings()
      if($('#playPrefs').scrollWidth>$('#playPrefs').clientWidth+1)problems.push('preferences')
      $('#dialog').close()
      return problems
    })
    assert.deepEqual(issues,[],width+' × '+height)
  }
})

test('the embedded favicon matches the editable vector source',()=>{
  const svg=readFileSync(resolve('work/art/ThinkBeyond.svg'))
  const html=readFileSync(resolve('outputs/ThinkBeyond.html'),'utf8')
  assert.ok(html.includes('data:image/svg+xml;base64,'+svg.toString('base64')))
})
