'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const {pathToFileURL} = require('node:url')
const test = require('node:test')
const launch = require('./browser.cjs')

const original = {theme: 'wood', mode: 'tap', time: 30, target: 12, lives: 3, speed: 2, item: 'light'}
const fork = {...original, target: 8}
const privateNotes = ['QA_NOTE_ORIGINAL', 'QA_NOTE_REMIX']
const localNotes = ['QA_LOCAL_RELEASE', 'QA_LOCAL_CONFIG', 'QA_LOCAL_SOURCE']
const action = (page, name) => page.locator('[data-a="' + name + '"]').first().click()

async function play(page, cfg, touch) {
  const score = page.locator('#score')
  await action(page, 'run')
  await page.waitForSelector('#board[data-state=run]')
  assert.equal(await score.innerText(), '0 / ' + cfg.target)
  const box = await page.locator('#surface').boundingBox()
  const x = box.x + 290 * box.width / 960
  const y = box.y + 280 * box.height / 540
  if (touch) await page.touchscreen.tap(x, y)
  else await page.mouse.click(x, y)
  await page.waitForFunction(() => document.querySelector('#score').textContent.startsWith('1 / '))
  assert.equal(await score.innerText(), '1 / ' + cfg.target)
  await action(page, 'pause')
  assert.match(await page.locator('.result').innerText(), /已暂停/)
  await action(page, 'exitGame')
}

async function publish(page, allow, file) {
  await action(page, 'publish')
  await page.locator('#publishForm [name="allow"]').setChecked(allow)
  await page.locator('#publishForm [name="confirm"]').check()
  await page.locator('#publishForm button[type=submit]').click()
  const release = await page.evaluate(() => db.releases[0])
  assert.equal(release.allow, allow)
  // Simulate a local record with additional editor metadata at each level.
  const local = await page.evaluate(notes => {
    const selected = db.releases[0]
    selected.note = notes[0]
    selected.cfg.note = notes[1]
    if (selected.line.length) selected.line[0].note = notes[2]
    return selected
  }, localNotes)
  const [download] = await Promise.all([page.waitForEvent('download'), action(page, 'export')])
  await download.saveAs(file)
  const html = fs.readFileSync(file, 'utf8')
  const leaked = [...privateNotes, ...localNotes].filter(note => html.includes(note))
  assert.deepEqual(leaked, [], 'private note leaked into player file')
  assert.deepEqual(await page.evaluate(() => db.releases[0]), local)
  return release
}

test('offline 12 → 8 remix preserves both versions and credits in isolated players', async t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'thinkbeyond-offline-'))
  const parentFile = path.join(temp, 'original.html')
  const childFile = path.join(temp, 'remix.html')
  const errors = []
  const browser = await launch()
  t.after(async () => {
    await browser.close()
    fs.rmSync(temp, {recursive: true, force: true})
  })
  async function open(file, touch = false) {
    const ctx = await browser.newContext({
      locale: 'zh-CN', offline: true, hasTouch: touch, isMobile: touch,
      viewport: touch ? {width: 390, height: 844} : {width: 1360, height: 900}
    })
    const page = await ctx.newPage()
    page.setDefaultTimeout(7000)
    page.on('pageerror', e => errors.push(e.name))
    page.on('request', r => { if (/^https?:/.test(r.url())) errors.push('network request') })
    await page.goto(pathToFileURL(file).href, {timeout: 30000})
    assert.equal(await page.evaluate(() => db.projects.length), 0)
    return page
  }

  const creator = await open(path.resolve('outputs/ThinkBeyond.html'))
  await creator.click('[data-a=home]')
  await creator.locator('#idea').fill('森林里，30 秒内点击 12 只萤火虫，避开尖刺。' + privateNotes[0])
  await action(creator, 'create')
  await creator.getByRole('button', {name:'仅用已覆盖部分创建'}).click()
  const before = await creator.evaluate(() => db.projects[0])
  assert.deepEqual(before.versions[0].cfg, original)
  assert.ok(before.versions[0].q.includes(privateNotes[0]))
  await creator.locator('#say').fill('10 秒点亮 12 只萤火虫')
  await action(creator, 'send')
  assert.match(await creator.locator('#err').innerText(), /时间太短/)
  assert.deepEqual(await creator.evaluate(() => db.projects[0]), before)
  await play(creator, original, false)
  const parent = await publish(creator, true, parentFile)
  assert.deepEqual(parent.cfg, original)
  assert.deepEqual(parent.line, [])
  await creator.context().close()

  const editor = await open(parentFile, true)
  assert.deepEqual(await editor.evaluate(() => gift), parent)
  await play(editor, original, true)
  await action(editor, 'remix')
  await editor.locator('#forkidea').fill('把目标改为 8 只萤火虫。' + privateNotes[1])
  await editor.locator('#fork button[type=submit]').click()
  if (await editor.locator('#acceptIdea').isVisible()) await editor.click('#acceptIdea')
  const copy = await editor.evaluate(() => db.projects[0])
  assert.notEqual(copy.id, parent.pid)
  assert.deepEqual(copy.versions[0].cfg, fork)
  assert.ok(copy.versions[0].q.includes(privateNotes[1]))
  await play(editor, fork, true)
  const child = await publish(editor, false, childFile)
  assert.notEqual(child.id, parent.id)
  assert.equal(child.pid, copy.id)
  assert.deepEqual(child.cfg, fork)
  assert.deepEqual(child.line, [{id: parent.id, title: parent.title, v: parent.v, author: parent.author}])
  assert.deepEqual(await editor.evaluate(() => gift.cfg), original)
  await editor.context().close()

  for (const [file, release] of [[parentFile, parent], [childFile, child]]) {
    const player = await open(file, true)
    assert.deepEqual(await player.evaluate(() => JSON.parse(document.querySelector('#gift').textContent)), release)
    assert.equal(await player.locator('[data-a="remix"]').count(), release.allow ? 2 : 0)
    await play(player, release.cfg, true)
    await player.context().close()
  }
  assert.deepEqual(errors, [])
})
