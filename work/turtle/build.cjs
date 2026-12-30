const fs = require('node:fs')
const path = require('node:path')
const read = file => fs.readFileSync(path.join(__dirname, '..', 'src', file), 'utf8')

function buildTurtle(wasm) {
  const turtle = file => fs.readFileSync(path.join(__dirname, file), 'utf8')
  const bridge = read('bridge.js').replace('/*__WASM__*/', () => wasm.toString('base64'))
  const scripts = ['cast', 'beach', 'draw', 'game']
  const source = Object.fromEntries(scripts.map(name => [name, turtle(name + '.js')]))
  new Function([bridge, ...Object.values(source)].join('\n'))
  return turtle('index.html').replace('/*__STYLE__*/', () => turtle('style.css'))
    .replace('/*__BRIDGE__*/', () => bridge)
    .replace(/\/\*__(CAST|BEACH|DRAW|GAME)__\*\//g, (_, name) => source[name.toLowerCase()])
}

module.exports = {name: 'ThinkBeyond-Turtle.html', buildTurtle}
