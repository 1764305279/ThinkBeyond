'use strict'
const fs = require('node:fs')
const path = require('node:path')
const {execFileSync} = require('node:child_process')
const root = path.resolve(__dirname, '..')
const read = file => fs.readFileSync(path.join(__dirname, file === 'bridge.js' ? 'src' : 'clients', file), 'utf8')

const scriptJSON = value => JSON.stringify(value).replace(/</g, '\\u003c')
const output = (file, data) => {
  fs.mkdirSync(path.dirname(file), {recursive: true})
  fs.writeFileSync(file, data)
}
function build(wasm) {
  const logo = fs.readFileSync(path.join(__dirname, 'art', 'ThinkBeyond.svg')).toString('base64')
  const art = {}
  for (const key of [...require('./artwork.cjs').themes, 'hero']) {
    const image = fs.readFileSync(path.join(__dirname, 'art', key + '.webp'))
    art[key] = 'data:image/webp;base64,' + image.toString('base64')
  }
  const {hero, ...covers} = art
  const bridge = read('bridge.js').replace('/*__WASM__*/', () => wasm.toString('base64'))
  const engine = new Function(bridge + '\nreturn weft')()
  if (engine.validate(engine.defaults()) !== '') throw new Error('Invalid engine defaults')
  const scripts = files => files.map(file => read(file + '.js')).join('\n')
  const styles = files => files.map(file => read(file + '.css')).join('\n')
  const shared = scripts(['core','catalog','scenes','experience','pad','game','controls','portrait','releases'])
  const catalog = new Function('weft','document','localStorage',
    scripts(['core','catalog','scenes','portrait','releases']) + '\nreturn seeds.map(publicRelease)')(
    engine, {querySelector:()=>({href:''})}, null)
  for (const r of catalog) if (engine.validate(r.cfg)) throw new Error('Invalid catalog record')
  const template = read('web.html')
    .replace('__STARTUP__', () => fs.readFileSync(path.join(__dirname,'src/startup.html'),'utf8')
      .replace('__STARTUP_ERROR__', JSON.stringify('展示页加载失败，请重新加载。')))
    .replaceAll('__LOGO__', logo)
    .replace('/*__STYLE__*/', () => read('web.css'))
    .replace('/*__SOURCE__*/', () => read('web.js'))
  const web = template.replace('/*__CATALOG__*/[]', () => scriptJSON(catalog))
    .replace('/*__COVERS__*/{}', () => scriptJSON(covers))

  function client(android) {
    const adapter = read('service.js')
    const pc = [scripts(['authoring','scene-editor','app']), adapter,
      'const detailTemplate='+scriptJSON(template), scripts(['desktop','portrait-editor','actions'])].join('\n')
    const source = [bridge, shared, android ? scripts(['portrait-feed','android-library','android']) : pc].join('\n')
    new Function('art', source)
    const platform = android ? "location.origin==='https://appassets.androidplatform.net'" :
      "typeof window.__TAURI__?.core?.invoke==='function'"
    const css = styles(android ? ['style','play','pad','android','portrait-feed'] : ['style','studio','play','pad','service','scene-editor'])
    return read('index.html')
      .replace('__LOGO__', logo)
      .replace('游戏创作台', android?'安卓玩家':'游戏创作台')
      .replace('/*__NATIVE__*/false', platform)
      .replace('/*__STYLE__*/', () => css)
      .replace('/*__ART__*/{}', () => scriptJSON(android?covers:art))
      .replace('/*__SOURCE__*/', () => source)
  }
  return {web, pc:client(false), android:client(true)}
}
module.exports = function buildClients(wasm) {
  const files = build(wasm)
  output(path.join(root,'outputs','ThinkBeyond-Gallery.html'), files.web)
  output(path.join(root,'desktop/src-tauri/dist/mobile.html'), files.pc)
  output(path.join(root,'android/dist/index.html'), files.android)
}
