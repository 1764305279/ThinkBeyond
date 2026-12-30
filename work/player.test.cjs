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
async function player(t, options={}) {
  const browser = await launchBrowser()
  t.after(() => browser.close())
  const p = await browser.newPage({locale:'zh-CN', ...options})
  const faults=[]
  p.on('pageerror', e=>faults.push(e.message))
  t.after(()=>assert.deepEqual(faults,[]))
  await p.context().setOffline(true)
  p.setDefaultTimeout(4000)
  await p.goto(url)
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
  await p.click('.meta [data-a=remix]')
  assert.equal(await p.locator('#fork').isVisible(),true)
})

test('cards offer one-step access to the right version without starting a game',async t=>{
  const p=await player(t,{hasTouch:true,viewport:{width:320,height:568}})
  for(const page of ['.featured','#results']){
    if(page==='#results')await p.tap('nav [data-a=discover]')
    const cards=p.locator(page)
    assert.equal(await cards.locator('[data-a=remix]').count(),3)
    assert.equal(await cards.locator('[data-a=remix][data-id=sea]').count(),0)
    await cards.locator('[data-a=remix][data-id=wood]').tap()
    assert.equal(await p.getAttribute('#fork','data-id'),'wood')
    assert.equal(await p.locator('#board').count(),0)
    await p.tap('#dialog [data-a=cancel]')
  }
  assert.deepEqual(await p.evaluate(()=>[db.projects.length,db.stats]),[0,{}])
  await p.evaluate(()=>{lookup('neon').ui={display:'inline'}})
  await p.tap('[data-a=play][data-id=neon]')
  const inline=p.locator('.boardBar [data-a=remix]')
  await inline.tap()
  assert.equal(await p.getAttribute('#fork','data-id'),'neon')
  await p.tap('#dialog [data-a=cancel]')
  await p.tap('[data-a=full]')
  await p.tap('#playWindow [data-a=remix]')
  assert.equal(await p.getAttribute('#fork','data-id'),'neon')
  await p.tap('#dialog [data-a=cancel]')
  await p.tap('[data-a=exitGame]')
  assert.equal(await inline.count(),1)
  await p.tap('[data-a=back]')
  await p.tap('[data-a=play][data-id=sea]')
  assert.equal(await p.locator('#playWindow .remixEntry').innerText(),'仅游玩')
  assert.equal(await p.locator('[data-a=remix]').count(),0)
  await p.tap('[data-a=exitGame]')
  assert.equal(await p.locator('.boardBar .remixEntry').innerText(),'仅游玩')
})

test('remixing from full screen pauses play, preserves progress on cancel and retains attribution',async t=>{
  const p=await player(t,{reducedMotion:'reduce',hasTouch:true,viewport:{width:390,height:844}})
  await p.clock.install()
  await p.tap('[data-a=play][data-id=wood]')
  await p.waitForSelector('.intro')
  const shortcut=p.locator('#playWindow [data-a=remix]')
  assert.equal(await shortcut.count(),1)
  const atStart=await shortcut.boundingBox()
  await p.tap('[data-a=run]')
  const canvas=await p.locator('canvas').boundingBox()
  await p.touchscreen.tap(canvas.x+canvas.width*290/960,canvas.y+canvas.height*280/540)
  await shortcut.tap()
  assert.equal(await p.getAttribute('#board','data-state'),'pause')
  assert.equal(await p.getAttribute('#fork','data-id'),'wood')
  const time=await p.innerText('#time')
  await p.clock.runFor(2000)
  await p.keyboard.press('Escape')
  assert.equal(await p.locator('#dialog').isVisible(),false)
  assert.deepEqual(await shortcut.boundingBox(),atStart)
  assert.equal(await p.innerText('#time'),time)
  assert.equal(await p.innerText('#score'),'1 / 12')
  assert.equal(await p.evaluate(()=>db.projects.length),0)
  await p.tap('[data-a=run]')
  assert.equal(await p.innerText('#score'),'1 / 12')
  await shortcut.tap()
  await p.fill('#forkidea','目标改成8只萤火虫')
  await p.tap('#fork [type=submit]')
  await p.waitForSelector('.studio')
  assert.equal(await p.locator('dialog[open],.remixEntry').count(),0)
  assert.deepEqual(await p.evaluate(()=>[newest(project()).target,lookup('wood').cfg.target,project().line,db.stats.wood]),
    [8,12,[{id:'wood',title:'萤火森语',v:1,author:'青栗'}],{plays:1,forks:1}])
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
  await p.click('#playWindow [data-a=remix]')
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
          const controls=rect('.gameControls'),shortcut=rect('#playWindow .remixEntry')
          if(shortcut.height<44||shortcut.width<44||shortcut.right>innerWidth||shortcut.top<0||
             innerWidth-shortcut.right>27||shortcut.top>27||intersects(controls,shortcut))problems.push(['shortcut',dock])
          for(const el of ['.introText h2','.playGuide','.playPrimary','.gameMode','.introText p']){
            const r=rect(el)
            if(r.width&&(r.top<0||r.bottom>innerHeight+1||r.left<0||r.right>innerWidth+1||intersects(r,controls)||intersects(r,shortcut)))problems.push([el,dock,align])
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
  await p.evaluate(()=>{playerSettings.showFps=true;game.start()})
  for(const [width,height] of [[320,568],[390,844],[481,320],[568,320],[741,375],[844,390],[1280,720]]){
    await p.setViewportSize({width,height})
    const issues=await p.evaluate(()=>{
      const problems=[]
      $('#score').textContent='49 / 50';$('#time').textContent='120s';$('#fps').textContent='144 FPS'
      for(const dock of Object.keys(designOptions.dock)){
        game.setDesign({dock})
        const items=['.remixEntry','.gameControls','.hud','#fps'].map(s=>$('#board').querySelector(s).getBoundingClientRect())
        for(const [i,a] of items.entries()){
          if(!a.width||a.left<0||a.top<0||a.right>innerWidth||a.bottom>innerHeight)problems.push([dock,i,'outside'])
          if(i>1)continue // The frame rate readout belongs to the HUD.
          for(const b of items.slice(i+1)){
            if(a.right>b.left&&b.right>a.left&&a.bottom>b.top&&b.bottom>a.top)problems.push([dock,i,'overlap'])
          }
        }
      }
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
