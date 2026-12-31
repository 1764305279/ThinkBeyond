'use strict'
const assert = require('node:assert/strict')
const {test} = require('node:test')
const path = require('node:path')
const fs = require('node:fs')
const {pathToFileURL} = require('node:url')
const launch = require('./browser.cjs')
const games = require('./standalone.cjs')

test('bundled games open offline and close without leaving the library', async () => {
  const browser = await launch()
  try {
    const page = await browser.newPage({viewport:{width:390,height:844},hasTouch:true})
    await page.context().setOffline(true)
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    const root = path.resolve(__dirname,'../outputs')
    const home = pathToFileURL(path.join(root,'ThinkBeyond.html')).href
    await page.goto(home)
    const links = page.locator('.offlineList a')
    await links.first().waitFor()
    assert.equal(await links.count(), games.length)
    assert.equal(new Set(games.map(g => g.name)).size, games.length)
    for (const [i, game] of games.entries()) {
      const link = links.nth(i)
      assert.equal(await link.getAttribute('href'), './' + game.name)
      assert.ok(fs.statSync(path.join(root, game.name)).size > 0)
      await link.tap()
      const frame = page.frameLocator('dialog.offlinePlayer iframe')
      // Fullscreen games can use only fixed-position elements, leaving body at zero height.
      await frame.locator('canvas:visible, button:visible, [role="button"]:visible').first().waitFor()
      assert.ok(await page.locator('.offlinePlayer iframe').isVisible(), game.name)
      assert.ok(page.frames().some(f => f.url().endsWith('/' + encodeURIComponent(game.name))))
      // A busy software-rendered iframe can delay dispatch even after the button is stable.
      await page.getByRole('button', {name:'返回游戏库'}).tap({timeout:90000})
      await page.locator('.offlinePlayer').waitFor({state:'detached'})
      assert.equal(page.url(),home)
    }
    assert.deepEqual(errors, [])
  } finally {
    await browser.close()
  }
})
