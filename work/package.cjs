'use strict'
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const {execFileSync} = require('node:child_process')
const Zip = require('jszip')

const root = path.resolve(__dirname, '..')
const read = file => fs.readFileSync(path.join(root, file))
const zip = new Zip()

// Package source inputs, never local databases, browser state or exported gifts.
function add(file) {
  const source = read(file)
  if (/\.(js|cjs|py|rs|md|html|css|toml|yaml|json)$/.test(file) &&
      /(?:[A-Z]:[\\/]Users[\\/]|[\\/](?:\.codex|generated_images)[\\/])/i.test(source.toString('utf8'))) {
    throw new Error('Unexpected machine-specific path in ' + file)
  }
  zip.file(file, source)
}
function addFiles(dir, pattern) {
  for (const file of fs.readdirSync(path.join(root, dir), {withFileTypes: true})) {
    if (file.isFile() && pattern.test(file.name)) add(dir + '/' + file.name)
  }
}

async function buildArchive() {
  const files = [
    'README.md', 'CONTRIBUTING.md', '.gitignore', '.gitattributes',
    'Cargo.toml', 'Cargo.lock', 'package.json', 'pnpm-lock.yaml',
    'work/README.md', 'work/build.cjs', 'work/browser.cjs', 'work/board.cjs',
    'work/book.cjs', 'work/check.cjs', 'work/edge.cjs', 'work/layout.cjs',
    'work/wasm.test.cjs', 'work/platform.test.cjs', 'work/fish.test.cjs', 'work/package.cjs', 'work/normalize.py', 'work/proof.py'
  ]
  for (const file of files) add(file)
  for (const name of ['weft-spec', 'weft-rules', 'weft-engine', 'weft-wasm']) {
    const dir = 'crates/' + name
    add(dir + '/Cargo.toml')
    addFiles(dir + '/src', /^[\w-]+\.rs$/)
    if (fs.existsSync(path.join(root, dir, 'tests'))) addFiles(dir + '/tests', /^[\w-]+\.rs$/)
  }
  addFiles('work/src', /^[\w-]+\.(js|cjs|css|html|md)$/)
  addFiles('work/legday', /^[\w.-]+\.(js|cjs|css|html|md)$/)
  addFiles('work/starfall', /^[\w.-]+\.(js|cjs|css|html|md)$/)
  addFiles('work/capy', /^[\w.-]+\.(js|cjs|css|html|md)$/)
  addFiles('work/overtime', /^[\w.-]+\.(js|cjs|css|html|md)$/)
  addFiles('work/flight', /^[\w.-]+\.(js|cjs|css|html|md)$/)
  const {lib,license} = require('./flight/build.cjs').threeFiles()
  zip.file('work/flight/vendor/three.cjs', fs.readFileSync(lib))
  zip.file('work/flight/vendor/LICENSE', fs.readFileSync(license))
  addFiles('work/art', /^(hero|neon|sea|sky|wood)\.webp$/)
  const mark = read('work/src/core.js').toString().split('const mark=`')[1].split('`')[0]
  zip.file('work/art/ThinkBeyond.svg', mark.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" '))
  const shots = /^(child|discover|forkStudio|giftStudio|home|mine|mobileHome|mobilePlay|mobileStudio|params|player|publish|published|remix|studio)$/
  if (fs.existsSync(path.join(root, 'work/shots'))) {
    for (const file of fs.readdirSync(path.join(root, 'work/shots'))) {
      if (file.endsWith('.png') && shots.test(path.basename(file, '.png'))) add('work/shots/' + file)
    }
  }
  if (['work/review.html', 'work/print-images'].every(f => fs.existsSync(path.join(root, f)))) {
    add('work/review.html')
    for (const file of fs.readdirSync(path.join(root, 'work/print-images'))) {
      if (file.endsWith('.jpg') && shots.test(path.basename(file, '.jpg'))) add('work/print-images/' + file)
    }
  }
  return zip.generateAsync({type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: {level: 6}})
}

async function verify(data) {
  const files = await Zip.loadAsync(data, {checkCRC32: true})
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'thinkbeyond-rebuild-'))
  try {
    for (const [name, file] of Object.entries(files.files)) {
      if (file.dir) continue
      const dest = path.resolve(temp, name)
      if (!dest.startsWith(temp + path.sep)) throw new Error('Unexpected archive path')
      fs.mkdirSync(path.dirname(dest), {recursive: true})
      fs.writeFileSync(dest, await file.async('nodebuffer'))
    }
    execFileSync(process.execPath, ['work/build.cjs'], {cwd: temp, stdio: 'inherit'})
    for (const html of ['ThinkBeyond.html', 'ThinkBeyond-Fish.html', 'ThinkBeyond-Flight.html', 'ThinkBeyond-Overtime.html', 'ThinkBeyond-Capy.html', 'ThinkBeyond-Starfall.html', 'ThinkBeyond-LegDay.html']) {
      const rebuilt = fs.readFileSync(path.join(temp, 'outputs', html))
      if (!read('outputs/' + html).equals(rebuilt)) throw new Error(html + ' rebuild mismatch')
    }
    console.log('Verified archive checksums and byte-identical rebuilt HTML', data.length, 'bytes')
  } finally {
    fs.rmSync(temp, {recursive: true, force: true})
  }
}

;(async () => {
  const data = await buildArchive()
  await verify(data)
  fs.writeFileSync(path.join(root, 'outputs', 'ThinkBeyond-Source.zip'), data)
})().catch(error => {
  console.error('Packaging failed:', error.message.slice(0, 180))
  process.exitCode = 1
})
