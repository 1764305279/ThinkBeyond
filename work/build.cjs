'use strict'
const fs = require('node:fs')
const path = require('node:path')
const {execFileSync} = require('node:child_process')
const root = path.resolve(__dirname, '..')
const webp = file => 'data:image/webp;base64,' + fs.readFileSync(path.join(__dirname, file), 'base64')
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
  const {outputFiles} = require('esbuild').buildSync({
    absWorkingDir: root, entryPoints: ['work/models/editor.mjs'],
    bundle: true, write: false, format: 'iife', globalName: 'ThinkBeyondModeler',
    minify: true, charset: 'utf8', legalComments: 'inline', banner: {js: '/*!\n' + license + '*/'}
  })
  const script = outputFiles[0].text
  if (/<\/script/i.test(script)) throw new Error('Cannot inline modeling script')
  return script
}

const fishScripts = ['fish-kitchen.js', 'fish-art.js', 'fish-ui.js']
const bubbleScripts = ['bubble-art.js', 'bubble-ui.js']
function mediaLibrary() {
  const entries = [], ids = new Set()
  for (const folder of ['vfx', 'sprites', 'motions', 'actors']) {
    const kind = folder === 'actors' ? 'motions' : folder
    for (const {id, name, tags, pack, frames, cols, fps, pose} of require('./media/' + folder + '/catalog.json')) {
      if (!/^[a-z0-9-]{1,64}$/.test(id) || ids.has(id) ||
          ![frames, cols, fps].every(n => Number.isInteger(n) && n > 0) || frames > 256) {
        throw new Error('Invalid media entry ' + id)
      }
      ids.add(id)
      entries.push({kind, id, name, tags, pack, frames, cols, fps, pose, src: webp('media/' + folder + '/' + id + '.webp')})
    }
  }
  return JSON.stringify(entries).replace(/</g, '\\u003c')
}

function build(wasm, solo = '', modelWasm) {
  const bridge = read('bridge.js').replace('/*__WASM__*/', () => wasm.toString('base64'))
  if (solo) {
    const scripts = solo === 'bubble' ? bubbleScripts : fishScripts
    const source = [bridge, read('catalog.js'), ...scripts.map(read)].join('\n')
    new Function(source)
    return read(solo + '.html')
      .replace('/*__STYLE__*/', () => read(solo + '.css'))
      .replace('/*__SOURCE__*/', () => source)
  }
  const desktop = !!modelWasm
  let startup = read('startup.html')
    .replace('__STARTUP_ERROR__', JSON.stringify('引擎启动失败。请重新加载，或检查当前环境是否支持 WebAssembly。'))
  let startupScript = ''
  // The preview builder supplies only the frozen game engine. Its CSP permits
  // one editor script, so include the failure handler in that same script.
  if (modelWasm == null) {
    startup = startup.replace(/<script type="text\/javascript">([\s\S]*?)<\/script>/, (_, code) => {
      startupScript = code + ';\n'
      return ''
    })
    if (!startupScript) throw new Error('Missing editor startup handler')
  }
  const art = {}
  for (const k of require('./art.cjs')) {
    art[k] = webp('art/' + k + '.webp')
  }
  // The export scaffold removes this entire catalog, including its artwork.
  const offlineGames = require('./standalone.cjs').map(({title, genre, name, cover}) =>
    ({title, genre, name, cover: webp(cover)}))
  const engine = new Function(bridge + '\nreturn weft')()
  if (engine.validate(engine.defaults()) !== '') throw new Error('Invalid engine defaults')
  const catalog = require('./models/catalog.cjs')()
  const models = Object.fromEntries(catalog.map(({file,id,version})=>
    [id+'-v'+version,fs.readFileSync(path.join(__dirname,'models/generated',file),'base64')]))
  const platform = desktop
    ? [read('creation.js'), read('team.js'), read('updates.js'), 'const webUI=null']
    : [read('web.js'), 'const desktopCreation=null, desktopUpdates={button:()=>\'\',actions:{}}']
  const src = [bridge, ...['catalog.js', 'arcade.js', ...fishScripts, ...bubbleScripts, 'scenes.js', 'core.js', 'arcade-art.js', 'reef-art.js', 'spatial.js', 'workshop.js', 'scene-editor.js', 'experience.js', 'platform-art.js', 'platform-ui.js', 'duo.js', 'duo-art.js', 'duo-controls.js', 'duel-art.js', 'duel.js', 'badminton-art.js', 'badminton.js', 'water-art.js', 'media.js', 'game.js', 'detail.js', 'detail-media.js', 'community.js', 'live-preview.js', 'offline-games.js', 'studio.js', 'library.js', 'app.js', 'motif-library.js', 'effects.js', 'effect-library.js', 'guide.js', 'assistant.js', 'service.js', 'desktop.js'].map(read), ...platform, read('pc-home.js'), read('actions.js')].join('\n')
  const editor = startupScript + src + require('./physics/build.cjs').launcher()
  new Function('art', editor) // Check all inlined scripts before replacing an existing release.
  const template = read('index.html')
  return (desktop ? template : template.replace(/^.* data-modeling>.*\n/gm, ''))
    .replace('__STARTUP__', () => startup)
    .replaceAll('__LOGO__', fs.readFileSync(path.join(__dirname, 'art', 'ThinkBeyond.svg')).toString('base64'))
    .replace('/*__STYLE__*/', () => read('style.css') + read('studio.css') + read('live-preview.css') + read('effects.css') + read('motif-library.css') + read('effect-library.css') + read('play.css') + read('service.css') + read('scene-editor.css') + read('fish.css') + read('bubble.css') + read('duel.css') + read('platform.css') + read('duo.css') + read('spatial.css') + read('workshop.css') + (desktop ? read('creation.css') : read('web.css')) + read('detail.css') + read('pc-home.css'))
    .replace('__OFFLINE_GAMES__', () => JSON.stringify(offlineGames))
    .replace('__BUILD_INFO__', () => JSON.stringify(require('./version.cjs').describe()).replace(/</g,'\\u003c'))
    .replace('__KIT_DATA__', () => JSON.stringify({
      example: require('../crates/weft-engine/tests/fixtures/rescue.json'),
      catalog: Object.fromEntries(catalog.map(m=>[m.id+'-v'+m.version,{license:m.license,label:m.label}]))
    }))
    .replace('__MEDIA__', mediaLibrary)
    .replace('__MODELS__', () => JSON.stringify(models))
    .replace('/*__MODEL_STYLE__*/', () => fs.readFileSync(path.join(__dirname, 'models/editor.css'), 'utf8'))
    .replace('/*__MODEL_WASM__*/', () => modelWasm.toString('base64'))
    .replace('/*__MODEL_SCRIPT__*/', bundleModeler)
    .replace('/*__ART__*/{}', () => JSON.stringify(art))
    .replace('/*__SOURCE__*/', () => editor)
}

function ensureModels() {
  const catalog = require('./models/catalog.json')
  const available = catalog.every(({file,sha256}) => {
    const model = path.join(__dirname,'models/generated',file)
    return fs.existsSync(model) && require('node:crypto').createHash('sha256').update(fs.readFileSync(model)).digest('hex')===sha256
  })
  if (!available) execFileSync(process.execPath, [path.join(__dirname, 'models/build.mjs')], {cwd:root, stdio:'inherit'})
}

module.exports = { build, ensureModels }

if (require.main === module) {
  ensureModels()
  const standard = path.join(root, 'outputs', 'ThinkBeyond.html')
  const out = process.argv[2] || standard
  const {wasm, modelWasm} = compile()
  const html = build(wasm)
  const solo = path.relative(standard, path.resolve(out)) === '' && build(wasm, 'fish')
  fs.mkdirSync(path.dirname(out), {recursive: true})
  fs.writeFileSync(out, html)
  const key = fs.readFileSync(path.join(__dirname,'models/generated/key-v1.glb'))
  const preview = read('model.html').replace('/*__BRIDGE__*/', () => read('bridge.js').replace('/*__WASM__*/', () => wasm.toString('base64')))
    .replace('/*__KEY__*/', () => key.toString('base64'))
  fs.writeFileSync(path.join(path.dirname(out),'ThinkBeyond-Key.html'), preview)
  if (solo) {
    require('./build-clients.cjs')(wasm)
    fs.writeFileSync(path.join(root, 'outputs', 'ThinkBeyond-Physics.html'), require('./physics/build.cjs')(wasm))
    fs.writeFileSync(path.join(root, 'desktop/src-tauri/dist/index.html'), build(wasm, '', modelWasm))
    fs.writeFileSync(path.join(root, 'outputs', 'ThinkBeyond-Fish.html'), solo)
    fs.writeFileSync(path.join(root, 'outputs', 'ThinkBeyond-Bubble.html'), build(wasm, 'bubble'))
    for (const game of require('./standalone.cjs')) {
      const page = game.build(wasm)
      fs.writeFileSync(path.join(root, 'outputs', game.name), page)
      console.log('Built', game.name, Buffer.byteLength(page), 'bytes')
    }
    console.log('Built ThinkBeyond-Fish.html', Buffer.byteLength(solo), 'bytes')
  }
  console.log('Built', path.basename(out), Buffer.byteLength(html), 'bytes, WASM', wasm.length, 'bytes')
}
