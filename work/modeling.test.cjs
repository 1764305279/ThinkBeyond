'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const {readFile} = require('node:fs/promises')
const {resolve} = require('node:path')
const {pathToFileURL} = require('node:url')
const launchBrowser = require('./browser.cjs')

const url = pathToFileURL(resolve('outputs/ThinkBeyond.html')).href
const command = name => '#modeling [data-cmd=' + name + ']'
const ready = page => page.waitForSelector(command('export') + ':enabled')
const project = page => page.evaluate(() => JSON.parse(localStorage.getItem('ThinkBeyond.model.v1')))

async function openEditor(t, options = {}) {
  const browser = await launchBrowser()
  t.after(() => browser.close())
  const context = await browser.newContext({locale:'zh-CN', ...options})
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  t.after(() => assert.deepEqual(errors, []))
  await page.context().setOffline(true)
  page.setDefaultTimeout(8000)
  await page.goto(url)
  assert.equal(await page.evaluate(() => typeof window.ThinkBeyondModeler), 'undefined')
  await page.click('[data-a=modeling]')
  await ready(page)
  return page
}

async function download(page, action) {
  const [file] = await Promise.all([page.waitForEvent('download'), action()])
  return readFile(await file.path())
}

async function exportModel(page) {
  const {GLTFLoader} = await import('three/addons/loaders/GLTFLoader.js')
  const bytes = await download(page, () => page.click(command('export')))
  const {scene, parser} = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '')
  assert.equal(parser.json.buffers.length, 1)
  assert.equal(parser.json.buffers[0].uri, undefined)
  return scene
}

test('offline GLBs preserve the edited character in the scene and keep independent object IDs', async t => {
  const {Box3} = await import('three')
  const page = await openEditor(t)
  await page.selectOption('#modeling [name=hair]', 'braid')
  await page.fill('#modeling [name=height]', '1.93')
  await page.fill('#modeling [name=coat]', '#752ea9')
  await ready(page)
  const character = await exportModel(page)
  assert.deepEqual(character.children.map(node => node.name), ['character'])
  const bounds = new Box3().setFromObject(character)
  assert.ok(Math.abs(bounds.max.y - bounds.min.y - 1.93) < 0.001)

  await page.click('[data-kind=scene]')
  await ready(page)
  await page.click('[data-add=beacon]')
  await ready(page)
  const selection = page.locator('#modeling [name=object]')
  const beacon = await selection.inputValue()
  await selection.selectOption('tree-1')
  await selection.selectOption(beacon)
  await page.fill('#modeling [name=yaw]', '73')
  await ready(page)
  const saved = await project(page)
  assert.equal(saved.character.coat, '#752ea9')
  assert.equal(saved.character.hair, 'braid')
  const object = saved.scene.objects.find(item => item.id === beacon)
  assert.equal(object.type, 'beacon')
  assert.equal(object.yaw, 73)
  const scene = await exportModel(page)
  assert.deepEqual(scene.children.map(node => node.name), ['ground', ...saved.scene.objects.map(item => item.id)])
  const hero = scene.getObjectByName('hero-1')
  assert.deepEqual(hero.geometry.attributes.color.array, character.children[0].geometry.attributes.color.array)
  assert.ok(Math.abs(new Box3().setFromObject(hero).max.y - 1.93) < 0.001)

  await page.click(command('delete'))
  await ready(page)
  assert.ok(!(await project(page)).scene.objects.some(item => item.id === beacon))
  await page.click(command('undo'))
  await ready(page)
  assert.deepEqual(await project(page), saved)
  await page.click(command('redo'))
  await ready(page)
  assert.ok(!(await project(page)).scene.objects.some(item => item.id === beacon))
  await page.click(command('clearScene'))
  await ready(page)
  assert.deepEqual((await exportModel(page)).children.map(node => node.name), ['ground'])
  await page.click('[data-add=hero]')
  await ready(page)
  assert.deepEqual((await project(page)).scene.objects.map(obj => [obj.type, obj.x, obj.z]), [['hero', 0, 0]])
})

test('saved projects reopen offline, invalid imports preserve edits and 2D exports omit modeling resources', async t => {
  const page = await openEditor(t)
  const hair = page.locator('#modeling [name=hair]')
  await hair.selectOption('bob')
  await ready(page)
  const bytes = await download(page, () => page.click(command('save')))
  const saved = JSON.parse(bytes)
  assert.equal(saved.character.hair, 'bob')
  await hair.selectOption('none')
  await ready(page)
  const prior = await project(page)
  const input = page.locator('#modeling input[type=file]')
  const invalid = structuredClone(saved)
  invalid.scene.objects[1].id = invalid.scene.objects[0].id
  await input.setInputFiles({name:'invalid.json', mimeType:'application/json', buffer:Buffer.from(JSON.stringify(invalid))})
  await page.locator('#notice, #modeling [role=alert]').filter({hasText:'物件'}).first().waitFor()
  assert.deepEqual(await project(page), prior)
  assert.equal(await hair.inputValue(), 'none')
  await input.setInputFiles({name:'model.json', mimeType:'application/json', buffer:bytes})
  await page.waitForSelector('#modeling [name=hair] option[value=bob]:checked', {state:'attached'})
  await ready(page)
  assert.deepEqual(await project(page), saved)
  await page.reload()
  await page.click('[data-a=modeling]')
  await ready(page)
  assert.equal(await hair.inputValue(), 'bob')
  const gift = await download(page, () => page.evaluate(() => exportGame(lookup('wood'))))
  assert.doesNotMatch(gift.toString(), /<(?:script|style)\b[^>]*data-modeling|GLTFExporter/)
  const player = await page.context().newPage()
  await player.setContent(gift.toString())
  assert.equal(await player.locator('[data-a=modeling], #modelScript, #modelWasm, [data-modeling]').count(), 0)
  await player.close()
})

test('a viewport drag moves the visible object and a single undo restores the whole gesture', async t => {
  const page = await openEditor(t)
  const {newProject} = await import('./models/project.mjs')
  const data = newProject()
  const chest = data.scene.objects.find(item => item.type === 'chest')
  data.scene.objects = [{...chest, x:0, z:0}]
  await page.locator('#modeling input[type=file]').setInputFiles({
    name:'one.json', mimeType:'application/json', buffer:Buffer.from(JSON.stringify(data))
  })
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('ThinkBeyond.model.v1'))?.scene.objects.length === 1)
  await page.click('[data-kind=scene]')
  await ready(page)
  await page.click(command('top'))
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => resolve())))
  const rect = await page.locator('canvas[data-preview]').boundingBox()
  const x = rect.x + rect.width / 2, y = rect.y + rect.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 48, y + 30, {steps:5})
  await page.mouse.up()
  await ready(page)
  const [moved] = (await project(page)).scene.objects
  assert.equal(moved.id, chest.id)
  assert.ok(moved.x > 0 && moved.z > 0)
  await page.keyboard.press('Control+z')
  await ready(page)
  assert.deepEqual(await project(page), data)
})

test('a dense scene stays editable and exportable at maximum zoom', async t => {
  const page = await openEditor(t, {viewport:{width:1280, height:900}})
  const {newProject, maxObjects} = await import('./models/project.mjs')
  const data = newProject()
  const house = data.scene.objects.find(item => item.type === 'house')
  data.scene.objects = Array.from({length:maxObjects}, (_, i) => ({
    ...house, id:'house-' + (i + 1), scale:1.6, yaw:i * 5,
    x:(i % 6 - 2.5) * 1.05, z:(Math.floor(i / 6) - 2.5) * 1.05
  }))
  await page.locator('#modeling input[type=file]').setInputFiles({
    name:'village.json', mimeType:'application/json', buffer:Buffer.from(JSON.stringify(data))
  })
  await page.waitForFunction(count => JSON.parse(localStorage.getItem('ThinkBeyond.model.v1'))?.scene.objects.length === count, maxObjects)
  await page.click('[data-kind=scene]')
  await ready(page)
  await page.click(command('top'))
  await page.evaluate(() => {
    const closer = document.querySelector('#modeling [data-cmd=closer]')
    for (let i = 0; i < 12; i++) closer.click()
  })
  await page.fill('#modeling [name=scale]', '1.51')
  await ready(page)
  assert.equal(await page.textContent('#modeling [data-zoom]'), '200%')
  const scene = await exportModel(page)
  assert.equal(scene.children.length, maxObjects + 1)
  assert.equal((await project(page)).scene.objects[0].scale, 1.51)
})

test('touch users can switch editors and add a model without horizontal scrolling', async t => {
  const page = await openEditor(t, {hasTouch:true, isMobile:true, viewport:{width:360, height:740}})
  async function checkPreview(kind) {
    await ready(page)
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), kind)
    const canvas = page.locator('#modeling canvas[data-preview]')
    const rect = await canvas.boundingBox()
    assert.ok(rect.width > 100 && rect.height > 100 && rect.x >= 0 && rect.x + rect.width <= 361, kind)
    assert.ok(await canvas.evaluate(c => c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some(v => v)))
  }
  await page.tap('[data-kind=scene]')
  await ready(page)
  await page.tap('[data-add=beacon]')
  await checkPreview('scene')
  assert.ok((await project(page)).scene.objects.some(item => item.type === 'beacon'))
  await page.tap('[data-kind=character]')
  await checkPreview('character')
})
