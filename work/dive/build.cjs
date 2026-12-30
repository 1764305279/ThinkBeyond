const fs = require('node:fs')
const path = require('node:path')
const read = file => fs.readFileSync(path.join(__dirname, '..', 'src', file), 'utf8')

function buildDive(wasm) {
  const dive = file => fs.readFileSync(path.join(__dirname, file), 'utf8')
  const bridge = read('bridge.js').replace('/*__WASM__*/', () => wasm.toString('base64'))
  const src = [bridge, ...['sprites.js', 'sea.js', 'title.js', 'icons.js', 'game.js'].map(dive)].join('\n')
  new Function(src)
  return dive('index.html')
    .replace('/*__STYLE__*/', () => dive('style.css'))
    .replace('/*__SOURCE__*/', () => src)
}

module.exports = {name: 'ThinkBeyond-Dive.html', buildDive}
