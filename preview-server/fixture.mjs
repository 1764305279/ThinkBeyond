import assert from 'node:assert/strict'
import { join } from 'node:path'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { profile } from '../work/src/cloud-protocol.mjs'
import { build, provision, snapshot } from './build.mjs'
import { client } from './publish.mjs'
import { root, packages } from './pack.mjs'
import { serve } from './main.mjs'

const records = JSON.parse(readFileSync(join(packages, 'hashes.json')))
const cover = '010b81fcb392e3417627cb57436580a749c566edf88575c09be102c4be9006d3'
const dbName = 'thinkbeyond-cloud-v1'

async function setup(t) {
  const dir = mkdtempSync(join(root, 'dist/preview-test-'))
  t.after(() => rmSync(dir, { force: true, recursive: true }))
  const keys = provision(dir), playerDir = join(dir, 'web')
  const hash = build(playerDir, keys)
  const preview = await serve({ dir, port: 0, playerDir })
  const { server, origin, engineHash } = preview
  t.after(() => { server.closeAllConnections(); server.close() })
  const api = client(dir, origin)
  const launch = { ...profile, clientBuild: engineHash }
  return { dir, playerDir, api, origin, keys, launch, hash, current: () => snapshot(playerDir, keys).hash }
}

async function ready(page) {
  await page.waitForSelector('#play[data-state="Ready"], #play[data-state="Failed"]', { timeout: 8000 })
  assert.equal(await page.locator('#notice').textContent(), '')
  assert.ok(await page.locator('#action').isVisible())
}

async function playToWin(page, target) {
  assert.equal(await page.evaluate(() => window.score), '0 / ' + target)
  await page.locator('#action').click()
  await page.waitForSelector('#play[data-state="Running"]')
  // Click actual Rust-generated sprite centers through the canvas input adapter.
  await page.waitForFunction(() => {
    if (document.querySelector('#play').dataset.state !== 'Running') return true
    const canvas = document.querySelector('canvas')
    const rect = canvas.getBoundingClientRect()
    for (const [op, id, x, y] of window.commands) {
      if (op !== 'sprite' || id === 'bad') continue
      canvas.dispatchEvent(new PointerEvent('pointerdown', {
        pointerId: 1, clientX: rect.left + x * rect.width / 960, clientY: rect.top + y * rect.height / 540
      }))
    }
    return false
  }, null, { polling: 70, timeout: 25000 })
  assert.equal(await page.locator('#status').textContent(), '挑战成功')
  assert.equal(await page.evaluate(() => window.score), target + ' / ' + target)
}

async function observe(page) {
  await page.addInitScript(() => {
    window.states = []
    window.liveWorkers = 0
    window.Worker = class extends Worker {
      constructor(...args) {
        super(...args)
        window.liveWorkers++
        this.addEventListener('message', ({ data }) => {
          if (!data.body?.frame) return
          window.commands = data.body.frame
          window.score = window.commands.find(cmd => cmd[0] === 'text')?.[1]
        })
      }
      terminate() { window.liveWorkers--; super.terminate() }
    }
    new MutationObserver(records => {
      for (const record of records) {
        window.states.push(record.target.dataset.state)
      }
    }).observe(document, { subtree: true, attributes: true, attributeFilter: ['data-state'] })
  })
}

export { setup, records, cover, dbName, ready, playToWin, observe }
