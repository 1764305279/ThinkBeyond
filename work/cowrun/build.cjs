'use strict'
const fs = require('node:fs')
const path = require('node:path')
const {threeFiles} = require('../flight/build.cjs')
const read = file => fs.readFileSync(path.join(__dirname, file), 'utf8')
const name = 'ThinkBeyond-CowRun.html'

function buildCowRun(wasm) {
  const {lib, license} = threeFiles()
  const library = 'const THREE = (() => {const exports = {}\n' +
    fs.readFileSync(lib, 'utf8') + '\nreturn exports})()\n'
  const files = ['../src/bridge.js', 'model.js', 'cow.js', 'street.js', 'view.js', 'game.js']
  const source = library + files.map(read).join('\n').replace('/*__WASM__*/', () => wasm.toString('base64'))
  new Function(source)
  if (/<\/script/i.test(source)) throw new Error('Unexpected inline script terminator')
  return read('index.html')
    .replace('/*__STYLE__*/', () => read('style.css'))
    .replace('/*__LICENSE__*/', () => '/*\n' + fs.readFileSync(license, 'utf8') + '\n*/')
    .replace('/*__SOURCE__*/', () => source)
}

module.exports = {name, buildCowRun}
