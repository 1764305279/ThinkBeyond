'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const {resolve} = require('node:path')
const {pathToFileURL} = require('node:url')
const launchBrowser = require('./browser.cjs')

async function openCreator(t, mobile = false) {
  const browser = await launchBrowser()
  t.after(() => browser.close())
  const page = await browser.newPage({
    viewport: mobile ? {width: 360, height: 740} : {width: 1280, height: 800},
    isMobile: mobile, hasTouch: mobile, offline: true, reducedMotion: 'reduce', locale: 'zh-CN'
  })
  const faults = []
  page.on('pageerror', error => faults.push(error.name))
  t.after(() => assert.deepEqual(faults, []))
  page.setDefaultTimeout(10000)
  // Keep the target in its initial location while the novice reads the instructions.
  await page.clock.install({time: new Date(0)})
  await page.clock.pauseAt(new Date(60000))
  await page.goto(pathToFileURL(resolve('desktop/src-tauri/dist/index.html')).href, {timeout: 30000})
  if(!mobile)await page.click('.workspaceSwitch [data-a=home]')
  await page.clock.runFor(16)
  assert.equal(await page.locator('[data-a=guided]').count(), 1)
  assert.ok(await page.locator('.firstGuide [data-a=guided]').isVisible())
  await checkWidth(page)
  return page
}

async function checkWidth(page) {
  assert.equal(await page.evaluate(() => [document.documentElement, ...document.querySelectorAll('dialog[open]')]
    .every(el => el.scrollWidth <= el.clientWidth + 1)), true, 'page and open dialogs fit the viewport')
}

async function currentStep(page, label) {
  const current = page.locator('.guideProgress [aria-current=step]')
  assert.equal(await current.count(), 1)
  assert.ok((await current.innerText()).includes(label), label)
  await checkWidth(page)
}

test('first creation keeps the typed answer on Back and permits direct creation after cancel', async t => {
  const page = await openCreator(t)
  const idea = '我想做一个森林游戏'
  await page.fill('#idea', idea)
  await page.keyboard.press('Enter')
  await currentStep(page, '选玩法')
  assert.match(await page.innerText('#guideQuestion'), /森林/)
  const answer = '收集 8 封信，限时 45 秒'
  await page.fill('#guideAnswer', answer)
  await page.keyboard.press('Enter')
  await currentStep(page, '确认规则')
  await page.locator('[data-a=guideBack]').press('Enter')
  await currentStep(page, '选玩法')
  assert.equal(await page.inputValue('#guideAnswer'), answer)
  await page.keyboard.press('Escape')
  assert.equal(await page.inputValue('#idea'), idea)
  assert.equal(await page.evaluate(() => db.projects.length), 0)
  await page.fill('#idea', '森林里点击 12 只萤火虫，限时 30 秒')
  await page.click('[data-a=create]')
  await page.waitForSelector('.studio')
  assert.equal(await page.locator('.guideCoach:visible').count(), 0)
  await page.click('[data-a=home]')
  assert.equal(await page.locator('.firstGuide').count(), 0)
  await page.click('.creationTools summary')
  const guide = page.locator('.creationMenu [data-a=guided]')
  await guide.click()
  await page.waitForSelector('#guided')
  await page.keyboard.press('Escape')
  assert.equal(await page.evaluate(() => db.projects.length), 1)
})

test('touch-only onboarding leads from the first successful hit to changing one rule', async t => {
  const page = await openCreator(t, true)
  const pick = id => page.tap(`[data-a=guidePick][data-id="${id}"]`)
  const coach = page.locator('.guideCoach:visible')
  await page.tap('[data-a=guided]')
  await currentStep(page, '选玩法')
  await pick('tap')
  await currentStep(page, '定目标')
  await pick('12')
  await currentStep(page, '确认规则')
  await page.tap('[data-a=guideConfirm]')
  await page.waitForSelector('#board[data-state=run]')
  await page.clock.runFor(16)
  await checkWidth(page)
  const box = await page.locator('#surface').boundingBox()
  await page.touchscreen.tap(box.x + 290 * box.width / 960, box.y + 280 * box.height / 540)
  await page.clock.runFor(40)
  assert.equal(await page.innerText('#score'), '1 / 12')
  await page.tap('[data-a=exitGame]')
  assert.match(await coach.innerText(), /发布游戏/)
  await checkWidth(page)
  await coach.locator('[data-a=adjust]').tap()
  await pick('late')
  await pick('time')
  await page.tap('[data-a=guideConfirm]')
  await page.waitForSelector('#board[data-state=run]')
  assert.deepEqual(await page.evaluate(() => project().versions.map(v => [v.cfg.time, v.cfg.target])), [[45, 12], [30, 12]])
  await page.tap('[data-a=exitGame]')
  assert.match(await coach.innerText(), /试玩.*萤火虫/)
  await checkWidth(page)
  const before = await page.evaluate(() => JSON.stringify(project()))
  await coach.locator('[data-a=dismissCoach]').tap()
  assert.equal(await coach.count(), 0)
  assert.equal(await page.evaluate(saved => JSON.stringify(project()) === saved, before), true)
})

async function mockGuideModel(page, replies) {
  await page.evaluate(replies => {
    // Intentionally let a cancelled request resolve after the next guide is open.
    window.released = 0
    Object.defineProperty(globalThis, 'LanguageModel', {configurable: true, value: {
      availability: async () => 'available',
      create: async () => ({
        prompt: async () => replies.shift() ?? new Promise(resolve => { window.finishPrevious = resolve }),
        destroy: () => { window.released++ }
      })
    }})
  }, replies)
}

test('accepting a suggestion follows the displayed choice through to review without saving', async t => {
  const page = await openCreator(t)
  await page.fill('#idea', '我想做一个森林游戏')
  for (const [letter, question, goal] of [['B', /收集/, 8], ['C', /坚持/, 60]]) {
    await mockGuideModel(page, [letter, 'C'])
    await page.click('[data-a=guided]')
    assert.ok((await page.innerText('.guideReason')).includes('AI 建议选 ' + letter))
    await page.click('[data-a=guideSkip]')
    await currentStep(page, '定目标')
    assert.match(await page.innerText('#guideQuestion'), question)
    if (letter === 'B') {
      await page.click('[data-a=guidePick][data-id="8"]')
    } else {
      assert.match(await page.innerText('.guideReason'), /AI 建议选 C/)
      await page.click('[data-a=guideSkip]')
    }
    await currentStep(page, '确认规则')
    assert.ok((await page.innerText('.guideGoal strong')).includes(String(goal)))
    await page.keyboard.press('Escape')
    assert.equal(await page.evaluate(() => db.projects.length), 0)
  }
})

test('on-device suggestions cannot submit a choice or update a later conversation', async t => {
  const page = await openCreator(t)
  await mockGuideModel(page, ['B', 'B 或 C', null, 'A'])
  const open = () => page.click('[data-a=guided]')
  const cancel = () => page.keyboard.press('Escape')
  const reason = page.locator('.guideReason')
  await page.fill('#idea', '我想做一个森林游戏')
  await open()
  await currentStep(page, '选玩法')
  assert.match(await reason.innerText(), /设备上的 AI 建议选 B/)
  await cancel()
  await open()
  assert.match(await reason.innerText(), /本机建议/)
  await cancel()
  await open()
  assert.equal(await page.evaluate(() => typeof window.finishPrevious), 'function')
  await cancel()
  await open()
  const latest = await reason.innerText()
  assert.match(latest, /设备上的 AI 建议选 A/)
  await page.evaluate(() => window.finishPrevious('C'))
  assert.equal(await reason.innerText(), latest)
  assert.equal(await page.evaluate(() => window.released), 4)
  assert.equal(await page.evaluate(() => db.projects.length), 0)
})
