'use strict'
const fs = require('node:fs')
const path = require('node:path')
const read = file => fs.readFileSync(path.join(__dirname, file), 'utf8')

function buildCloud(wasm) {
  const source = ['../src/bridge.js', 'scenery.js', 'monkey.js', 'monsters.js', 'title.js', 'combat.js', 'game.js']
    .map(read).join('\n').replace('/*__WASM__*/', () => wasm.toString('base64'))
  new Function(source)
  if (/<\/script/i.test(source)) throw Error('Unsafe inline game script')
  return read('index.html')
    .replace('/*__STYLE__*/', () => read('style.css'))
    .replace('/*__SOURCE__*/', () => source)
}

module.exports = {name: 'ThinkBeyond-Cloud.html', buildCloud}
