'use strict'
const fs = require('node:fs')
const path = require('node:path')
const read = file => fs.readFileSync(path.join(__dirname,file),'utf8')

function buildRun(wasm) {
  const scripts = ['../src/bridge.js','ink.js','chicken.js','street.js','title.js','props.js','race.js','game.js']
  const source = scripts.map(read).join('\n').replace('/*__WASM__*/', () => wasm.toString('base64'))
  new Function(source)
  if (/<\/script/i.test(source)) throw new Error('Unexpected script element')
  return read('index.html').replace('/*__STYLE__*/', () => read('style.css'))
    .replace('/*__SOURCE__*/', () => source)
}
module.exports = {name:'ThinkBeyond-LegDay.html',buildRun}
