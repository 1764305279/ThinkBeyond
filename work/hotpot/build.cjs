'use strict'
const fs = require('node:fs')
const path = require('node:path')
const read = name => fs.readFileSync(path.join(__dirname, name), 'utf8')

function buildHotpot(wasm) {
  const bridge = read('../src/bridge.js').replace('/*__WASM__*/', () => wasm.toString('base64'))
  const scripts = ['actors', 'town', 'poster', 'stage', 'controls', 'play'].map(name => read(name + '.js'))
  const source = [";(() => {", "'use strict'", bridge, ...scripts, '})()'].join('\n')
  new Function(source)
  return read('index.html')
    .replace('/*__STYLE__*/', () => read('game.css'))
    .replace('/*__SOURCE__*/', () => source)
}
module.exports = {buildHotpot, name: 'ThinkBeyond-Hotpot.html'}
