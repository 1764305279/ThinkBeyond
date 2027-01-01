'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const {once} = require('node:events')
const {resolve} = require('node:path')
const {pathToFileURL} = require('node:url')
const launch = require('../browser.cjs')
const room = require('./room.cjs')
const {name} = require('./build.cjs')
const url = file => pathToFileURL(resolve('outputs',file)).href
let browser
test.before(async () => { browser = await launch() })
test.after(async () => { await browser?.close() })

test('offline selection, switching, withdrawal, replay and responsive touch targets', async t => {
  const p = await browser.newPage({offline:true,hasTouch:true,locale:'zh-CN',reducedMotion:'reduce'})
  t.after(() => p.close())
  const errors = []
  p.on('pageerror',e => errors.push(e.message))
  p.setDefaultTimeout(5000)
  await p.goto(url(name))
  assert.equal(await p.locator('.tablet').count(),5)
  await p.locator('.tablet').nth(2).tap()
  await p.tap('#vote')
  assert.equal(await p.innerText('.pledged .belief b'),'1')
  assert.equal(await p.isDisabled('#vote'),true)
  const choice = await p.innerText('.pledged .model')
  await p.reload()
  assert.equal(await p.innerText('.pledged .model'),choice)
  await p.keyboard.press('ArrowLeft')
  await p.tap('#vote')
  assert.equal(await p.locator('.pledged').count(),1)
  assert.notEqual(await p.innerText('.pledged .model'),choice)
  await p.tap('#mine')
  await p.tap('.alternate')
  assert.equal(await p.locator('.pledged').count(),0)
  await p.tap('#about')
  assert.equal(await p.locator('.row').count(),5)
  await p.keyboard.press('Escape')
  await p.tap('#replay')
  assert.equal(await p.isDisabled('#prev'),true)
  await p.tap('#replay')
  await p.tap('#date')
  await p.locator('.dates button').last().tap()
  assert.equal(await p.isDisabled('#next'),true)
  for (const [width,height] of [[320,568],[390,844],[844,390],[768,1024],[1024,768],[1440,900]]) {
    await p.setViewportSize({width,height})
    for (const key of ['china','nations','global']) {
      await p.tap('[data-mode="'+key+'"]')
      const bad = await p.evaluate(() => {
        const footer = document.querySelector('footer').getBoundingClientRect().top
        const header = document.querySelector('header').getBoundingClientRect().bottom
        return [...document.querySelectorAll('.tablet')].filter(el => {
          const r = el.getBoundingClientRect()
          const hit = document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)
          return r.top<header || r.bottom>footer+1 || r.left<0 || r.right>innerWidth+1 ||
            !el.contains(hit) || el.scrollWidth > el.clientWidth+2
        }).map(el => el.innerText)
      })
      assert.deepEqual(bad,[],width+' '+key+': '+bad.join(' '))
    }
  }
  assert.deepEqual(errors,[])
})

test('embedded shrine returns to the original unsaved idea and stays out of gifts',async t => {
  const p = await browser.newPage({offline:true})
  t.after(() => p.close())
  await p.goto(url('ThinkBeyond.html'))
  p.setDefaultTimeout(5000)
  await p.click('[data-a=home]')
  await p.fill('#idea','森林寻宝')
  await p.getByRole('link',{name:'排行榜',exact:true}).click()
  await p.locator('.offlineList a').filter({hasText:'众智神殿'}).click()
  const frame = p.frameLocator('iframe')
  await frame.locator('#vote').click()
  assert.equal(await frame.locator('.pledged').count(),1)
  await p.getByRole('button',{name:'返回游戏库'}).click()
  await p.waitForSelector('iframe',{state:'detached'})
  await p.getByRole('link',{name:'创作',exact:true}).click()
  assert.equal(await p.inputValue('#idea'),'森林寻宝')
  assert.equal(await p.evaluate(()=>shell.querySelector('.offlinePlayer') === null),true)
})

test('two independent players see totals in one room',async t => {
  const server = room().listen(0,'127.0.0.1')
  t.after(() => server.close())
  await once(server,'listening')
  const address = 'http://127.0.0.1:'+server.address().port
  const a = await browser.newPage(), b = await browser.newPage()
  t.after(async () => { await a.close(); await b.close() })
  await Promise.all([a.goto(address),b.goto(address)])
  for (const player of [a,b]) {
    player.setDefaultTimeout(5000)
    await player.click('#vote')
    await player.waitForSelector('.pledged')
  }
  assert.equal(await b.innerText('.pledged .belief b'),'2')
  await b.locator('.tablet').nth(1).click()
  await b.click('#vote')
  await b.waitForSelector('.tablet:nth-child(2).pledged')
  await a.reload()
  await a.waitForSelector('.pledged')
  assert.deepEqual((await a.locator('.belief b').allTextContents()).slice(0,2),['1','1'])
})
