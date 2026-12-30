'use strict'
const fs = require('node:fs')
const path = require('node:path')
const {execFileSync} = require('node:child_process')
const root = path.resolve(__dirname, '..')
const read = file => fs.readFileSync(path.join(__dirname, 'src', file), 'utf8')

function compile() {
  const target = 'wasm32-unknown-unknown'
  const args = ['build', '--locked', '--release', '--target', target,
    '-p', 'weft-wasm', '--message-format=json-render-diagnostics']
  const messages = execFileSync('cargo', args, {
    cwd: root, stdio: ['ignore', 'pipe', 'inherit'], encoding: 'utf8'
  }).trim().split('\n').map(line => JSON.parse(line))
  const file = messages.find(m => m.reason === 'compiler-artifact' &&
    m.target.name === 'weft_wasm')?.filenames.find(f => f.endsWith('.wasm'))
  if (!file) throw new Error('Cargo did not produce weft_wasm.wasm')
  return fs.readFileSync(file)
}

const scriptJSON = value => JSON.stringify(value).replace(/</g, '\\u003c')
const output = (file, data) => {
  fs.mkdirSync(path.dirname(file), {recursive: true})
  fs.writeFileSync(file, data)
}
function build(wasm) {
  const logo = fs.readFileSync(path.join(__dirname, 'art', 'ThinkBeyond.svg')).toString('base64')
  const art = {}
  for (const key of ['sky','wood','neon','sea','hero']) {
    const image = fs.readFileSync(path.join(__dirname, 'art', key + '.webp'))
    art[key] = 'data:image/webp;base64,' + image.toString('base64')
  }
  const {hero, ...covers} = art
  const bridge = read('bridge.js').replace('/*__WASM__*/', () => wasm.toString('base64'))
  const engine = new Function(bridge + '\nreturn weft')()
  if (engine.validate(engine.defaults()) !== '') throw new Error('Invalid engine defaults')
  const scripts = files => files.map(file => read(file + '.js')).join('\n')
  const styles = files => files.map(file => read(file + '.css')).join('\n')
  const shared = scripts(['core','catalog','scenes','experience','game','controls','portrait','releases'])
  const catalog = new Function('weft','document','localStorage',
    scripts(['core','catalog','scenes','portrait','releases']) + '\nreturn seeds.map(publicRelease)')(
    engine, {querySelector:()=>({href:''})}, null)
  for (const r of catalog) if (engine.validate(r.cfg)) throw new Error('Invalid catalog record')
  const template = read('web.html')
    .replaceAll('__LOGO__', logo)
    .replace('/*__STYLE__*/', () => read('web.css'))
    .replace('/*__SOURCE__*/', () => read('web.js'))
  const web = template.replace('/*__CATALOG__*/[]', () => scriptJSON(catalog))
    .replace('/*__COVERS__*/{}', () => scriptJSON(covers))

  function client(android, online=false) {
    const adapter = online ? fs.readFileSync(path.join(root,'server/editor.js'),'utf8') : read('service.js')
    const pc = [scripts(['authoring','scene-editor','app']), adapter,
      'const detailTemplate='+scriptJSON(template), scripts(['desktop','portrait-editor','actions'])].join('\n')
    const source = [bridge, shared, android ? scripts(['portrait-feed','android']) : pc].join('\n')
    new Function('art', source)
    const platform = android ? "location.origin==='https://appassets.androidplatform.net'" :
      online ? "window.inThinkBeyondClient===true" : "typeof window.__TAURI__?.core?.invoke==='function'"
    const css = styles(android ? ['style','play','android','portrait-feed'] : ['style','studio','play','service','scene-editor'])
    return read('index.html')
      .replace('__LOGO__', logo)
      .replace('游戏创作台', android?'安卓玩家':'游戏创作台')
      .replace('<html lang="zh-CN">',online?'<html lang="zh-CN" data-service="yes">':'<html lang="zh-CN">')
      .replace('/*__NATIVE__*/false', platform)
      .replace('/*__STYLE__*/', () => css+(online?fs.readFileSync(path.join(root,'server/editor.css'),'utf8'):''))
      .replace('/*__ART__*/{}', () => scriptJSON(android?covers:art))
      .replace('/*__SOURCE__*/', () => source)
  }
  return {web, pc:client(false), android:client(true), online:client(false,true)}
}
if (require.main === module) {
  const files = build(compile())
  output(process.argv[2] || path.join(root,'outputs','ThinkBeyond.html'), files.web)
  output(path.join(root,'desktop/src-tauri/dist/index.html'), files.pc)
  output(path.join(root,'android/dist/index.html'), files.android)
  // Install the service editor in a PC webview only, under the loopback API's origin.
  // The HTTP server serves the public catalogue at the very same URL.
  const init = `if (window===top && /^http:\\/\\/127\\.0\\.0\\.1:417[34]$/.test(location.origin) && location.pathname==='/') {
    document.addEventListener('DOMContentLoaded',()=>{
      window.inThinkBeyondClient=true
      document.open()
      document.write(${scriptJSON(files.online)})
      document.close()
    },{once:true})
  }`
  output(path.join(root,'desktop/src-tauri/dist/service-init.js'),init)
  for (const [name,html] of Object.entries(files)) console.log('Built',name,Buffer.byteLength(html),'bytes')
}
