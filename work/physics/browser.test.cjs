'use strict'
const {test} = require('node:test')
const assert = require('node:assert/strict')
const {resolve} = require('node:path')
const {pathToFileURL} = require('node:url')
const launch = require('../browser.cjs')
const local = name => pathToFileURL(resolve(__dirname, '../../outputs', name)).href

async function setup(t, mobile = false) {
  const browser = await launch()
  const errors = []
  const ctx = await browser.newContext(mobile ? {hasTouch:true, isMobile:true, viewport:{width:390,height:844}} : {})
  ctx.setDefaultTimeout(20000)
  ctx.setDefaultNavigationTimeout(60000)
  ctx.on('page', p => p.on('pageerror', e => errors.push(e.message)))
  await ctx.setOffline(true)
  t.after(async () => { await browser.close(); assert.deepEqual(errors, []) })
  return ctx
}

async function shot(page, dx, dy, touch = false) {
  await page.locator('#court').scrollIntoViewIfNeeded()
  const box = await page.locator('#court').boundingBox()
  const x = box.x + box.width * .35
  const y = box.y + box.height * .58
  const end = {x:x + dx * box.width / 800, y:y + dy * box.height / 450}
  if (touch) {
    const client = await page.context().newCDPSession(page)
    const send = (type, touchPoints) => client.send('Input.dispatchTouchEvent', {type, touchPoints})
    await send('touchStart', [{x,y}])
    await send('touchMove', [end])
    await send('touchEnd', [])
    await client.detach()
  } else {
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(end.x, end.y, {steps:5})
    await page.mouse.up()
  }
}

async function publish(page, author, allow) {
  await page.fill('#author', author)
  await page.setChecked('#allow', allow)
  await page.click('#publish')
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#download')])
  const file = (await download.path()) + '.html'
  await download.saveAs(file)
  return pathToFileURL(file).href
}

test('home example opens the physics editor offline without changing the main composer', async t => {
  const ctx = await setup(t)
  const home = await ctx.newPage()
  await home.goto(local('ThinkBeyond.html'))
  await home.click('nav [data-a=home]')
  await home.fill('#idea', '森林里点亮萤火虫')
  await home.click('nav [data-a=rank]')
  const example = home.locator('[data-a=physics]')
  assert.equal(await example.isVisible(), true)
  const [page] = await Promise.all([ctx.waitForEvent('page'),example.click()])
  await page.waitForSelector('#request')
  assert.match(await page.inputValue('#request'), /篮球.*投进/)
  await home.click('nav [data-a=home]')
  assert.equal(await home.inputValue('#idea'), '森林里点亮萤火虫')
})

test('home prompt, mouse win, fixed offline edition and independent remix', async t => {
  const ctx = await setup(t)
  const home = await ctx.newPage()
  await home.goto(local('ThinkBeyond.html'))
  await home.click('nav [data-a=home]')
  await home.fill('#idea', '篮球，30秒投进1球')
  const [page] = await Promise.all([ctx.waitForEvent('page'),home.click('[data-a=create]')])
  await page.waitForSelector('#proposal:visible')
  assert.equal(await page.innerText('#score'), '0 / 1')
  await page.click('#save')
  await page.fill('#request', '篮球和台球')
  await page.click('#generate')
  assert.match(await page.innerText('#note'), /未应用|选择/)
  assert.equal(await page.innerText('#score'), '0 / 1')
  await page.click('#run')
  await page.click('#run')
  assert.equal(await page.getAttribute('#court','data-phase'), 'paused')
  await page.click('#run')
  await shot(page,96,-128)
  await page.waitForSelector('#court[data-phase=won]')
  const url = await publish(page,'晴天球场',true)
  const gift = await ctx.newPage()
  await gift.goto(url)
  assert.equal(await gift.innerText('#score'), '0 / 1')
  assert.ok(!(await gift.content()).includes('篮球和台球'))
  await gift.click('#remix')
  await gift.fill('#request', '目标改为2球')
  await gift.click('#generate')
  await gift.click('#save')
  assert.equal(await gift.innerText('#score'), '0 / 2')
  await shot(gift,96,-128)
  const second = await publish(gift,'小树',false)
  await gift.goto(second)
  assert.match(await gift.innerText('#credit'), /晴天球场.*小树/)
  assert.equal(await gift.isVisible('#remix'), false)
  await gift.goto(url)
  assert.equal(await gift.innerText('#score'), '0 / 1')
})

test('touch pool rejects conflicting edits and restarts after one stroke', async t => {
  const ctx = await setup(t,true)
  const page = await ctx.newPage()
  await page.goto(local('ThinkBeyond-Physics.html'))
  await page.fill('#request','台球，球数2，进1球，最多1杆')
  await page.click('#generate')
  assert.equal(await page.innerText('#shots'), '0 / 1')
  await page.click('#save')
  await page.fill('#request','目标改为2球')
  await page.click('#generate')
  assert.match(await page.innerText('#note'),/白球|目标/)
  assert.equal(await page.innerText('#score'), '0 / 1')
  await shot(page,96,-96,true)
  await page.waitForSelector('#court[data-phase=won]')
  await page.tap('#again')
  await page.waitForSelector('#court[data-phase=playing]')
  assert.equal(await page.isVisible('#finish'), false)
  assert.equal(await page.innerText('#shots'), '0 / 1')
  assert.equal(await page.innerText('#score'), '0 / 1')
  await shot(page,15,0,true)
  await page.waitForSelector('#court[data-phase=outOfStrokes]')
  await page.tap('#again')
  await page.waitForSelector('#court[data-phase=playing]')
  assert.equal(await page.innerText('#shots'), '0 / 1')
  assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth))
})
