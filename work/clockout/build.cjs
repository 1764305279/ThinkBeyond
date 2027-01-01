'use strict'
const fs=require('node:fs')
const path=require('node:path')
const {execFileSync}=require('node:child_process')
const {createHash}=require('node:crypto')
const name='ThinkBeyond-Clockout.html'
const cwd=path.resolve(__dirname,'../..')
const read=f=>fs.readFileSync(path.join(__dirname,f),'utf8')
const catalog=require('./catalog.json')
function build(){
  const file=path.join(cwd,'outputs',catalog.file)
  if(!fs.existsSync(file)||createHash('sha256').update(fs.readFileSync(file)).digest('hex')!==catalog.sha256){
    execFileSync(process.execPath,[path.join(__dirname,'models.mjs')],{cwd,stdio:'inherit'})
  }
  const lines=execFileSync('cargo',['build','--locked','--release','-p','weft-clockout',
    '--target','wasm32-unknown-unknown','--message-format=json-render-diagnostics'],
    {cwd,encoding:'utf8',stdio:['ignore','pipe','inherit']}).trim().split('\n').map(JSON.parse)
  const wasm=lines.find(m=>m.target?.name==='weft_clockout'&&m.reason==='compiler-artifact')?.filenames.find(f=>f.endsWith('.wasm'))
  if(!wasm)throw new Error('Missing clockout WASM')
  // Reuse the existing generic WebGL2 command host, no Three.js in the release.
  const source=['../rabbit/gpu.js','art.js','ui.js'].map(read).join('\n')
    .replace('__WASM__',()=>fs.readFileSync(wasm,'base64')).replace('__GLB__',()=>fs.readFileSync(file,'base64'))
  new Function(source)
  if(/<\/script/i.test(source))throw new Error('Inline script terminator')
  return read('index.html').replace('/*CSS*/',()=>read('style.css')).replace('/*SOURCE*/',()=>source)
}
module.exports={name,build}
if(require.main===module){
  const html=build()
  fs.writeFileSync(path.join(cwd,'outputs',name),html)
  console.log(name,Buffer.byteLength(html),'bytes')
}
