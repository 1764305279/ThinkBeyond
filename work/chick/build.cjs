'use strict'
const fs = require('node:fs')
const path = require('node:path')
const read = file => fs.readFileSync(path.join(__dirname, file), 'utf8')
function buildChick(wasm) {
  const files = ['../src/bridge.js','pilot.js','logo.js','sky.js','foes.js','render.js','game.js']
  const source = files.map(read).join('\n').replace('/*__WASM__*/', () => wasm.toString('base64'))
  new Function(source)
  if (/<\/script/i.test(source)) throw new Error('Unexpected script element')
  return read('index.html').replace('/*__STYLE__*/', () => read('style.css'))
    .replace('/*__SOURCE__*/', () => source)
}
module.exports = {name:'ThinkBeyond-Chick.html',buildChick}
