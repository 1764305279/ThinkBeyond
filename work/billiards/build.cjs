'use strict'
const {execFileSync} = require('node:child_process')
const {mkdirSync, readFileSync, writeFileSync} = require('node:fs')
const {dirname, join, resolve} = require('node:path')
const {gzipSync} = require('node:zlib')

const root = resolve(__dirname, '../..')
const assets = join(root, 'outputs/billiards')
const read = file => readFileSync(join(__dirname, file), 'utf8')
const pack = bytes => gzipSync(bytes, {level: 9}).toString('base64')

function compile() {
  const args = ['build', '--release', '--locked', '-p', 'weft-billiards',
    '--target', 'wasm32-unknown-unknown', '--message-format=json-render-diagnostics']
  const messages = execFileSync('cargo', args, {
    cwd: root, stdio: ['ignore', 'pipe', 'inherit'], encoding: 'utf8'
  }).trim().split('\n').map(line => JSON.parse(line))
  const file = messages.find(m => m.reason === 'compiler-artifact' &&
    m.target.name === 'weft_billiards')?.filenames.find(f => f.endsWith('.wasm'))
  if (!file) throw new Error('Cargo did not produce weft_billiards.wasm')
  return readFileSync(file)
}

// Exercise the actual Rust model loader before shipping the self-contained file.
// GPU compilation and drawing are covered by the offline browser tests.
function verify(binary, club) {
  const gpu = {pipeline() {}, upload() {}, begin() {}, draw() {}}
  const wasm = new WebAssembly.Instance(new WebAssembly.Module(binary), {gpu}).exports
  const ptr = wasm.prepare(club.length)
  if (!ptr) throw new Error('Invalid club.glb size')
  new Uint8Array(wasm.memory.buffer, ptr, club.length).set(club)
  if (!wasm.load()) throw new Error('Rust rejected club.glb')
}

function build() {
  const binary = compile()
  execFileSync(process.execPath, [join(__dirname, 'models.mjs'), assets, '--build'],
    {cwd: root, stdio: 'inherit'})
  const club = readFileSync(join(assets, 'club.glb'))
  verify(binary, club)

  const gpu = read('gpu.js').replace('/*WASM*/', () => pack(binary)).replace('/*CLUB*/', () => pack(club))
  const app = read('app.js')
  new Function(gpu + '\n' + app)
  const template = read('index.html')
  for (const slot of ['/*STYLE*/', '/*GPU*/', '/*APP*/']) {
    if (!template.includes(slot)) throw new Error('Missing template slot ' + slot)
  }
  const html = template.replace('/*STYLE*/', () => read('style.css'))
    .replace('/*GPU*/', () => gpu)
    .replace('/*APP*/', () => app)
  const out = process.argv[2] || join(root, 'outputs/ThinkBeyond-Billiards.html')
  mkdirSync(dirname(out), {recursive: true})
  writeFileSync(out, html)
  console.log('Built', out, Buffer.byteLength(html), 'bytes')
}

if (require.main === module) build()
