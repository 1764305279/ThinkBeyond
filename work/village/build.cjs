'use strict'
const fs=require('node:fs'),path=require('node:path')
const read=f=>fs.readFileSync(path.join(__dirname,f),'utf8')
const name='ThinkBeyond-Goose.html'
function threeFiles(){
  const bundled=path.join(__dirname,'vendor/three.cjs')
  const lib=fs.existsSync(bundled)?bundled:require.resolve('three')
  return {lib,license:lib===bundled?path.join(__dirname,'vendor/LICENSE'):path.resolve(path.dirname(lib),'../LICENSE')}
}
function buildVillage(wasm){
  const {lib,license}=threeFiles()
  const source=['../src/bridge.js','toys.js','village.js','render.js','icons.js','game.js'].map(read).join('\n')
    .replace('/*__WASM__*/',()=>wasm.toString('base64'))
  const engine='const THREE=(()=>{const exports={}\n'+fs.readFileSync(lib,'utf8')+'\nreturn exports})()\n'
  const scripts=engine+source
  new Function(scripts)
  if(/<\/script/i.test(scripts))throw new Error('Unsafe inline script')
  return read('index.html').replace('/*__STYLE__*/',()=>read('style.css'))
    .replace('/*__LICENSE__*/',()=>'/*\n'+fs.readFileSync(license,'utf8')+'\n*/')
    .replace('/*__SOURCE__*/',()=>scripts)
}
module.exports={name,threeFiles,buildVillage}
