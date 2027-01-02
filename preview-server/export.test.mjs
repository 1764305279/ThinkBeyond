import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import launchBrowser from '../work/browser.cjs'
import { setup, observe, records, cover, ready, playToWin } from './fixture.mjs'
import { publish } from './publish.mjs'
import { exportRelease } from './export.mjs'
import { packages, sha256 } from './pack.mjs'

test('export public A03 snapshots from verified objects, play from file without a network', async t => {
  const { dir, playerDir, api, current, hash, launch } = await setup(t)
  const out = join(dir, 'exports')
  const options = { dir, playerDir, out }
  const ids = []
  for (const { version } of records) ids.push((await publish(api, version)).releaseId)
  const browser = await launchBrowser()
  t.after(() => browser.close())

  for (const [index, id] of ids.entries()) {
    const { version, archiveHash, manifestHash } = records[index]
    await t.test('deterministic ZIP, proof and offline settlement ' + version, async () => {
      const output = exportRelease(id, options)
      const read = name => readFileSync(join(out, name))
      assert.equal(output.archiveHash, archiveHash)
      assert.equal(output.manifestHash, manifestHash)
      assert.ok(read(output.archive).equals(readFileSync(join(packages, output.archive))))
      const html = read(output.page).toString()
      assert.equal(sha256(html), output.htmlHash)
      const embedded = JSON.parse(html.match(/<script type="application\/json" id="package">([^<]+)<\/script>/)[1])
      assert.deepEqual(Object.keys(embedded).sort(), ['assets', 'engine', 'manifest', 'proof', 'releaseId'])
      assert.equal(embedded.releaseId, id)
      assert.deepEqual(embedded.proof, JSON.parse(read(output.companion)))
      assert.equal(sha256(Buffer.from(embedded.engine, 'base64')), launch.clientBuild)
      assert.equal(sha256(Buffer.from(embedded.manifest, 'base64')), manifestHash)
      assert.deepEqual(Object.keys(embedded.assets), [cover])
      assert.equal(sha256(Buffer.from(embedded.assets[cover], 'base64')), cover)
      for (const forbidden of [ids[1-index], records[1-index].manifestHash, '/api/v1/', '?until=', 'publisher.key',
        'preview-storage', 'manifestUrl', 'uploadId', 'projectId', 'accessToken', 'drafts']) {
        assert.ok(!html.includes(forbidden), 'unexpected private or unrelated metadata')
      }
      const ctx = await browser.newContext({ offline: true, serviceWorkers: 'block' })
      const page = await ctx.newPage()
      const traffic = [], errors = []
      page.on('request', r => { if (/^https?:/.test(r.url())) traffic.push(r.method()) })
      page.on('pageerror', e => errors.push(e.name + ' ' + e.message.slice(0, 90)))
      page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 100)) })
      await observe(page)
      await page.goto(pathToFileURL(join(out, output.page)).href)
      assert.deepEqual(errors, [])
      await ready(page)
      assert.equal(await page.evaluate(() => navigator.onLine), false)
      assert.equal(await page.locator('.channel').textContent(), '离线游玩')
      await playToWin(page, index ? 8 : 12)
      await page.waitForFunction(() => window.liveWorkers === 0)
      assert.deepEqual(await page.evaluate(() => window.states), [
        'Resolving', 'Fetching', 'Verifying', 'Instantiating', 'Ready', 'Running', 'Finished'
      ])
      assert.deepEqual(traffic, [])
      assert.deepEqual(errors, [])
      if (!index) {
        const changed = join(out, 'changed.html')
        writeFileSync(changed, html.replace(embedded.assets[cover], 'AAAA'))
        await page.goto(pathToFileURL(changed).href)
        await page.waitForSelector('#play[data-state="Failed"]', { timeout: 4000 })
        assert.match(await page.locator('#notice').textContent(), /BAD_DIGEST/)
        assert.equal(await page.evaluate(() => window.liveWorkers), 0)
      }
      await ctx.close()
    })
  }
  assert.equal(current(), hash)
  const file = join(dir, 'objects/public', cover)
  writeFileSync(file, 'invalid sample')
  assert.throws(() => exportRelease(ids[0], options), { code: 'BAD_DIGEST' })
  assert.throws(() => exportRelease('r_missing', options), { code: 'RELEASE_UNAVAILABLE' })
})
