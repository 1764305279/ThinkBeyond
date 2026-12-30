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

function buildTurtle(wasm) {
  const turtle = file => fs.readFileSync(path.join(__dirname, 'turtle', file), 'utf8')
  const bridge = read('bridge.js').replace('/*__WASM__*/', () => wasm.toString('base64'))
  const scripts = ['cast', 'beach', 'draw', 'game']
  const source = Object.fromEntries(scripts.map(name => [name, turtle(name + '.js')]))
  new Function([bridge, ...Object.values(source)].join('\n'))
  return turtle('index.html').replace('/*__STYLE__*/', () => turtle('style.css'))
    .replace('/*__BRIDGE__*/', () => bridge)
    .replace(/\/\*__(CAST|BEACH|DRAW|GAME)__\*\//g, (_, name) => source[name.toLowerCase()])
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
  for (const k of ['hero', 'sky', 'wood', 'neon', 'sea', 'classic-snake', 'classic-bricks', 'classic-memory', 'classic-mole', 'classic-fish']) {
    const image = fs.readFileSync(path.join(__dirname, 'art', k + '.webp'))
    art[k] = 'data:image/webp;base64,' + image.toString('base64')
  }
  const engine = new Function(bridge + '\nreturn weft')()
  if (engine.validate(engine.defaults()) !== '') throw new Error('Invalid engine defaults')
  const models = Object.fromEntries(require('./models/catalog.json').map(({file,id,version})=>
    [id+'-v'+version,fs.readFileSync(path.join(__dirname,'models/generated',file),'base64')]))
  const src = [bridge, ...['catalog.js', 'arcade.js', ...fishScripts, 'scenes.js', 'core.js', 'arcade-art.js', 'reef-art.js', 'spatial.js', 'scene-editor.js', 'experience.js', 'platform-art.js', 'platform-ui.js', 'game.js', 'app.js', 'service.js', 'desktop.js', 'updates.js', 'actions.js'].map(read)].join('\n')
  new Function('art', src) // Check all inlined scripts before replacing an existing release.
  return read('index.html')
    .replace('__LOGO__', () => fs.readFileSync(path.join(__dirname, 'art', 'ThinkBeyond.svg')).toString('base64'))
    .replace('/*__STYLE__*/', () => read('style.css') + read('studio.css') + read('play.css') + read('service.css') + read('scene-editor.css') + read('fish.css') + read('platform.css') + read('spatial.css'))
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
  const solo = path.relative(standard, path.resolve(out)) === '' && build(wasm, true)
  fs.mkdirSync(path.dirname(out), {recursive: true})
  fs.writeFileSync(out, html)
  const key = fs.readFileSync(path.join(__dirname,'models/generated/key-v1.glb'))
  const preview = read('model.html').replace('/*__BRIDGE__*/', () => read('bridge.js').replace('/*__WASM__*/', () => wasm.toString('base64')))
    .replace('/*__KEY__*/', () => key.toString('base64'))
  fs.writeFileSync(path.join(path.dirname(out),'ThinkBeyond-Key.html'), preview)
  if (solo) {
    const turtle = buildTurtle(wasm)
    fs.writeFileSync(path.join(root, 'outputs', 'ThinkBeyond-Turtle.html'), turtle)
    console.log('Built ThinkBeyond-Turtle.html', Buffer.byteLength(turtle), 'bytes')
    fs.writeFileSync(path.join(root, 'outputs', 'ThinkBeyond-Fish.html'), solo)
    console.log('Built ThinkBeyond-Fish.html', Buffer.byteLength(solo), 'bytes')
  }
  console.log('Built', path.basename(out), Buffer.byteLength(html), 'bytes, WASM', wasm.length, 'bytes')
}
