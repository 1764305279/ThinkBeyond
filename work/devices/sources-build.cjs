'use strict'
const fs = require('node:fs')
const path = require('node:path')
const {execFileSync} = require('node:child_process')
const Zip = require('jszip')
const games = require('./sources.cjs')
const {compile} = require('../build.cjs')
const root = path.resolve(__dirname, '../..')

// Read committed source only. Never depend on a developer's working trees,
// existing output files, or the current tip of another branch.
async function prepare([id, revision, dir]) {
  const base = path.join(root, 'work/tmp/devices', revision)
  const paths = ['work/' + dir]
  if (dir !== 'shrine') paths.push('Cargo.toml', 'Cargo.lock', 'crates', 'work/src/bridge.js')
  if (id === 'Turtle') paths.push('work/models/catalog.json','desktop/src-tauri/Cargo.toml','desktop/src-tauri/src/main.rs')
  const archive = execFileSync('git', ['archive', '--format=zip', revision, '--', ...paths],
    {cwd:root, maxBuffer:16*1024*1024})
  const source = await Zip.loadAsync(archive, {checkCRC32:true})
  for (const file of Object.values(source.files)) {
    if (file.dir) continue
    const dest = path.resolve(base, file.name)
    if (!dest.startsWith(base + path.sep)) throw Error('Invalid source path')
    const bytes = await file.async('nodebuffer')
    if (fs.existsSync(dest) && bytes.equals(fs.readFileSync(dest))) continue
    fs.mkdirSync(path.dirname(dest), {recursive:true})
    fs.writeFileSync(dest, bytes)
  }
  return base
}

function standalone(id, folder, wasm) {
  const read = file => fs.readFileSync(path.join(folder, file), 'utf8')
  const bridge = read('../src/bridge.js').replace('/*__WASM__*/', () => wasm.toString('base64'))
  if (id === 'Turtle') {
    return read('index.html').replace('/*__STYLE__*/', () => read('style.css'))
      .replace('/*__BRIDGE__*/', () => bridge)
      .replace(/\/\*__(CAST|BEACH|DRAW|GAME)__\*\//g, (_, name) => read(name.toLowerCase()+'.js'))
  }
  const bubble = id === 'Bubble'
  const names = bubble ? ['bubble-art','bubble-ui'] : ['sprites','sea','title','icons','game']
  const scripts = [bridge, ...names.map(name => read(name+'.js'))].join('\n')
  new Function(scripts)
  return read(bubble ? 'bubble.html' : 'index.html')
    .replace('/*__STYLE__*/', () => read(bubble ? 'bubble.css' : 'style.css'))
    .replace('/*__SOURCE__*/', () => scripts)
}

async function buildSources(out, adapt) {
  fs.mkdirSync(out, {recursive:true})
  for (const spec of games) {
    const [id, , dir, fn] = spec
    const base = await prepare(spec)
    const folder = path.join(base, 'work', dir)
    const wasm = dir === 'shrine' ? undefined : compile(base)
    let html
    if (fn || id === 'Snack') {
      const builder = require(path.join(folder,'build.cjs'))
      html = fn ? builder[fn](wasm) : builder(wasm)
    } else html = standalone(id, folder, wasm)
    fs.writeFileSync(path.join(out, 'ThinkBeyond-'+id+'.html'), adapt(id, html))
    console.log('Built', id)
  }
}

module.exports = {buildSources,prepare}
