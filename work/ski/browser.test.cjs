'use strict'
const {test,before,after}=require('node:test')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const path=require('node:path')
const launch=require('../browser.cjs')
const url=pathToFileURL(path.join(__dirname,'../../outputs/ThinkBeyond-Ski.html')).href
let browser
before(async()=>{browser=await launch()})
after(async()=>{await browser?.close()})

async function open(t,touch=false) {
  const page=await browser.newPage({offline:true,locale:'zh-CN',viewport:touch?{width:320,height:568}:{width:800,height:480},isMobile:touch,hasTouch:touch})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('request',req=>{if(/^https?:/.test(req.url()))errors.push('network')})
  page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text().slice(0,120))})
  t.after(async()=>{await page.close();assert.deepEqual(errors,[])})
  page.setDefaultTimeout(8000)
  await page.goto(url)
  await page.locator('#start').waitFor()
  return page
}
async function fits(page,selector) {
  const hidden=await page.locator(selector).evaluateAll(nodes=>nodes.filter(el=>{
    const r=el.getBoundingClientRect()
    return r.left<0 || r.top<0 || r.right>innerWidth+1 || r.bottom>innerHeight+1 ||
      !el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
  }).map(el=>el.id||el.dataset.control))
  assert.deepEqual(hidden,[])
}

test('offline menus, course selection, settings, keyboard and automatic pause',async t=>{
  const page=await open(t)
  await page.locator('#help').click()
  await page.locator('#calm').check()
  await page.locator('#primary').click()
  await page.locator('#sound').click()
  await page.reload()
  assert.equal(await page.locator('#sound').getAttribute('aria-label'),'打开声音')
  assert.ok(await page.locator('#calm').isChecked())
  await page.keyboard.press('ArrowLeft')
  assert.match(await page.locator('#track').innerText(),/极光/)
  await page.locator('#next').click()
  await page.locator('#next').click()
  assert.match(await page.locator('#track').innerText(),/焰霞/)
  await page.locator('#start').click()
  await page.waitForFunction(()=>Number(document.getElementById('distance').textContent)>2)
  await page.keyboard.press('p')
  assert.match(await page.locator('#heading').innerText(),/暂停/)
  const distance=await page.locator('#distance').textContent()
  await page.waitForTimeout(300)
  assert.equal(await page.locator('#distance').textContent(),distance)
  await page.keyboard.press('Escape')
  await page.evaluate(()=>window.dispatchEvent(new Event('blur')))
  await page.locator('#home').click()
  assert.match(await page.locator('#track').innerText(),/焰霞/)
})

test('multi-touch steering and jump release across rotation and pause',async t=>{
  const page=await open(t,true)
  await fits(page,'#menu button,nav button:visible')
  await page.locator('#start').tap()
  await fits(page,'#controls button,#pause')
  const client=await page.context().newCDPSession(page)
  const points=await page.locator('[data-control=left],[data-control=jump]').evaluateAll(nodes=>nodes.map((el,id)=>{
    const r=el.getBoundingClientRect()
    return {x:r.x+r.width/2,y:r.y+r.height/2,id}
  }))
  await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:points})
  assert.equal(await page.locator('.pressed').count(),2)
  await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  await page.setViewportSize({width:844,height:390})
  await fits(page,'#controls button,#pause')
  assert.equal(await page.locator('.pressed').count(),0)
  await page.locator('#pause').tap()
  await fits(page,'.actions button:visible')
  await page.locator('#retry').tap()
  await page.locator('#pause').tap()
  await page.locator('#home').tap()
  await fits(page,'#menu button,nav button:visible')
})

test('replay rendered frames through a sky ring, a finish, avalanche defeat and retry', {timeout:120000}, async t=>{
  const page=await open(t)
  // Supply only time and button events. All ticks, collisions and score come
  // from the actual embedded module, with the WebGL renderer enabled.
  await page.addInitScript(()=>{
    let now=0,paint
    performance.now=()=>now
    window.requestAnimationFrame=fn=>{paint=fn;return 1}
    window.advance=(frames=1)=>{
      for(let i=0;i<frames;i++){ now+=120; paint(now) }
    }
  })
  await page.setViewportSize({width:640,height:360})
  await page.reload()
  const click=id=>page.evaluate(id=>document.getElementById(id).click(),id)
  const until=target=>page.evaluate(target=>{
    const distance=()=>Number(document.getElementById('distance').textContent)
    for(let i=0;i<650&&document.body.dataset.mode==='play'&&distance()<target;i++) window.advance()
    return distance()
  },target)
  await click('start')
  await until(40)
  await page.keyboard.down('a')
  await page.evaluate(()=>window.advance(2))
  await page.keyboard.up('a')
  await until(202)
  assert.match(await page.locator('#energy').textContent(),/织雪$/)
  await page.keyboard.press('e')
  await until(217)
  assert.match(await page.locator('#energy').textContent(),/冰桥/)
  await until(235)
  assert.match(await page.locator('#notice').textContent(),/金环/)
  await page.keyboard.down('w')
  await until(1000)
  await page.keyboard.up('w')
  assert.match(await page.locator('#heading').textContent(),/成功冲线/)
  assert.match(await page.locator('#message').textContent(),/金环 1/)
  await click('primary')
  assert.match(await page.locator('#length').textContent(),/1260/)
  await page.keyboard.down('s')
  await until(1500)
  await page.keyboard.up('s')
  assert.match(await page.locator('#heading').textContent(),/雪崩/)
  await click('primary')
  assert.equal(await page.locator('#distance').textContent(),'0')
  await page.reload()
  assert.match(await page.locator('#best').textContent(),/个人最佳/)
})
