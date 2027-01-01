'use strict'
const {before, after, test} = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const {pathToFileURL} = require('node:url')
const launchBrowser = require('./browser.cjs')
const html = path.resolve('outputs/ThinkBeyond.html')
let browser
before(async () => { browser = await launchBrowser() })
after(async () => { await browser?.close() })

async function offline(t, file = html, mobile = false) {
  const page = await browser.newPage({
    locale: 'zh-CN', isMobile: mobile, hasTouch: mobile,
    viewport: mobile ? {width: 375, height: 812} : {width: 1280, height: 800}
  })
  const errors = []
  // Touch dispatch on a loaded Windows runner can outlast a 5 s action timeout.
  page.setDefaultTimeout(15000)
  page.on('pageerror', e => errors.push(e.message.slice(0, 140)))
  page.on('request', req => { if (/^https?:/.test(req.url())) errors.push('external request') })
  t.after(async () => {
    await page.context().close()
    assert.deepEqual(errors, [])
  })
  await launchBrowser.gotoOffline(page, pathToFileURL(file).href)
  return page
}

const action = (p, name, id) => p.locator('[data-a="' + name + '"]' + (id ? '[data-id="' + id + '"]' : '')).first()
const draft = p => p.evaluate(() => newest(project()))

test('home prompts, suggestions, explicit templates and discovery use the same modes', async t => {
  const p = await offline(t)
  await p.click('[data-a=home]')
  await p.fill('#idea', '森林双人闯关，60 秒过两关，5 条命')
  await action(p, 'create').click()
  const two = await draft(p)
  assert.deepEqual([two.theme, two.mode, two.target, two.time, two.lives], ['wood', 'duo', 2, 60, 5])
  await action(p, 'suggest', '0').click()
  await action(p, 'send').click()
  await action(p, 'confirmAssistant').click()
  await action(p, 'suggest', '1').click()
  await action(p, 'send').click()
  await action(p, 'confirmAssistant').click()
  assert.deepEqual(await draft(p), {...two, target: 1, lives: 7})
  await action(p, 'home').click()
  await p.fill('#idea', '在霓虹城市躲机关，避开尖刺和锯轮，60 秒闯 3 关，5 条命。')
  await action(p, 'create').click()
  const traps = await draft(p)
  assert.deepEqual([traps.theme, traps.mode, traps.target], ['neon', 'traps', 3])
  await action(p, 'home').click()
  await action(p, 'rank').click()
  await action(p, 'discover').click()
  await p.fill('#search', '横版跳跃')
  assert.equal(await p.locator('#results .card').count(), 1)
  assert.equal(await p.locator('#results .card').getAttribute('data-id'), 'jump')
  await p.fill('#search', '')
  await action(p, 'filter', 'duo').click()
  assert.equal(await p.locator('#results .card').count(), 1)
  assert.equal(await p.locator('#results .card').getAttribute('data-id'), 'duo')
})

test('covers, template buttons, stage HUD and both sets of controls stay separate', async t => {
  const p = await offline(t)
  for (const width of [320, 375, 390, 430, 568, 760, 761, 860, 1024, 1366]) {
    await p.setViewportSize({width, height: 800})
    const problems = await p.evaluate(async () => {
      const issues = []
      function inspect(which, selector) {
        const boxes = $$(selector).map(node => node.getBoundingClientRect())
        for (const [i, r] of boxes.entries()) {
          if (!r.height || r.left < -1 || r.right > innerWidth + 1) issues.push([which, 'outside', i])
          if (boxes.slice(i + 1).some(b => Math.min(b.right, r.right) > Math.max(b.left, r.left) + 1 &&
            Math.min(b.bottom, r.bottom) > Math.max(b.top, r.top) + 1)) issues.push([which, 'overlap', i])
        }
        if (document.documentElement.scrollWidth > innerWidth + 1) issues.push([which, 'overflow'])
      }
      const shelf = 'rank'
      go(shelf)
      if ($$('.arcadeCard').length !== arcade.length) issues.push([shelf, 'missing cards'])
      inspect(shelf, '.arcadeRow .poster, .useTemplate, .arcadeCard .titleRow strong, .arcadeCard small')
      for (const r of arcade) {
        go('player', r.id)
        $('.playNow').click()
        const board = $('#board')
        while (board.dataset.state === 'loading') await new Promise(requestAnimationFrame)
        game.start()
        if (board.dataset.state !== 'run') issues.push([r.id, 'not running'])
        inspect(r.id, '.hud, .gameControls, .arena, .controlGroup button, .soundToggle')
        actions.template(r.id)
        inspect('studio ' + r.id, '.arena, .gameControls, .controlGroup button, .soundToggle')
      }
      return issues
    })
    assert.deepEqual(problems, [], 'layout at ' + width + 'px ' + JSON.stringify(problems))
  }
})

test('changing mode preserves separate quantities and stages, including historical drafts', async t => {
  const p = await offline(t)
  await p.click('[data-a=home]')
  await p.fill('#idea', '森林里点击12只萤火虫，30秒')
  await action(p, 'create').click()
  await action(p, 'params').click()
  const mode = p.locator('[name=mode]'), target = p.locator('[name=target]'), item = p.locator('[name=item]')
  await mode.selectOption('duo')
  assert.equal(await item.isDisabled(), true)
  assert.equal(await target.inputValue(), '3')
  assert.equal(await target.getAttribute('max'), '3')
  await target.fill('2')
  await mode.selectOption('tap')
  assert.equal(await target.inputValue(), '12')
  assert.equal(await item.isDisabled(), false)
  await mode.selectOption('traps')
  assert.equal(await target.inputValue(), '2')
  assert.equal(await item.isDisabled(), true)
  await mode.selectOption('jump')
  assert.equal(await item.isDisabled(), false)
  await p.fill('[name=time]', '10')
  await p.click('#params button[type=submit]')
  assert.match(await p.innerText('#paramError'), /时间太短/)
  assert.equal((await draft(p)).mode, 'tap')
  await p.fill('[name=time]', '30')
  await p.click('#params button[type=submit]')
  const changed = await draft(p)
  assert.deepEqual([changed.mode, changed.target, changed.item], ['jump', 2, 'light'])
  await p.fill('[name=time]', '10')
  await mode.selectOption('collect')
  assert.equal(await target.inputValue(), '5')
  await action(p, 'chat').click()
  await p.fill('#say', '换成深海，每关收集4颗宝石')
  await action(p, 'send').click()
  assert.match(await p.innerText('#err'), /每关收集/)
  assert.deepEqual(await draft(p), changed)
  await action(p, 'history').click()
  await action(p, 'restore', '1').click()
  assert.match(await p.innerText('#err'), /参数还未应用/)
  assert.deepEqual(await draft(p), changed)
  await action(p, 'params').click()
  await action(p, 'discardParams').click()
  await action(p, 'history').click()
  await action(p, 'restore', '1').click()
  const restored = await draft(p)
  assert.deepEqual([restored.mode, restored.target, restored.item], ['tap', 12, 'light'])
  assert.equal(await p.locator('.platformShell').count(), 0)
})

test('applying a mode without a visible goal never carries stages or strikes into a later game', async t => {
  const p = await offline(t)
  const mode = p.locator('#params [name=mode]')
  const target = p.locator('#params [name=target]')
  for (const [prompt, hidden, next, expected] of [
    ['双人闯关，60 秒过两关', 'bubble', 'memory', 10],
    ['剁鱼，30 秒命中 12 刀', 'avoid', 'snake', 10],
    ['森林里点击 12 只萤火虫，30 秒', 'avoid', 'collect', 12]
  ]) {
    if(await p.locator('.rankPage').count())await action(p,'home').click()
    await p.fill('#idea', prompt)
    await action(p, 'create').click()
    await action(p, 'params').click()
    await mode.selectOption(hidden)
    assert.equal(await target.isDisabled(), true)
    assert.equal(await target.inputValue(), String(expected))
    await p.click('#params button[type=submit]')
    const saved = await draft(p)
    assert.deepEqual([saved.mode, saved.target], [hidden, expected])
    await mode.selectOption(next)
    assert.equal(await target.isDisabled(), false)
    assert.equal(await target.inputValue(), String(expected))
    await p.click('#params button[type=submit]')
    const changed = await draft(p)
    assert.deepEqual([changed.mode, changed.target], [next, expected])
    await action(p, 'home').click()
  }
})

async function freezeClock(p) {
  await p.clock.install({time: new Date('2026-01-01T00:00:00Z')})
  await p.clock.pauseAt(new Date('2026-01-01T00:00:03Z'))
}

// Record short keyboard taps between animation frames as well as held directions.
async function playFirstStage(p, mode) {
  const pair = mode === 'duo'
  const moments = {jump: [224, 928], traps: [288, 1200, 2064], duo: [0, 880]}
  const directions = pair ? ['d', 'ArrowLeft'] : [mode === 'traps' ? 'd' : 'ArrowRight']
  const jumps = pair ? ['w', 'ArrowUp'] : [mode === 'traps' ? 'w' : 'ArrowUp']
  if (!await p.locator('#board[data-state=run]').count()) await action(p, 'run').click()
  await p.locator('#board[data-state=run]').waitFor()
  for (const key of directions) await p.keyboard.down(key)
  let elapsed = 0
  for (const at of moments[mode]) {
    if (at > elapsed) await p.clock.runFor(at - elapsed)
    for (const key of jumps) await p.keyboard.press(key)
    elapsed = at
  }
  await p.clock.runFor((pair ? 1664 : 3104) - elapsed)
  for (const key of directions) await p.keyboard.up(key)
}

test('keyboard play unlocks all three second stages, restart and pause release held keys', async t => {
  const p = await offline(t)
  await freezeClock(p)
  for (const mode of ['jump', 'traps', 'duo']) {
    if(await p.locator('.pcCreate').count())await p.click('[data-a=catalog]')
    await action(p, 'play', mode).click()
    await p.click('.playNow')
    await p.waitForSelector('[data-state=run]')
    const hp = await p.innerText('#life')
    await playFirstStage(p, mode)
    assert.equal(await p.innerText('#score'), '第 2/3 关', mode)
    assert.equal(await p.innerText('#life'), hp)
    await action(p, 'restart').click()
    assert.equal(await p.innerText('#score'), '第 1/3 关')
    await p.keyboard.down('d')
    await p.keyboard.press('Space')
    assert.match(await p.innerText('.result'), /已暂停/)
    assert.equal(await p.locator('.pressed').count(), 0)
    const time = await p.innerText('#time')
    await p.clock.runFor(1500)
    assert.equal(await p.innerText('#time'), time)
    await p.keyboard.up('d')
    await p.keyboard.press('Space')
    await p.clock.runFor(1500)
    assert.notEqual(await p.innerText('#time'), time)
    assert.equal(await p.innerText('#life'), hp)
    await action(p, 'back').click()
  }
})

test('four real touch points can move and jump independently, open the bridge and meet', async t => {
  const p = await offline(t, html, true)
  const cdp = await p.context().newCDPSession(p)
  await freezeClock(p)
  await action(p, 'play', 'duo').tap()
  await p.tap('.playNow')
  const points = await p.evaluate(() => ['1-right', '2-left', '1-up', '2-up'].map((k, i) => {
    const box = document.querySelector('[data-control="' + k + '"]').getBoundingClientRect()
    return {id: i + 1, x: box.x + box.width / 2, y: box.y + box.height / 2}
  }))
  const touch = (type, touchPoints = []) => cdp.send('Input.dispatchTouchEvent', {type, touchPoints})
  const directions = points.slice(0, 2)
  await touch('touchStart', points)
  assert.equal(await p.locator('.pressed').count(), 4)
  await p.clock.runFor(96)
  await touch('touchEnd')
  await touch('touchStart', directions)
  await p.clock.runFor(784)
  assert.equal(await p.innerText('#task'), '一起进门')
  await touch('touchStart', points)
  await p.clock.runFor(96)
  await touch('touchEnd')
  await touch('touchStart', directions)
  await p.clock.runFor(750)
  await touch('touchCancel')
  assert.equal(await p.locator('.pressed').count(), 0)
  assert.equal(await p.innerText('#score'), '第 2/3 关')
  assert.equal(await p.innerText('#life'), '6')
  assert.equal(await p.innerText('#task'), '开关 0/2')
  await p.tap('.soundToggle')
  assert.equal(await p.getAttribute('.soundToggle', 'aria-pressed'), 'false')
  assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem(playerKey)).muted), true)
  await p.evaluate(() => window.dispatchEvent(new Event('blur')))
  assert.match(await p.innerText('.result'), /已暂停/)
})

test('mobile fullscreen keeps all six controls and exit within reach in landscape and portrait', async t => {
  const p = await offline(t, html, true)
  // Resizing must test the running controls, even when a host frame stalls.
  await freezeClock(p)
  await action(p, 'play', 'duo').tap()
  await p.tap('.playNow')
  await p.locator('#board[data-state=run]').waitFor()
  for (const dock of ['tr','bl']) {
    await p.evaluate(dock => game.setDesign({...platformDesign,dock}), dock)
    await p.tap('.boardBar [data-a=full]')
    await p.locator('#playWindow[open] .exitGame').waitFor()
    if (dock === 'bl') await action(p, 'run').tap()
    await p.locator('#playWindow [data-state=run]').waitFor()
    for (const [width, height] of [[568, 320], [812, 375], [320, 568], [390, 844]]) {
      await p.setViewportSize({width, height})
      const fit = await p.evaluate(() => {
        const board = document.querySelector('.arena').getBoundingClientRect()
        const buttons = [...document.querySelectorAll('.controlDeck button,.gameControls button')]
        return buttons.length === 10 && Math.abs(board.width - board.height * 16 / 9) < 1 &&
          board.top >= 0 && board.height > 100 && buttons.every(b => {
            const r = b.getBoundingClientRect()
            return (r.top >= board.bottom - 1 || r.bottom <= board.top + 1) &&
              r.top >= 0 && r.bottom <= innerHeight + 1 && r.left >= 0 && r.right <= innerWidth + 1 &&
              b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
          })
      })
      assert.ok(fit, [width, height, dock].join('/'))
    }
    await p.tap('.exitGame')
    await p.locator('.exitGame').waitFor({state: 'hidden'})
    assert.equal(await p.locator('.inlineGame #board').getAttribute('data-state'), 'pause')
    assert.match(await p.innerText('.result'), /已暂停/)
  }
  await p.tap('.playNow')
  assert.equal(await p.locator('#board').count(), 0)
  assert.ok(await p.locator('.gallery').isVisible())
})

test('all three built-in games can be exported directly, reopened offline and remixed', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'thinkbeyond-templates-'))
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}))
  const p = await offline(t)
  for (const mode of ['jump', 'traps', 'duo']) {
    if(await p.locator('.pcCreate').count())await p.click('[data-a=catalog]')
    await action(p, 'play', mode).click()
    const downloading = p.waitForEvent('download')
    await action(p, 'export', mode).click()
    const file = path.join(dir, mode + '.html')
    await (await downloading).saveAs(file)
    const guest = await offline(t, file, true)
    assert.deepEqual(await guest.evaluate(() => [gift.cfg.mode, gift.cfg.target, gift.author, gift.allow]),
      [mode, 3, '思无界', true])
    await action(guest, 'run').tap()
    await action(guest, 'pause').tap()
    await action(guest, 'remix').tap()
    await guest.tap('#fork button[type=submit]')
    assert.equal((await draft(guest)).mode, mode)
    assert.equal(await guest.evaluate(() => project().line[0].id), mode)
    await action(p, 'back').click()
  }
  assert.equal(await p.evaluate(() => db.projects.length + db.releases.length), 0)
})

// Publish a Chinese draft, then export both editions and play them in fresh offline contexts.
async function verifyPlatformRemix(t, mode, title, edit, patch) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'thinkbeyond-' + mode + '-'))
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}))
  async function save(p, name) {
    const file = path.join(dir, name + '.html')
    const download = p.waitForEvent('download')
    await action(p, 'export').click()
    await (await download).saveAs(file)
    assert.ok(!fs.readFileSync(file, 'utf8').includes(edit))
    return file
  }
  const author = await offline(t)
  await action(author, 'ideas').click()
  await author.locator('.samples').getByRole('button', {name: title, exact: true}).click()
  assert.equal(await author.evaluate(() => db.projects.length), 0)
  const prompt = await author.inputValue('#idea')
  assert.match(prompt, /3 关/)
  await author.fill('#idea', prompt.replace('3 关', '2 关'))
  await action(author, 'create').click()
  const accept = author.getByRole('button', {name: '仅用已覆盖部分创建', exact: true})
  if (await accept.isVisible()) {
    assert.equal(await author.evaluate(() => db.projects.length), 0)
    assert.match(await author.innerText('#dialog'), /闯 2 关/)
    await accept.click()
  }
  const cfg = await draft(author)
  assert.deepEqual([cfg.mode, cfg.target], [mode, 2])
  await freezeClock(author)
  await playFirstStage(author, mode)
  assert.equal(await author.innerText('#score'), '第 2/2 关')
  await action(author, 'pause').click()
  const source = await publish(author, true)
  assert.equal(source.title, title)
  const original = await save(author, 'original')
  const guest = await offline(t, original)
  await action(guest, 'remix').click()
  await guest.fill('#forkidea', edit)
  await guest.click('#fork button[type=submit]')
  assert.deepEqual(await draft(guest), {...cfg, ...patch})
  await freezeClock(guest)
  await playFirstStage(guest, mode)
  assert.match(await guest.innerText('.result'), /挑战成功/)
  const remix = await publish(guest, false)
  assert.deepEqual(remix.line, [{id: source.id, title, v: source.v, author: source.author}])
  const child = await save(guest, 'remix')
  for (const [file, release] of [[original, source], [child, remix]]) {
    const p = await offline(t, file, file === child)
    assert.deepEqual(await p.evaluate(() => gift), release)
    assert.equal(await p.evaluate(() => navigator.onLine), false)
    assert.equal(await p.locator('[data-a=remix]').count() > 0, release.allow)
    assert.equal(await p.innerText('#time'), release.cfg.time + 's')
    assert.equal(await p.innerText('#life'), String(release.cfg.lives))
    if (mode === 'jump') assert.equal(await p.innerText('#task'), file === child ? '宝石 0/3' : '星星 0/3')
    await freezeClock(p)
    await playFirstStage(p, mode)
    if (file === child) assert.match(await p.innerText('.result'), /挑战成功/)
    else assert.equal(await p.innerText('#score'), '第 2/2 关')
  }
  assert.deepEqual(await author.evaluate(() => db.releases[0]), source)
}

test('风铃云阶 keeps stage count and collectibles separate in offline releases', t =>
  verifyPlatformRemix(t, 'jump', '风铃云阶', '只玩一关，收集宝石', {target: 1, item: 'gem'}))

test('霓虹险轨 keeps lives and stage count separate in offline releases', t =>
  verifyPlatformRemix(t, 'traps', '霓虹险轨', '只玩一关，改成两条命', {target: 1, lives: 2}))

test('双灯渡桥 keeps the shared deadline and stage count separate in offline releases', t =>
  verifyPlatformRemix(t, 'duo', '双灯渡桥', '只玩一关，限时35秒', {target: 1, time: 35}))

async function publish(p, allow) {
  await action(p, 'publish').click()
  await p.locator('[name=allow]').setChecked(allow)
  await p.check('[name=confirm]')
  await p.click('#publishForm button[type=submit]')
  return p.evaluate(() => db.releases[0])
}

test('a shared co-op version remains playable after an offline one-stage remix and reissue', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'thinkbeyond-platform-'))
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}))
  const p = await offline(t)
  if(await p.locator('.pcCreate').count())await p.click('[data-a=catalog]')
  await action(p, 'template', 'duo').click()
  assert.equal((await draft(p)).mode, 'duo')
  const privateEdit = '草稿备注甲，限时80秒'
  await p.fill('#say', privateEdit)
  await action(p, 'send').click()
  await action(p, 'confirmAssistant').click()
  assert.equal((await draft(p)).time, 80)
  await action(p, 'run').click()
  await action(p, 'pause').click()
  await action(p, 'publish').click()
  await action(p, 'tryRevision').click()
  await p.keyboard.down('d')
  await p.waitForFunction(() => playtested.has(project().versions[0]))
  await p.keyboard.up('d')
  await action(p, 'pause').click()
  const original = await publish(p, true)
  const downloading = p.waitForEvent('download')
  await action(p, 'export').click()
  const file = path.join(dir, 'duo.html')
  await (await downloading).saveAs(file)
  assert.ok(!fs.readFileSync(file, 'utf8').includes(privateEdit))
  const guest = await offline(t, file)
  assert.equal(await guest.innerText('#score'), '第 1/3 关')
  assert.equal(await guest.evaluate(() => db.projects.length), 0)
  await action(guest, 'remix').click()
  await action(guest, 'forkHint', '0').click()
  await guest.click('#fork button[type=submit]')
  assert.equal((await draft(guest)).target, 1)
  await freezeClock(guest)
  await playFirstStage(guest, 'duo')
  assert.match(await guest.innerText('.result'), /挑战成功！.*已通过 1 \/ 1 关/s)
  const remix = await publish(guest, false)
  assert.deepEqual(remix.cfg, {...original.cfg, target: 1})
  assert.deepEqual(remix.line, [{id: original.id, title: original.title, v: 1, author: original.author}])
  assert.notEqual(remix.pid, original.pid)
  await action(guest, 'play', remix.id).click()
  assert.equal(await guest.locator('[data-a=remix]').count(), 0)
  await action(guest, 'play', original.id).click()
  assert.equal(await guest.innerText('#score'), '第 1/3 关')
  assert.deepEqual(await guest.evaluate(() => gift), original)
  assert.deepEqual(await p.evaluate(() => db.releases[0]), original)
})
