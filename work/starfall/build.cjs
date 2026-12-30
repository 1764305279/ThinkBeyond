'use strict'
const fs = require('node:fs')
const path = require('node:path')
const read = name => fs.readFileSync(path.join(__dirname,name),'utf8')
function buildStarfall(wasm) {
  const files = ['../src/bridge.js','pixels.js','world.js','logo.js','actors.js','play.js','game.js']
  const source = files.map(read).join('\n').replace('/*__WASM__*/',()=>wasm.toString('base64'))
  new Function(source)
  if (/<\/script/i.test(source)) throw new Error('Unexpected script element')
  return read('index.html').replace('/*__STYLE__*/',()=>read('style.css'))
    .replace('/*__SOURCE__*/',()=>source)
}
module.exports = {name:'ThinkBeyond-Starfall.html',buildStarfall}
