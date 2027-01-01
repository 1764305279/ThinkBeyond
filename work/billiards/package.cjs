'use strict'
const {execFileSync} = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')
const Zip = require('jszip')

const root = path.resolve(__dirname, '../..')
const out = path.join(root, 'outputs')
const read = file => fs.readFileSync(path.join(root, file))
const build = cwd => execFileSync(process.execPath, ['work/billiards/build.cjs'], {cwd, stdio: 'inherit'})

async function pack() {
  build(root)
  const zip = new Zip()
  // Only include the game and the shared model loader. Exclude unrelated projects.
  const files = [
    'pnpm-lock.yaml', 'Cargo.lock',
    'work/browser.cjs', 'work/models/assets.mjs', 'work/models/shapes.mjs',
    'work/billiards/README.md', 'work/billiards/index.html', 'work/billiards/style.css',
    'work/billiards/gpu.js', 'work/billiards/app.js', 'work/billiards/models.mjs',
    'work/billiards/build.cjs', 'work/billiards/package.cjs', 'work/billiards/browser.test.cjs',
    'crates/weft-model/examples/verify.rs', 'crates/weft-billiards/src/game/tests.rs'
  ]
  if (fs.existsSync(path.join(root, 'pnpm-workspace.yaml'))) files.push('pnpm-workspace.yaml')
  for (const crate of ['weft-model', 'weft-billiards']) {
    const dir = 'crates/' + crate
    files.push(dir + '/Cargo.toml')
    for (const file of fs.readdirSync(path.join(root, dir, 'src'))) {
      if (/^[a-z_]+\.(rs|vert|frag)$/.test(file)) files.push(dir + '/src/' + file)
    }
  }
  for (const file of files) zip.file(file, read(file))
  zip.file('README.md', read('work/billiards/README.md'))
  const pkg = JSON.parse(read('package.json'))
  pkg.scripts = {build: 'node work/billiards/build.cjs',
    test: 'node work/billiards/build.cjs && node --test work/billiards/browser.test.cjs',
    package: 'node work/billiards/package.cjs'}
  zip.file('package.json', JSON.stringify(pkg, null, 2) + '\n')
  zip.file('Cargo.toml', read('Cargo.toml').toString()
    .replace(/^members = .*$/m, 'members = ["crates/*"]').replace(/^weft-.*\r?\n/gm, ''))

  // Extract twice so the verified archive includes the reduced Cargo.lock.
  const temp = fs.mkdtempSync(path.join(out, 'billiards-rebuild-'))
  const extract = async bytes => {
    const archive = await Zip.loadAsync(bytes, {checkCRC32: true})
    const folder = fs.mkdtempSync(path.join(temp, 'src-'))
    for (const [name, entry] of Object.entries(archive.files)) {
      if (entry.dir) continue
      const target = path.resolve(folder, name)
      if (!target.startsWith(folder + path.sep)) throw Error('Invalid package path')
      fs.mkdirSync(path.dirname(target), {recursive: true})
      fs.writeFileSync(target, await entry.async('nodebuffer'))
    }
    return folder
  }
  try {
    const staging = await extract(await zip.generateAsync({type: 'nodebuffer'}))
    execFileSync('cargo', ['tree', '--offline', '--target', 'wasm32-unknown-unknown'], {cwd: staging})
    zip.file('Cargo.lock', fs.readFileSync(path.join(staging, 'Cargo.lock')))
    const bytes = await zip.generateAsync({type: 'nodebuffer', compression: 'DEFLATE'})
    const rebuilt = await extract(bytes)
    build(rebuilt)
    for (const name of ['ThinkBeyond-Billiards.html', 'billiards/club.glb', 'billiards/manifest.json']) {
      if (!read('outputs/' + name).equals(fs.readFileSync(path.join(rebuilt, 'outputs', name)))) {
        throw Error('Rebuild differs for ' + name)
      }
    }
    fs.writeFileSync(path.join(out, 'ThinkBeyond-Billiards-Source.zip'), bytes)
    console.log('Verified HTML, GLB and manifest. Source archive bytes:', bytes.length)
  } finally {
    if (path.dirname(temp) === out && path.basename(temp).startsWith('billiards-rebuild-')) {
      fs.rmSync(temp, {recursive: true, force: true})
    }
  }
}
pack().catch(error => { console.error(error); process.exitCode = 1 })
