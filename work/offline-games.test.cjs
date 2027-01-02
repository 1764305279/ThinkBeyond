'use strict'
const assert = require('node:assert/strict')
const {test} = require('node:test')
const path = require('node:path')
const fs = require('node:fs')
const {pathToFileURL} = require('node:url')
const launch = require('./browser.cjs')
const games = require('./standalone.cjs')

async function openLibrary(page, links) {
  // A desktop viewport can replace the mobile home with the creation workspace.
  if (await page.locator('.pcCreate').isVisible()) await page.click('[data-a=catalog]')
  await links.nth(games.length - 1).waitFor({state: 'visible'})
}

async function coverLayout(page, links) {
  // Switching between mobile and desktop can replace the list while images decode.
  for (let attempt = 0; attempt < 3; attempt++) {
    await openLibrary(page, links)
    const ready = await links.evaluateAll(async cards => {
      if (!cards.length) return null
      await Promise.all(cards.map(card => card.querySelector('img').decode()))
      if (cards.some(card => !card.isConnected)) return null
      return cards.map(card => {
        const img = card.querySelector('img')
        const box = img.getBoundingClientRect()
        return img.naturalWidth === 768 && img.naturalHeight === 432 &&
          box.width > 120 && Math.abs(box.width * 9/16 - box.height) < 1 &&
          box.left >= 0 && box.right <= innerWidth && card.scrollWidth <= card.clientWidth + 1
      })
    })
    if (ready !== null) return ready
  }
  assert.fail('Offline game cards kept being replaced during image decoding')
}

test('bundled games open offline and close without leaving the library', async () => {
  const browser = await launch()
  try {
    // The desktop home opens the creation workspace. Enter the library before
    // resizing so the responsive home switch cannot replace the cards mid-check.
    const page = await browser.newPage({viewport:{width:1440,height:844},hasTouch:true})
    await page.context().setOffline(true)
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    const root = path.resolve(__dirname,'../outputs')
    const home = pathToFileURL(path.join(root,'ThinkBeyond.html')).href
    await page.goto(home)
    const links = page.locator('.offlineList a')
    await openLibrary(page, links)
    assert.equal(await links.count(), games.length)
    assert.equal(new Set(games.map(g => g.name)).size, games.length)
    const covers = games.map(game => 'data:image/webp;base64,' +
      fs.readFileSync(path.join(__dirname,game.cover),'base64'))
    assert.equal(new Set(covers).size, games.length)
    assert.equal(await page.evaluate(() => !!shell.querySelector('#offlineGames')), false)
    for (const width of [1440, 768, 320, 390]) {
      await page.setViewportSize({width, height:844})
      // Let the resize event and the resulting render finish before choosing the view.
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
      const ready = await coverLayout(page, links)
      assert.deepEqual(ready, games.map(() => true), 'cover layout at ' + width)
    }
    // Also exercise direct entry from the phone home at the final viewport.
    await page.reload()
    await openLibrary(page, links)
    assert.equal(await links.count(), games.length)
    for (const [i, game] of games.entries()) {
      const link = links.nth(i)
      assert.equal(await link.getAttribute('href'), './' + game.name)
      assert.equal(await link.locator('strong').textContent(), game.title)
      assert.equal(await link.locator('small').textContent(), game.genre)
      const image = link.locator('img')
      assert.ok(await image.evaluate((img, src) => img.src === src, covers[i]), game.title)
      assert.ok(fs.statSync(path.join(root, game.name)).size > 0)
      await image.tap()
      const frame = page.frameLocator('dialog.offlinePlayer iframe')
      // Fullscreen games can use only fixed-position elements, leaving body at zero height.
      await frame.locator('canvas:visible, button:visible, [role="button"]:visible').first().waitFor()
      assert.ok(await page.locator('.offlinePlayer iframe').isVisible(), game.name)
      assert.ok(page.frames().some(f => f.url().endsWith('/' + encodeURIComponent(game.name))))
      // A busy software-rendered iframe can delay dispatch even after the button is stable.
      await page.getByRole('button', {name:'返回游戏库'}).tap({timeout:90000})
      await page.locator('.offlinePlayer').waitFor({state:'detached'})
      assert.equal(page.url(),home)
      assert.ok(await link.evaluate(a => a === document.activeElement), game.title)
    }
    assert.deepEqual(errors, [])
  } finally {
    await browser.close()
  }
})
