import {execFileSync} from 'node:child_process'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {resolve} from 'node:path'
import {gzipSync} from 'node:zlib'
import {buildSync} from 'esbuild'

const here=import.meta.dirname,root=resolve(here,'../..')
const output=resolve(root,'outputs/shrine')
mkdirSync(output,{recursive:true})
if(!process.argv.includes('--reuse-model')) await import('./model.mjs')
const messages=execFileSync('cargo',['build','--locked','--release','--target','wasm32-unknown-unknown',
  '-p','weft-camera','--message-format=json-render-diagnostics'],{cwd:root,encoding:'utf8',stdio:['ignore','pipe','inherit']})
const file=messages.trim().split('\n').map(x=>JSON.parse(x)).find(m=>m.reason==='compiler-artifact'&&m.target.name==='weft_camera').filenames.find(x=>x.endsWith('.wasm'))
const {outputFiles:[js]}=buildSync({entryPoints:[resolve(here,'viewer.mjs')],bundle:true,format:'iife',write:false,minify:true,charset:'utf8'})
const html=readFileSync(resolve(here,'index.html'),'utf8')
  .replace('/*STYLE*/',()=>readFileSync(resolve(here,'style.css'),'utf8'))
  .replace('/*VIEWER*/',()=>js.text.replace(/<\/script/gi,'<\\/script'))
  .replace('/*WASM*/',()=>readFileSync(file).toString('base64'))
  .replace('/*MODEL*/',()=>gzipSync(readFileSync(resolve(output,'Shrine.glb')),{level:9}).toString('base64'))
writeFileSync(resolve(output,'ThinkBeyond-Shrine.html'),html)
console.log('ThinkBeyond-Shrine.html',Buffer.byteLength(html),'bytes')
