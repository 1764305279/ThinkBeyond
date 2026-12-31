'use strict'
const fs = require('node:fs')
const path = require('node:path')
const read = file => fs.readFileSync(path.join(__dirname,file),'utf8')
function build(shared = false) {
  // Only the room server opts in. The library passes a WASM buffer to every builder.
  shared = shared === true
  const data = JSON.stringify(JSON.parse(read('eci.json'))).replaceAll('<','\\u003c')
  const scripts = ['standings.js','landscape.js','monument.js','scene.js','game.js'].map(read).join('\n')
  new Function('data', scripts)
  // The separate camera demo in this directory owns index.html and style.css.
  const template = read('pantheon.html')
  for (const marker of ['const shared = false','/*STYLE*/','/*DATA*/','/*SCRIPTS*/']) {
    if (!template.includes(marker)) throw new Error('Missing shrine template marker: '+marker)
  }
  return template
    .replace('const shared = false', () => 'const shared = '+shared)
    .replace('/*STYLE*/', () => read('pantheon.css'))
    .replace('/*DATA*/', () => data)
    .replace('/*SCRIPTS*/', () => scripts)
}
const name = 'ThinkBeyond-众智神殿.html'
function write(dir) {
  fs.mkdirSync(dir,{recursive:true})
  const html = build()
  fs.writeFileSync(path.join(dir,name),html)
  console.log('Built',name,Buffer.byteLength(html),'bytes')
  return html
}
if (require.main === module) write(path.resolve(__dirname,'../../outputs'))
module.exports = {build,write,name}
