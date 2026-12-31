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

// Generate original GLBs and cover frames once. A 2D session never decodes a pack.
async function quests(engine) {
  const dir = path.join(root, 'outputs', 'quests')
  execFileSync(process.execPath, [path.join(__dirname, 'models/quests.mjs'), dir, '--build'], {cwd: root, stdio: 'inherit'})
  const {assets} = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'))
  const tags = []
  for (const {file, id} of assets) {
    const bytes = fs.readFileSync(path.join(dir, file))
    const {cfg} = engine.decodeSpatial(id === 'ruins1' ? '3D 密室' : '3D 灯塔')
    if (!cfg || cfg.pack !== id) throw new Error('Unexpected game pack ' + id)
    const session = engine.newGame(cfg)
    try {
      session.loadAsset(bytes)
      const raw = {width: 640, height: 360, channels: 4}
      const pixels = Buffer.from(session.pixels(raw.width, raw.height, true))
      const image = await require('sharp')(pixels, {raw}).webp({quality: 93}).toBuffer()
      tags.push('<script type="application/octet-stream" data-spatial="' + id +
        '" data-cover="data:image/webp;base64,' + image.toString('base64') + '">' + bytes.toString('base64') + '</script>')
    } finally { session.free() }
  }
  return tags.join('\n')
}

async function build(wasm) {
  const art = {}
  for (const k of ['hero', 'sky', 'wood', 'neon', 'sea']) {
    const image = fs.readFileSync(path.join(__dirname, 'art', k + '.webp'))
    art[k] = 'data:image/webp;base64,' + image.toString('base64')
  }
  const bridge = read('bridge.js').replace('/*__WASM__*/', () => wasm.toString('base64'))
  const engine = new Function(bridge + '\nreturn weft')()
  if (engine.validate(engine.defaults()) !== '') throw new Error('Invalid engine defaults')
  const packs = await quests(engine)
  const src = [bridge, ...['core.js', 'scenes.js', 'scene-editor.js', 'experience.js', 'duel-art.js', 'duel.js', 'spatial.js', 'spatial-editor.js', 'game.js', 'app.js', 'service.js', 'desktop.js', 'actions.js'].map(read)].join('\n')
  new Function('art', src) // Check all inlined scripts before replacing an existing release.
  return read('index.html')
    .replace('<!--__QUESTS__-->', () => packs)
    .replace('__LOGO__', () => fs.readFileSync(path.join(__dirname, 'art', 'ThinkBeyond.svg')).toString('base64'))
    .replace('/*__STYLE__*/', () => read('style.css') + read('studio.css') + read('play.css') + read('duel.css') + read('service.css') + read('scene-editor.css') + read('spatial.css'))
    .replace('/*__ART__*/{}', () => JSON.stringify(art))
    .replace('/*__SOURCE__*/', () => src)
}

async function main() {
  const out = process.argv[2] || path.join(root, 'outputs', 'ThinkBeyond.html')
  const wasm = compile()
  const html = await build(wasm)
  fs.mkdirSync(path.dirname(out), {recursive: true})
  fs.writeFileSync(out, html)
  console.log('Built', path.basename(out), Buffer.byteLength(html), 'bytes, WASM', wasm.length, 'bytes')
}

if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1 })
