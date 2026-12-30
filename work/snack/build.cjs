'use strict'
const fs = require('node:fs')
const path = require('node:path')
const read = file => fs.readFileSync(path.join(__dirname, file), 'utf8')

module.exports = function buildSnack(wasm) {
  const bridge = read('../src/bridge.js').replace('/*__WASM__*/', () => wasm.toString('base64'))
  const src = [bridge, ...['ink', 'cast', 'scene', 'menu', 'fight', 'game'].map(f => read(f+'.js'))].join('\n')
  new Function("'use strict';\n" + src)
  return read('index.html').replace('/*__SOURCE__*/', () => src)
}
