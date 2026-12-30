'use strict'
const fs = require('node:fs')
const path = require('node:path')
const {execFileSync} = require('node:child_process')
const esbuild = require('esbuild')
const root = path.resolve(__dirname, '..')
const read = file => fs.readFileSync(path.join(__dirname, 'src', file), 'utf8')

function compile() {
  const target = 'wasm32-unknown-unknown'
  const args = ['build', '--locked', '--release', '--target', target,
    '-p', 'weft-wasm', '-p', 'weft-model', '--message-format=json-render-diagnostics']
  const messages = execFileSync('cargo', args, {
    cwd: root, stdio: ['ignore', 'pipe', 'inherit'], encoding: 'utf8'
  }).trim().split('\n').map(line => JSON.parse(line))
  function artifact(name) {
    const file = messages.find(m => m.reason === 'compiler-artifact' &&
      m.target.name === name)?.filenames.find(f => f.endsWith('.wasm'))
    if (!file) throw new Error('Cargo did not produce ' + name + '.wasm')
    return fs.readFileSync(file)
  }
  return {wasm: artifact('weft_wasm'), modelWasm: artifact('weft_model')}
}

function bundleModeler() {
  const license = fs.readFileSync(path.join(root, 'node_modules/three/LICENSE'), 'utf8')
  const {outputFiles} = esbuild.buildSync({
    absWorkingDir: root, entryPoints: ['work/models/editor.mjs'],
    bundle: true, write: false, format: 'iife', globalName: 'ThinkBeyondModeler',
    minify: true, charset: 'utf8', legalComments: 'inline', banner: {js: '/*!\n' + license + '*/'}
  })
  const script = outputFiles[0].text
  if (/<\/script/i.test(script)) throw new Error('Cannot inline modeling script')
  return script
}

function build(wasm, modelWasm) {
  const art = {}
  for (const k of ['hero', 'sky', 'wood', 'neon', 'sea']) {
    const image = fs.readFileSync(path.join(__dirname, 'art', k + '.webp'))
    art[k] = 'data:image/webp;base64,' + image.toString('base64')
  }
  const bridge = read('bridge.js').replace('/*__WASM__*/', () => wasm.toString('base64'))
  const engine = new Function(bridge + '\nreturn weft')()
  if (engine.validate(engine.defaults()) !== '') throw new Error('Invalid engine defaults')
  const src = [bridge, ...['core.js', 'scenes.js', 'scene-editor.js', 'experience.js', 'game.js', 'app.js', 'service.js', 'desktop.js', 'actions.js'].map(read)].join('\n')
  new Function('art', src) // Check all inlined scripts before replacing an existing release.
  return read('index.html')
    .replace('__LOGO__', () => fs.readFileSync(path.join(__dirname, 'art', 'ThinkBeyond.svg')).toString('base64'))
    .replace('/*__STYLE__*/', () => read('style.css') + read('studio.css') + read('play.css') + read('service.css') + read('scene-editor.css'))
    .replace('/*__ART__*/{}', () => JSON.stringify(art))
    .replace('/*__SOURCE__*/', () => src)
    .replace('/*__MODEL_STYLE__*/', () => fs.readFileSync(path.join(__dirname, 'models/editor.css'), 'utf8'))
    .replace('/*__MODEL_WASM__*/', () => modelWasm.toString('base64'))
    .replace('/*__MODEL_SCRIPT__*/', bundleModeler)
}

if (require.main === module) {
  const out = process.argv[2] || path.join(root, 'outputs', 'ThinkBeyond.html')
  const {wasm, modelWasm} = compile()
  const html = build(wasm, modelWasm)
  fs.mkdirSync(path.dirname(out), {recursive: true})
  fs.writeFileSync(out, html)
  console.log('Built', path.basename(out), Buffer.byteLength(html), 'bytes, WASM', wasm.length, 'bytes, model WASM', modelWasm.length, 'bytes')
}
