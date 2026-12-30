import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync} from 'node:fs'
import {dirname, join, resolve} from 'node:path'
import {REVISION} from 'three'
import {buildModel, defaultCharacter, defaultScene} from './assets.mjs'
import {validateProject} from './project.mjs'

// GLTFExporter reads its binary blobs asynchronously through the browser API.
globalThis.FileReader ??= class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer()
    this.onloadend()
  }
}

const root = resolve(import.meta.dirname, '../..')
const output = resolve(process.argv[2] || join(root, 'outputs/models'))
const project = process.argv[3] ? JSON.parse(readFileSync(process.argv[3], 'utf8')) : {
  format: 'ThinkBeyondModel', version: 1, character: defaultCharacter, scene: defaultScene
}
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
    const bytes = Buffer.from(buffer)
    const file = id + '.glb'
    writeFileSync(join(stage, file), bytes)
    const sha256 = createHash('sha256').update(bytes).digest('hex')
    assets.push({id, file, version: sha256.slice(0, 16), sha256, size, triangles, nodes: ids})
  }
  const files = assets.map(asset => asset.file)
  execFileSync('cargo', ['run', '--locked', '-p', 'weft-model', '--example', 'verify', '--',
    ...files.map(file => join(stage, file))], {cwd: root, stdio: 'inherit'})

  const manifest = {
    format: 'ThinkBeyondAssets', version: 1, generator: 'Three.js r' + REVISION,
    source: ['work/models/shapes.mjs', 'work/models/assets.mjs', 'work/models/project.mjs', 'work/models/export.mjs'],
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
