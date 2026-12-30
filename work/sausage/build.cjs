'use strict'
const fs = require('node:fs')
const path = require('node:path')
const read = file => fs.readFileSync(path.join(__dirname, file), 'utf8')

function buildDefense(wasm) {
  const source = ['../src/bridge.js','cast.js','island.js','hud.js','scene.js','panels.js','game.js']
    .map(read).join('\n').replace('/*__WASM__*/', () => wasm.toString('base64'))
  new Function(source)
  if (/<\/script/i.test(source)) throw Error('Unsafe inline game script')
  return read('index.html').replace('/*__SOURCE__*/', () => source)
}

module.exports = {name: 'ThinkBeyond-Sausage.html', buildDefense}
