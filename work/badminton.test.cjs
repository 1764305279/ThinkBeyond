'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const {readFileSync} = require('node:fs')
const {resolve} = require('node:path')
const {pathToFileURL} = require('node:url')
const launchBrowser = require('./browser.cjs')

const editor = resolve(__dirname, '../outputs/ThinkBeyond.html')
const mobile = {hasTouch: true, isMobile: true, viewport: {width: 844, height: 390}}
const click = (page, action) => page.locator('[data-a=' + action + ']').first().click()

async function open(t, browser, file, options = {}) {
  const page = await browser.newPage({locale: 'zh-CN', reducedMotion: 'reduce', ...options})
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  t.after(() => assert.deepEqual(errors, []))
  page.setDefaultTimeout(6000)
  await page.context().setOffline(true)
  await page.goto(pathToFileURL(file).href,{timeout:30000})
  return page
}

async function start(page) {
  await click(page, 'run')
  await page.waitForSelector('#board.badminton[data-state=run][data-phase=serve]')
  assert.equal(await page.innerText('#score'), '0 : 0')
}

async function publish(page, allow) {
  await click(page, 'publish')
  await page.setChecked('#publishForm [name=allow]', allow)
  await page.check('#publishForm [name=confirm]')
  await page.click('#publishForm [type=submit]')
  const [download] = await Promise.all([page.waitForEvent('download'), click(page, 'export')])
  // Give the browser-managed download an HTML extension for file:// playback.
  const file = (await download.path()) + '.html'
  await download.saveAs(file)
  return file
}

test('badminton opens from the featured card and the computer returns an unattended serve', async t => {
  const browser = await launchBrowser()
  t.after(() => browser.close())
  const page = await open(t, browser, editor)
  if(await page.locator('.pcCreate').count())await page.click('[data-a=catalog]')
  await page.click('[data-a=play][data-id=badminton]')
  await page.click('[data-a=previewFull]')
  await start(page)
  await page.keyboard.press('k')
  await page.waitForSelector('#board[data-phase=rally]')
  await page.waitForSelector('#board[data-phase=point]')
  assert.equal(await page.innerText('#score'), '0 : 1')
  await page.waitForSelector('#board[data-phase=serve]')
  await page.waitForSelector('#board[data-phase=rally]')
  await click(page, 'pause')
  await page.keyboard.down('d')
  await page.keyboard.down('f')
  await page.click('#curtain [data-a=restart]')
  await page.keyboard.up('f')
  await page.keyboard.up('d')
  assert.equal(await page.locator('.courtKeys .pressed').count(), 0)
  assert.equal(await page.innerText('#score'), '0 : 0')
  assert.equal(await page.getAttribute('#board', 'data-phase'), 'serve')
})

test('badminton drafts, two-player rallies and touch remixes preserve both offline releases', async t => {
  const browser = await launchBrowser()
  t.after(() => browser.close())
  const author = await open(t, browser, editor)
  const idea = '帮我加入打羽毛球小游戏'
  const edit = '改成单人，目标改为 3 分'
  const solo = {mode: 'badminton', players: 1, target: 5}
  const pair = {mode: 'badminton', players: 2, target: 1}
  const remix = {mode: 'badminton', players: 1, target: 3}
  await author.click('[data-a=home]')
  await author.fill('#idea', idea)
  await click(author, 'create')
  await author.fill('#say', '抢七分，再加一个怪物')
  await click(author, 'send')
  assert.match(await author.innerText('#err'), /未应用/)
  assert.deepEqual(await author.evaluate(() => project().versions.map(v => v.cfg)), [solo])
  await click(author, 'params')
  await author.selectOption('#params [name=players]', '2')
  await author.fill('#params [name=target]', '1')
  await author.click('#params [type=submit]')
  assert.deepEqual(await author.evaluate(() => project().versions.map(v => v.cfg)), [pair, solo])
  await click(author, 'publish')
  assert.equal(await author.locator('#publishForm').count(), 0)
  await click(author, 'tryRevision')
  await author.waitForSelector('#board[data-state=run]')
  await click(author, 'pause')

  // Freeze the clock before serving so the second player's return lands in the contact window.
  await author.clock.install({time: new Date('2026-01-01T00:00:00Z')})
  await author.clock.pauseAt(new Date('2026-01-01T00:01:00Z'))
  await author.click('#curtain [data-a=restart]')
  await author.keyboard.press('f')
  await author.clock.runFor(1120)
  assert.equal(await author.getAttribute('#board', 'data-phase'), 'rally')
  assert.equal(await author.locator('.courtKeys.ready').getAttribute('data-side'), '1')
  await author.keyboard.press('k')
  await author.clock.runFor(1500)
  assert.equal(await author.getAttribute('#board', 'data-phase'), 'over')
  assert.equal(await author.innerText('#score'), '0 : 1')
  assert.match(await author.innerText('.result'), /右方获胜！[^]*落地.*最长回合 2 拍/)
  await click(author, 'exitGame')
  const original = await publish(author, true)
  const source = await author.evaluate(() => db.releases[0])

  const guest = await open(t, browser, original, mobile)
  await start(guest)
  const serve = '.courtKeys[data-side="0"] [data-shot=hit]'
  assert.ok(await guest.isVisible('.courtKeys[data-side="1"] [data-shot=smash]'))
  await guest.tap(serve)
  await guest.waitForSelector('#board[data-state=over]')
  assert.equal(await guest.innerText('#score'), '1 : 0')
  assert.match(await guest.innerText('.result'), /左方获胜！/)
  await click(guest, 'exitGame')
  await click(guest, 'remix')
  await guest.fill('#forkidea', edit)
  await guest.click('#fork [type=submit]')
  await start(guest)
  assert.ok(await guest.isHidden('.courtKeys[data-side="1"]'))
  await guest.tap(serve)
  await guest.waitForSelector('#board[data-phase=point]')
  assert.equal(await guest.innerText('#score'), '0 : 1')
  await click(guest, 'exitGame')
  const child = await publish(guest, false)

  const credit = {id: source.id, title: source.title, author: source.author, v: source.v}
  for (const [file, expected] of [[original, pair], [child, remix]]) {
    const page = await open(t, browser, file, mobile)
    const snapshot = await page.evaluate(() => gift)
    assert.deepEqual(snapshot.cfg, expected)
    assert.equal(snapshot.allow, file === original)
    assert.deepEqual(snapshot.line, file === original ? [] : [credit])
    if (file === child) {
      assert.notEqual(snapshot.id, source.id)
      assert.notEqual(snapshot.author, source.author)
    }
    assert.equal(await page.evaluate(() => db.projects.length + db.releases.length), 0)
    const html = readFileSync(file, 'utf8')
    assert.ok(!html.includes(idea) && !html.includes(edit))
    await start(page)
    await click(page, 'exitGame')
    for (const selector of ['.boardBar [data-a=remix]', '.btn[data-a=remix]']) {
      assert.equal(await page.locator(selector).count(), file === original ? 1 : 0)
      if (snapshot.allow) assert.equal(await page.getAttribute(selector, 'data-id'), snapshot.id)
    }
  }
  await author.reload()
  assert.deepEqual(await author.evaluate(() => db.releases), [source])
})
