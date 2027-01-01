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
function build(wasm, solo = '') {
  const bridge = read('bridge.js').replace('/*__WASM__*/', () => wasm.toString('base64'))
  if (solo) {
    const scripts = solo === 'bubble' ? bubbleScripts : fishScripts
    const source = [bridge, read('catalog.js'), ...scripts.map(read)].join('\n')
    new Function(source)
    return read(solo + '.html')
      .replace('/*__STYLE__*/', () => read(solo + '.css'))
      .replace('/*__SOURCE__*/', () => source)
  }
  const art = {}
  for (const k of ['hero', 'sky', 'wood', 'neon', 'sea', 'hellas', 'modern', 'palace', 'ink', 'orbit', 'egypt', 'aurora', 'gothic',
    'classic-snake', 'classic-bricks', 'classic-memory', 'classic-mole', 'classic-fish']) {
    art[k] = webp('art/' + k + '.webp')
  }
  // The export scaffold removes this entire catalog, including its artwork.
  const offlineGames = require('./standalone.cjs').map(({title, genre, name, cover}) =>
    ({title, genre, name, cover: webp(cover)}))
  const engine = new Function(bridge + '\nreturn weft')()
  if (engine.validate(engine.defaults()) !== '') throw new Error('Invalid engine defaults')
  const models = Object.fromEntries(require('./models/catalog.json').map(({file,id,version})=>
    [id+'-v'+version,fs.readFileSync(path.join(__dirname,'models/generated',file),'base64')]))
  const src = [bridge, ...['catalog.js', 'arcade.js', ...fishScripts, ...bubbleScripts, 'scenes.js', 'core.js', 'arcade-art.js', 'reef-art.js', 'spatial.js', 'workshop.js', 'scene-editor.js', 'experience.js', 'platform-art.js', 'platform-ui.js', 'duo.js', 'duo-art.js', 'duo-controls.js', 'duel-art.js', 'duel.js', 'badminton-art.js', 'badminton.js', 'water-art.js', 'game.js', 'detail.js', 'detail-media.js', 'community.js', 'live-preview.js', 'offline-games.js', 'studio.js', 'library.js', 'app.js', 'effects.js', 'creation.js', 'assistant.js', 'service.js', 'desktop.js', 'team.js', 'updates.js', 'actions.js'].map(read)].join('\n')
  new Function('art', src) // Check all inlined scripts before replacing an existing release.
  return read('index.html')
    .replace('__STARTUP__', () => read('startup.html')
      .replace('__STARTUP_ERROR__', JSON.stringify('引擎启动失败。请重新加载，或检查当前环境是否支持 WebAssembly。')))
    .replaceAll('__LOGO__', fs.readFileSync(path.join(__dirname, 'art', 'ThinkBeyond.svg')).toString('base64'))
    .replace('/*__STYLE__*/', () => read('style.css') + read('studio.css') + read('live-preview.css') + read('effects.css') + read('play.css') + read('service.css') + read('scene-editor.css') + read('fish.css') + read('bubble.css') + read('duel.css') + read('platform.css') + read('duo.css') + read('spatial.css') + read('workshop.css') + read('creation.css') + read('detail.css'))
    .replace('__OFFLINE_GAMES__', () => JSON.stringify(offlineGames))
    .replace('__BUILD_INFO__', () => JSON.stringify(require('./version.cjs').describe()).replace(/</g,'\\u003c'))
    .replace('__KIT_DATA__', () => JSON.stringify({
      example: require('../crates/weft-engine/tests/fixtures/rescue.json'),
      catalog: Object.fromEntries(require('./models/catalog.json').map(m=>[m.id+'-v'+m.version,{license:m.license}]))
    }))
    .replace('__MODELS__', () => JSON.stringify(models))
    .replace('/*__ART__*/{}', () => JSON.stringify(art))
    .replace('/*__SOURCE__*/', () => src)
}

if (require.main === module) {
  const catalog = require('./models/catalog.json')
  const available = catalog.every(({file,sha256}) => {
    const model = path.join(__dirname,'models/generated',file)
    return fs.existsSync(model) && require('node:crypto').createHash('sha256').update(fs.readFileSync(model)).digest('hex')===sha256
  })
  if (!available) execFileSync(process.execPath, [path.join(__dirname, 'models/build.mjs')], {cwd:root, stdio:'inherit'})
  const standard = path.join(root, 'outputs', 'ThinkBeyond.html')
  const out = process.argv[2] || standard
  const wasm = compile()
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
