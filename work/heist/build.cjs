'use strict'
const fs = require('node:fs')
const path = require('node:path')
const read = name => fs.readFileSync(path.join(__dirname, name), 'utf8')

function buildHeist(wasm) {
  const bridge = read('../src/bridge.js').replace('/*__WASM__*/', () => wasm.toString('base64'))
  const code = [bridge, ...['paint','cast','market','scene','menu','game'].map(file => read(file + '.js'))].join('\n')
  new Function("'use strict';\n" + code)
  return read('index.html')
    .replace('/*__STYLE__*/', () => read('style.css'))
    .replace('/*__SOURCE__*/', () => code)
}
module.exports = {buildHeist, name: 'ThinkBeyond-SnackHeist.html'}
