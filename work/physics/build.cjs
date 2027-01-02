'use strict'
const fs = require('node:fs')
const path = require('node:path')
const read = file => fs.readFileSync(path.join(__dirname, file), 'utf8')

function template() {
  const code = ['art.js', 'court.js', 'studio.js'].map(read).join('\n')
  new Function(code)
  return read('index.html')
    .replace('/*STYLE*/', () => read('style.css'))
    .replace('/*STUDIO*/', () => code)
}

module.exports = wasm => template().replace('/*ENGINE*/', () =>
  read('../src/bridge.js').replace('/*__WASM__*/', () => wasm.toString('base64')))

module.exports.launcher = () => {
  const html = JSON.stringify(template()).replace(/</g, '\\u003c')
  return '\n;(' + read('launcher.js') + ')(weft, createWeft, ' + html + ')\n'
}
