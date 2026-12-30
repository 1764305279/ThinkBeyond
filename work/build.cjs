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

const fishScripts = ['fish-kitchen.js', 'fish-art.js', 'fish-ui.js']
const bubbleScripts = ['bubble-art.js', 'bubble-ui.js']
function build(wasm, solo = '', shrine = null) {
  const bridge = read('bridge.js').replace('/*__WASM__*/', () => wasm.toString('base64'))
  if (solo) {
    const scripts = solo === 'bubble' ? bubbleScripts : fishScripts
    const source = [bridge, ...scripts.map(read)].join('\n')
    new Function(source)
    return read(solo + '.html')
      .replace('/*__STYLE__*/', () => read(solo + '.css'))
      .replace('/*__SOURCE__*/', () => source)
  }
  const art = {}
  for (const k of ['hero', 'sky', 'wood', 'neon', 'sea']) {
    const image = fs.readFileSync(path.join(__dirname, 'art', k + '.webp'))
    art[k] = 'data:image/webp;base64,' + image.toString('base64')
  }
  const engine = new Function(bridge + '\nreturn weft')()
  if (engine.validate(engine.defaults()) !== '') throw new Error('Invalid engine defaults')
  const src = [bridge, ...[...fishScripts, ...bubbleScripts, 'core.js', 'scenes.js', 'scene-editor.js', 'experience.js', 'platform-art.js', 'platform-ui.js', 'game.js', 'app.js', 'service.js', 'desktop.js', 'actions.js'].map(read)].join('\n')
  new Function('art', src) // Check all inlined scripts before replacing an existing release.
  return read('index.html')
    .replace('/*SHRINE*/', () => JSON.stringify(shrine).replaceAll('<','\\u003c'))
    .replace('__LOGO__', () => fs.readFileSync(path.join(__dirname, 'art', 'ThinkBeyond.svg')).toString('base64'))
    .replace('/*__STYLE__*/', () => read('style.css') + read('studio.css') + read('play.css') + read('service.css') + read('scene-editor.css') + read('platform.css') + read('fish.css') + read('bubble.css'))
    .replace('/*__ART__*/{}', () => JSON.stringify(art))
    .replace('/*__SOURCE__*/', () => src)
}

if (require.main === module) {
  const out = process.argv[2] || path.join(root, 'outputs', 'ThinkBeyond.html')
  const wasm = compile()
  const shrine = require('./shrine/build.cjs').write(path.dirname(out))
  const html = build(wasm, '', shrine)
  const games = process.argv[2] ? [] : ['Fish','Bubble'].map(name => [name, build(wasm, name.toLowerCase())])
  fs.mkdirSync(path.dirname(out), {recursive: true})
  fs.writeFileSync(out, html)
  for (const [name, solo] of games) {
    const file = 'ThinkBeyond-' + name + '.html'
    fs.writeFileSync(path.join(root, 'outputs', file), solo)
    console.log('Built', file, Buffer.byteLength(solo), 'bytes')
  }
  console.log('Built', path.basename(out), Buffer.byteLength(html), 'bytes, WASM', wasm.length, 'bytes')
}
