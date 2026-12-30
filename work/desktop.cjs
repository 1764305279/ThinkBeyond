'use strict'

// Prepare the already-built offline game for the desktop shell. Keeping this
// step separate means the same HTML can still be opened directly for QA while
// the packaged app uses an embedded asset directory.
const fs = require('node:fs')
const path = require('node:path')
const {execFileSync} = require('node:child_process')
const sharp = require('sharp')

const root = path.resolve(__dirname, '..')
const output = path.join(root, 'outputs', 'ThinkBeyond.html')
const dist = path.join(root, 'desktop', 'src-tauri', 'dist')
const index = path.join(dist, 'index.html')
const iconDir = path.join(root, 'desktop', 'src-tauri', 'icons')
const icon = path.join(iconDir, 'icon.ico')

async function prepareIcon() {
  fs.mkdirSync(iconDir, {recursive: true})
  const svg = fs.readFileSync(path.join(__dirname, 'art', 'ThinkBeyond.svg'))
  const sizes = [16, 24, 32, 48, 64, 128, 256]
  const frames = await Promise.all(sizes.map(size => sharp(svg).resize(size).png().toBuffer()))
  const header = Buffer.alloc(6 + frames.length * 16)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(frames.length, 4)
  let offset = header.length
  frames.forEach((frame, i) => {
    const entry = 6 + i * 16
    header[entry] = header[entry + 1] = sizes[i] % 256
    header.writeUInt16LE(1, entry + 4)
    header.writeUInt16LE(32, entry + 6)
    header.writeUInt32LE(frame.length, entry + 8)
    header.writeUInt32LE(offset, entry + 12)
    offset += frame.length
  })
  fs.writeFileSync(icon, Buffer.concat([header, ...frames]))
}

async function main() {
  execFileSync(process.platform === 'win32' ? 'node.exe' : 'node', [
    path.join(__dirname, 'build.cjs')
  ], {cwd: root, stdio: 'inherit'})

  fs.mkdirSync(dist, {recursive: true})
  fs.copyFileSync(output, index)
  for (const {name} of require('./standalone.cjs')) {
    fs.copyFileSync(path.join(root, 'outputs', name), path.join(dist, name))
  }
  fs.copyFileSync(path.join(root,'outputs','ThinkBeyond-Key.html'), path.join(dist,'key.html'))
  await prepareIcon()
  console.log('Prepared desktop assets', path.relative(root, index))
}

main().catch(error => {
  console.error(error)
  process.exitCode = 1
})
