'use strict'
const fs = require('node:fs')
const path = require('node:path')
const {execFileSync} = require('node:child_process')
const {createHash} = require('node:crypto')
const root = path.resolve(__dirname, '../..')
const output = path.join(root, 'outputs')
const name = 'ThinkBeyond-Rabbit.html'
const catalog = require('./catalog.json')
const read = file => fs.readFileSync(path.join(__dirname,file),'utf8')

function models() {
  const file = path.join(output,catalog.file)
  if (!fs.existsSync(file) || createHash('sha256').update(fs.readFileSync(file)).digest('hex') !== catalog.sha256) {
    execFileSync(process.execPath, [path.join(__dirname, 'models.mjs')], {cwd:root, stdio:'inherit'})
  }
  return fs.readFileSync(file)
}

function build() {
  const glb = models()
  const artifacts = execFileSync('cargo', ['build','-p','weft-rabbit','--locked','--release',
    '--target','wasm32-unknown-unknown','--message-format=json-render-diagnostics'],
    {cwd:root,stdio:['ignore','pipe','inherit'], encoding:'utf8'}).trim().split('\n').map(JSON.parse)
  const file = artifacts.find(a=>a.target?.name==='weft_rabbit' && a.reason==='compiler-artifact')
    ?.filenames.find(f=>f.endsWith('.wasm'))
  if (!file) throw new Error('Rabbit WASM build failed')
  const script = [read('gpu.js'),read('game.js')].join('\n')
    .replace('__WASM__',()=>fs.readFileSync(file,'base64'))
    .replace('__ASSET__',()=>glb.toString('base64'))
  new Function(script)
  if (/<\/script/i.test(script)) throw new Error('Invalid script terminator')
  return read('index.html').replace('/*STYLE*/',()=>read('style.css')).replace('/*GAME*/',()=>script)
}

module.exports = {name,build}
if (require.main === module) {
  const html=build()
  fs.writeFileSync(path.join(output,name),html)
  console.log('Built',name,Buffer.byteLength(html),'bytes')
}
