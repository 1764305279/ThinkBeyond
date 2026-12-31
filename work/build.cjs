'use strict'
const fs = require('node:fs')
const path = require('node:path')
const {execFileSync} = require('node:child_process')
const root = path.resolve(__dirname, '..')
const read = file => fs.readFileSync(path.join(__dirname, 'src', file), 'utf8')

function compile(cwd = root) {
  const target = 'wasm32-unknown-unknown'
  const args = ['build', '--locked', '--release', '--target', target,
    '-p', 'weft-wasm', '--message-format=json-render-diagnostics']
  const messages = execFileSync('cargo', args, {
    cwd, stdio: ['ignore', 'pipe', 'inherit'], encoding: 'utf8'
  }).trim().split('\n').map(line => JSON.parse(line))
  const file = messages.find(m => m.reason === 'compiler-artifact' &&
    m.target.name === 'weft_wasm')?.filenames.find(f => f.endsWith('.wasm'))
  if (!file) throw new Error('Cargo did not produce weft_wasm.wasm')
  return fs.readFileSync(file)
}

const fishScripts = ['fish-kitchen.js', 'fish-art.js', 'fish-ui.js']
function build(wasm, solo = false) {
  const bridge = read('bridge.js').replace('/*__WASM__*/', () => wasm.toString('base64'))
  if (solo) {
    const source = [bridge, ...fishScripts.map(read)].join('\n')
    new Function(source)
    return read('fish.html')
      .replace('/*__STYLE__*/', () => read('fish.css'))
      .replace('/*__SOURCE__*/', () => source)
  }
  const art = {}
  for (const k of ['hero', 'sky', 'wood', 'neon', 'sea']) {
    const image = fs.readFileSync(path.join(__dirname, 'art', k + '.webp'))
    art[k] = 'data:image/webp;base64,' + image.toString('base64')
  }
  const engine = new Function(bridge + '\nreturn weft')()
  if (engine.validate(engine.defaults()) !== '') throw new Error('Invalid engine defaults')
  const src = [bridge, ...[...fishScripts, 'core.js', 'platform-art.js', 'platform-ui.js', 'game.js', 'app.js', 'actions.js'].map(read)].join('\n')
  new Function('art', src) // Check all inlined scripts before replacing an existing release.
  return read('index.html')
    .replace('/*__STYLE__*/', () => read('style.css') + read('studio.css') + read('platform.css') + read('fish.css'))
    .replace('/*__ART__*/{}', () => JSON.stringify(art))
    .replace('/*__SOURCE__*/', () => src)
}

module.exports = {compile, build}

if (require.main === module) {
  const out = process.argv[2] || path.join(root, 'outputs', 'ThinkBeyond.html')
  const wasm = compile()
  const html = build(wasm)
  const solo = !process.argv[2] && build(wasm, true)
  const {name,buildFlight} = require('./flight/build.cjs')
  const flight = solo && buildFlight(wasm)
  const overtime = require('./overtime/build.cjs')
  const office = solo && overtime.buildOvertime(wasm)
  const capy = require('./capy/build.cjs')
  const beach = solo && capy.buildCapy(wasm)
  const ski = require('./ski/build.cjs')
  const snow = solo && ski.buildSki(wasm)
  const starfall = require('./starfall/build.cjs')
  const journey = solo && starfall.buildStarfall(wasm)
  fs.mkdirSync(path.dirname(out), {recursive: true})
  fs.writeFileSync(out, html)
  if (solo) {
    fs.writeFileSync(path.join(root, 'outputs', ski.name), snow)
    console.log('Built', ski.name, Buffer.byteLength(snow), 'bytes')
    fs.writeFileSync(path.join(root, 'outputs', starfall.name), journey)
    console.log('Built', starfall.name, Buffer.byteLength(journey), 'bytes')
    fs.writeFileSync(path.join(root, 'outputs', capy.name), beach)
    console.log('Built', capy.name, Buffer.byteLength(beach), 'bytes')
    fs.writeFileSync(path.join(root, 'outputs', overtime.name), office)
    console.log('Built', overtime.name, Buffer.byteLength(office), 'bytes')
    fs.writeFileSync(path.join(root, 'outputs', name), flight)
    console.log('Built', name, Buffer.byteLength(flight), 'bytes')
    fs.writeFileSync(path.join(root, 'outputs', 'ThinkBeyond-Fish.html'), solo)
    console.log('Built ThinkBeyond-Fish.html', Buffer.byteLength(solo), 'bytes')
  }
  console.log('Built', path.basename(out), Buffer.byteLength(html), 'bytes, WASM', wasm.length, 'bytes')
}
