'use strict'
const fs = require('node:fs')
const path = require('node:path')
const read = file => fs.readFileSync(path.join(__dirname, file), 'utf8')
exports.name = 'ThinkBeyond-Dorm.html'
exports.build = wasm => {
  const bridge = read('../src/bridge.js').replace('/*__WASM__*/', () => wasm.toString('base64'))
  const src = [bridge, ...['ink','cast','props','cover','room','hud','menus','game'].map(k => read(k+'.js'))].join('\n')
  new Function(src)
  return read('index.html').replace('/*__SOURCE__*/', () => src)
}
