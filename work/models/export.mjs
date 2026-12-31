import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync} from 'node:fs'
import {dirname, join, resolve} from 'node:path'
import {Box3, REVISION, Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import assert from 'node:assert/strict'
import {buildModel} from './assets.mjs'
import {newProject, harborProject, validateProject} from './project.mjs'

// GLTFExporter reads its binary blobs asynchronously through the browser API.
globalThis.FileReader ??= class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer()
    this.onloadend()
  }
}

const root = resolve(import.meta.dirname, '../..')
const output = resolve(process.argv[2] || join(root, 'outputs/models'))
const input = process.argv[3]
const project = input === '--harbor' ? harborProject() : input ? JSON.parse(readFileSync(input, 'utf8')) : newProject()
const problem = validateProject(project)
if (problem) throw new Error(problem)

// Commit the manifest last and preserve unrelated files in a custom destination.
function publish(directory, files) {
  mkdirSync(output, {recursive: true})
  const replaced = []
  try {
    for (const file of files) {
      const dest = join(output, file)
      const previous = join(directory, file + '.previous')
      if (existsSync(dest)) copyFileSync(dest, previous)
      renameSync(join(directory, file), dest)
      replaced.push({dest, previous})
    }
  } catch (error) {
    for (const {dest, previous} of replaced.reverse()) {
      if (existsSync(previous)) renameSync(previous, dest)
      else rmSync(dest)
    }
    throw error
  }
}

mkdirSync(dirname(output), {recursive: true})
const stage = mkdtempSync(join(dirname(output), '.thinkbeyond-models-'))
try {
  const assets = []
  for (const id of ['character', 'scene']) {
    const {buffer, size, ids, triangles} = await buildModel(id, project.character, project.scene)
    const file = id + '.glb'
    const path = join(stage, file)
    writeFileSync(path, new Uint8Array(buffer))
    // The in-memory export has already been compared vertex by vertex with the source.
    // Check the exact file that will be handed to the native previewer and published.
    const bytes = readFileSync(path)
    assert.deepEqual(bytes, Buffer.from(buffer))
    const {scene} = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '')
    assert.deepEqual(scene.children.map(node => node.name), ids)
    assert.deepEqual(new Box3().setFromObject(scene).getSize(new Vector3()).toArray(), size)
    const sha256 = createHash('sha256').update(bytes).digest('hex')
    assets.push({id, file, version: sha256.slice(0, 16), sha256, bytes: bytes.length, size, triangles, nodes: ids})
  }
  const files = assets.map(asset => asset.file)
  execFileSync('cargo', ['run', '--locked', '-p', 'weft-model', '--example', 'verify', '--',
    ...files.map(file => join(stage, file))], {cwd: root, stdio: 'inherit'})

  const manifest = {
    format: 'ThinkBeyondAssets', version: 1, generator: 'Three.js r' + REVISION,
    source: ['shapes', 'coast', 'harbor', 'assets', 'project', 'export'].map(file => 'work/models/' + file + '.mjs'),
    rights: '思无界项目原创模型，使用和分发须遵循项目授权。',
    coordinates: {units: 'm', handedness: 'right', up: '+Y', front: '+Z', sizeOrder: 'XYZ'},
    project: 'model.json', assets
  }
  writeFileSync(join(stage, manifest.project), JSON.stringify(project, null, 2) + '\n')
  writeFileSync(join(stage, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n')
  publish(stage, [...files, manifest.project, 'manifest.json'])
  console.log('思无界建模文件已导出至', output)
} finally {
  rmSync(stage, {recursive: true, force: true})
}
