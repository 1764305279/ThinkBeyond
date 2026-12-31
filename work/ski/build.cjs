'use strict'
const fs = require('node:fs')
const path = require('node:path')
const {threeFiles} = require('../flight/build.cjs')
const name = 'ThinkBeyond-Ski.html'
const read = file => fs.readFileSync(path.join(__dirname,file),'utf8')

function buildSki(wasm) {
  const {lib,license}=threeFiles()
  const engine='const THREE=(()=>{const exports={}\n'+fs.readFileSync(lib,'utf8')+'\nreturn exports})()\n'
  const scripts=engine+['../src/bridge.js','sky.js','terrain.js','features.js','gear.js','view.js','sound.js','game.js']
    .map(read).join('\n').replace('/*__WASM__*/',()=>wasm.toString('base64'))
  new Function(scripts)
  if (/<\/script/i.test(scripts)) throw Error('Unsafe inline ski script')
  return read('index.html')
    .replace('/*__STYLE__*/',()=>read('style.css'))
    .replace('/*__LICENSE__*/',()=>'/*\n'+fs.readFileSync(license,'utf8')+'\n*/')
    .replace('/*__SOURCE__*/',()=>scripts)
}
module.exports={name,buildSki}
