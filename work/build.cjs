'use strict'
const fs = require('node:fs')
const path = require('node:path')
const {execFileSync} = require('node:child_process')
const root = path.resolve(__dirname, '..')
const read = file => fs.readFileSync(path.join(__dirname, 'src', file), 'utf8')

function compile() {
  const target = 'wasm32-unknown-unknown'
  const args = ['build', '--locked', '--release', '--target', target,
    '-p', 'weft-wasm', '--message-format=json-render-diagnostics']
  const messages = execFileSync('cargo', args, {
    cwd: root, stdio: ['ignore', 'pipe', 'inherit'], encoding: 'utf8'
  }).trim().split('\n').map(line => JSON.parse(line))
  const file = messages.find(m => m.reason === 'compiler-artifact' &&
    m.target.name === 'weft_wasm')?.filenames.find(f => f.endsWith('.wasm'))
  if (!file) throw new Error('Cargo did not produce weft_wasm.wasm')
  return fs.readFileSync(file)
}

function build(wasm) {
  const art = {}
  for (const k of ['hero', 'sky', 'wood', 'neon', 'sea']) {
    const image = fs.readFileSync(path.join(__dirname, 'art', k + '.webp'))
    art[k] = 'data:image/webp;base64,' + image.toString('base64')
  }
  const bridge = read('bridge.js').replace('/*__WASM__*/', () => wasm.toString('base64'))
  const engine = new Function(bridge + '\nreturn weft')()
  if (engine.validate(engine.defaults()) !== '') throw new Error('Invalid engine defaults')
  const src = [bridge, ...['core.js', 'game.js', 'app.js', 'actions.js'].map(read)].join('\n')
  new Function('art', src) // Check all inlined scripts before replacing an existing release.
  return read('index.html')
    .replace('/*__STYLE__*/', () => read('style.css') + read('studio.css'))
    .replace('/*__ART__*/{}', () => JSON.stringify(art))
    .replace('/*__SOURCE__*/', () => src)
}

function buildDive(wasm) {
  const dive = file => fs.readFileSync(path.join(__dirname, 'dive', file), 'utf8')
  const bridge = read('bridge.js').replace('/*__WASM__*/', () => wasm.toString('base64'))
  const src = [bridge, ...['sprites.js', 'sea.js', 'title.js', 'icons.js', 'game.js'].map(dive)].join('\n')
  new Function(src)
  return dive('index.html')
    .replace('/*__STYLE__*/', () => dive('style.css'))
    .replace('/*__SOURCE__*/', () => src)
}

if (require.main === module) {
  const out = process.argv[2] || path.join(root, 'outputs', 'ThinkBeyond.html')
  const wasm = compile()
  const html = build(wasm)
  fs.mkdirSync(path.dirname(out), {recursive: true})
  if (!process.argv[2]) {
    const game = buildDive(wasm)
    fs.writeFileSync(path.join(root, 'outputs', 'ThinkBeyond-Dive.html'), game)
    console.log('Built ThinkBeyond-Dive.html', Buffer.byteLength(game), 'bytes')
  }
  fs.writeFileSync(out, html)
  console.log('Built', path.basename(out), Buffer.byteLength(html), 'bytes, WASM', wasm.length, 'bytes')
}
