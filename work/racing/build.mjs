import {REVISION} from 'three'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {resolve,join} from 'node:path'
import {createHash} from 'node:crypto'
import {exportVerified} from '../models/assets.mjs'
import {cars} from './cars.mjs'
import {circuit} from './circuits.mjs'

globalThis.FileReader??=class {
  async readAsArrayBuffer(blob) {
    this.result=await blob.arrayBuffer()
    this.onloadend()
  }
}
const root=resolve(import.meta.dirname,'../..')
const out=join(root,'outputs/racing')
mkdirSync(out,{recursive:true})
const read=file=>readFileSync(join(import.meta.dirname,file),'utf8')
const save=(file,data)=>writeFileSync(join(out,file),data)
const models=[],tracks=[],assets=[]
const digest=bytes=>createHash('sha256').update(bytes).digest('hex')
async function pack(id,meshes) {
  const {buffer,size,ids,triangles}=await exportVerified(s=>s.add(...meshes))
  const data=Buffer.from(buffer)
  const file=id+'.glb'
  assets.push({id,file,version:1,size,nodes:ids,triangles,sha256:digest(data)})
  save(file,data)
  models.push(data.toString('base64'))
  console.log(id,triangles,'triangles')
}
await pack('garage',cars())
for (const i of [0,1,2]) {
  const {meshes,points,pads}=circuit(i)
  await pack('track'+i,meshes)
  tracks.push({points,pads})
}
const pathData=JSON.stringify(tracks)
save('routes.json',pathData)
save('manifest.json',JSON.stringify({version:1,source:['cars.mjs','circuits.mjs'],generator:'Three.js r'+REVISION,
  units:'m',up:'+Y',front:'-Z',handedness:'right',routes:{file:'routes.json',sha256:digest(pathData)},assets},null,2)+'\n')
const cargo=(...args)=>execFileSync('cargo',args,{stdio:'inherit',cwd:root})
cargo('build','--release','--locked','--target','wasm32-unknown-unknown','-p','thinkbeyond-racing')
const wasm=readFileSync(join(root,'target/wasm32-unknown-unknown/release/thinkbeyond_racing.wasm')).toString('base64')
const bundle={wasm,models,tracks}
// Validate the actual bytes through the release Rust loader before packaging.
const {instance:{exports:engine}}=await WebAssembly.instantiate(Buffer.from(wasm,'base64'),{
  gpu:{init(){},view(){},draw(){},mesh(_id,_ptr,n){if(!n||n%27)throw Error('invalid mesh')}}
})
for (const [i,model] of models.entries()){
  const data=Buffer.from(model,'base64')
  const ptr=engine.prepare(data.length)
  if(!ptr)throw Error("模型过大 "+i)
  new Uint8Array(engine.memory.buffer,ptr,data.length).set(data)
  if(!engine.upload(i))throw Error('模型加载失败 '+i)
}
const html=read('index.html').replace('/*STYLE*/',()=>read('style.css')+'\n'+read('hud.css'))
  .replace('/*SCRIPT*/',()=>['const bundle='+JSON.stringify(bundle),read('gpu.js'),read('sound.js'),read('hud.js'),read('app.js')].join('\n;\n'))
save('ThinkBeyond-Racing.html',html)
console.log(join(out,'ThinkBeyond-Racing.html'), Buffer.byteLength(html),'bytes')
