'use strict'
const fs = require('node:fs')
const path = require('node:path')
const read = file => fs.readFileSync(path.join(__dirname,file),'utf8')
const name = 'ThinkBeyond-Flight.html'

// The source archive includes this exact distribution for offline rebuilds.
function threeFiles() {
  const bundled = path.join(__dirname,'vendor/three.cjs')
  const lib = fs.existsSync(bundled) ? bundled : require.resolve('three')
  const license = lib === bundled ? path.join(__dirname,'vendor/LICENSE') :
    path.resolve(path.dirname(lib),'../LICENSE')
  return {lib,license}
}

function buildFlight(wasm) {
  const {lib,license} = threeFiles()
  const source = ['../src/bridge.js','models.js','passenger.js','cabin.js','sky.js','cockpit.js',
    'render.js','controls.js','hud.js','game.js'].map(read).join('\n')
    .replace('/*__WASM__*/',()=>wasm.toString('base64'))
  const engine = 'const THREE=(()=>{const exports={}\n'+fs.readFileSync(lib,'utf8')+'\nreturn exports})()\n'
  const scripts = engine+source
  new Function(scripts)
  if (/<\/script/i.test(scripts)) throw new Error('Unsafe inline flight script')
  return read('index.html')
    .replace('/*__STYLE__*/',()=>read('style.css'))
    .replace('/*__LICENSE__*/',()=>'/*\n'+fs.readFileSync(license,'utf8')+'\n*/')
    .replace('/*__SOURCE__*/',()=>scripts)
}

module.exports={name,buildFlight,threeFiles}
