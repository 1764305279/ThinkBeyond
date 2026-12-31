import {writeFileSync, mkdirSync} from 'node:fs'
import {resolve} from 'node:path'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {REVISION} from 'three'
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {verify} from '../models/assets.mjs'
import {makeIsland} from './island.mjs'

globalThis.FileReader ??= class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer()
    this.onloadend()
  }
}
const root=resolve(import.meta.dirname,'../..')
const dest=resolve(root,'outputs/shrine')
mkdirSync(dest,{recursive:true})
const {scene,count}=makeIsland()
const buffer=await new GLTFExporter().parseAsync(scene,{binary:true})
const loaded=await new GLTFLoader().parseAsync(buffer,'')
const size=verify(scene,loaded)
const nodes=scene.children.map(({name,geometry})=>{
  for(const f of geometry.attributes.position.array) {
    if(Math.abs(f*10-Math.round(f*10))>0.00002) throw Error('顶点偏离 0.10 m 网格')
  }
  return {name,triangles:geometry.attributes.position.count/3}
})
const file=resolve(dest,'Shrine.glb')
const sha256=createHash('sha256').update(new Uint8Array(buffer)).digest('hex')
const manifest={format:'ThinkBeyondAssets',version:1,generator:'Three.js r'+REVISION,
  coordinates:{units:'m',handedness:'right',up:'+Y',front:'+Z',voxel:.1},
  rights:'思无界 · 东方 Project 非官方二次创作，原作 上海爱丽丝幻乐团。模型由本项目独立建模。',
  source:['voxel','architecture','island','model'].map(f=>'work/shrine/'+f+'.mjs'),
  assets:[{id:'shrine',version:sha256.slice(0,16),sha256,file:'Shrine.glb',size,voxels:count,nodes}]}
console.log(count,'voxels',buffer.byteLength,'bytes',nodes)
writeFileSync(file,new Uint8Array(buffer))
execFileSync('cargo',['run','--release','--locked','-p','weft-model','--example','verify','--',file],{cwd:root,stdio:'inherit'})
writeFileSync(resolve(dest,'manifest.json'),JSON.stringify(manifest,null,2)+'\n')
