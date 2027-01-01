import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {copyFile, mkdtemp, readFile, rm, writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {Box3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {buildModel, hairStyles, hatStyles} from './assets.mjs'
import {newProject, harborProject, validateProject, maxObjects} from './project.mjs'

globalThis.FileReader ??= class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer()
    this.onloadend()
  }
}

test('a changed floor recipe cannot replace a registered GLB before verification', async t => {
  const dir = await mkdtemp(new URL('./verify-', import.meta.url))
  t.after(() => rm(dir, {recursive:true, force:true}))
  for (const file of ['build.mjs','materials.mjs','catalog.json']) {
    await copyFile(new URL(file, import.meta.url), join(dir,file))
  }
  const build = () => spawnSync(process.execPath, ['build.mjs'], {cwd:dir,encoding:'utf8'})
  assert.equal(build().status, 0)
  const model = join(dir,'generated','floor-v2.glb')
  const before = await readFile(model)
  const recipe = join(dir,'materials.mjs')
  const source = await readFile(recipe,'utf8')
  await writeFile(recipe,source.replace('tint:0xe1eef5','tint:0xffffff'))
  const rejected = build()
  assert.notEqual(rejected.status, 0)
  assert.ok(rejected.stderr.includes('Unexpected GLB revision'))
  assert.ok(before.equals(await readFile(model)), 'rejected bake replaced the old floor')
})

test('versioned projects reject malformed or ambiguous instances without sharing state', () => {
  assert.equal(validateProject(newProject()), '')
  for (const mutate of [
    p => { p.version++ },
    p => { p.character.hair = 'constructor' },
    p => { p.character.coat = 'red' },
    p => { p.character.height = NaN },
    p => { p.scene.objects[0].id = 'ground' },
    p => { p.scene.objects[1].id = 'hero-1' },
    p => { p.scene.objects[0].x = 4 },
    p => { p.scene.objects[0].type = 'unknown' },
    p => { p.scene.surface = 'unknown' },
    p => { p.scene.objects.length = maxObjects + 1 }
  ]) {
    const draft = newProject()
    mutate(draft)
    assert.ok(validateProject(draft))
    assert.equal(validateProject(newProject()), '')
  }
})

test('harbor templates are independent and deck contact follows a rotated and scaled pier', async () => {
  const {character, scene} = harborProject()
  assert.equal(validateProject(harborProject()), '')
  assert.equal(Object.hasOwn(newProject().scene, 'surface'), false)
  const hero = scene.objects.find(obj => obj.type === 'hero')
  const dock = scene.objects.find(obj => obj.type === 'pier')
  const feet = async () => {
    const {buffer} = await buildModel('scene', character, scene)
    const loaded = await new GLTFLoader().parseAsync(buffer, '')
    return new Box3().setFromObject(loaded.scene.getObjectByName(hero.id)).min.y
  }
  assert.ok(Math.abs(await feet() - .2) < 1e-6)
  dock.yaw = 90
  dock.scale = 1.5
  hero.x = dock.x + 1.6
  assert.ok(Math.abs(await feet() - .3) < 1e-6)
  dock.yaw = 0
  assert.ok(Math.abs(await feet()) < 1e-6)
  assert.notEqual(harborProject().scene.objects[0].x, hero.x)
})

test('feet stay grounded and headwear is included in height at both size limits', async () => {
  for (const hair of Object.keys(hairStyles)) for (const hat of Object.keys(hatStyles)) {
    for (const height of [1.2, 2.2]) {
      const character = {...newProject().character, hair, hat, height, head: height === 1.2 ? 1.2 : .8}
      const {buffer, triangles} = await buildModel('character', character)
      const {scene} = await new GLTFLoader().parseAsync(buffer, '')
      const bounds = new Box3().setFromObject(scene)
      assert.ok(Math.abs(bounds.min.y) < 1e-6 && Math.abs(bounds.max.y - height) < 1e-6)
      assert.ok(triangles > 0 && triangles * maxObjects + 3000 <= 128000)
    }
  }
})

test('scene exports are reproducible and keep separate named objects', async () => {
  const {character, scene} = newProject()
  const first = await buildModel('scene', character, scene)
  assert.deepEqual(first.ids, ['ground', ...scene.objects.map(obj => obj.id)])
  assert.deepEqual((await buildModel('scene', character, scene)).buffer, first.buffer)
  scene.objects.push(scene.objects[0])
  await assert.rejects(buildModel('scene', character, scene), /编号重复/)
})
