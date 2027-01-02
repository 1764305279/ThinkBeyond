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

async function prepareNativeAssets() {
  const dir = path.join(root, 'desktop', 'src-tauri', 'gen', 'native-assets')
  fs.mkdirSync(dir, {recursive:true})
  const rust = ['fn asset(id:&str,v:u32)->Option<&\'static [u8]>{match (id,v){']
  for (const {id,version,file} of require('./models/catalog.cjs')()) {
    if (!/^[a-z0-9-]+$/.test(id) || file !== id+'-v'+version+'.glb') throw Error('Unexpected model name')
    rust.push(`("${id}",${version})=>Some(include_bytes!("../../../../work/models/generated/${file}")),`)
  }
  rust.push('_=>None}}','fn backdrop(t:weft_spec::Theme)->&\'static [u8]{use weft_spec::Theme::*;match t{')
  for (const theme of ['Wood','Sea','Sky','Neon','Hellas','Modern','Palace','Ink','Orbit','Egypt','Aurora','Gothic']) {
    const image = await sharp(path.join(__dirname,'art',theme.toLowerCase()+'.webp'))
      .resize(960,540).modulate({brightness:0.84}).ensureAlpha().raw().toBuffer()
    for (let i=0;i<image.length;i+=4) {const r=image[i];image[i]=image[i+2];image[i+2]=r}
    fs.writeFileSync(path.join(dir,theme+'.bgra'),image)
    rust.push(`${theme}=>include_bytes!("${theme}.bgra"),`)
  }
  rust.push('}}','pub fn sprite(name:&str)->(usize,usize,&\'static [u32]){match name{')
  const {pixels,palettes}=require('./native-art.cjs')
  for (const [name,rows] of Object.entries(pixels)) {
    const w=Math.max(...rows.map(r=>r.length))
    const colors=rows.flatMap(row=>[...row.padEnd(w,'.')].map(c=>{
      if(c==='.')return 0
      const hex=palettes[name][Number(c)-1].slice(1)
      return parseInt(hex.length===3?[...hex].map(v=>v+v).join(''):hex,16)
    }))
    rust.push(`"${name}"=>(${w},${rows.length},&[${colors}]),`)
  }
  rust.push('_=>unreachable!()}}')
  fs.writeFileSync(path.join(dir,'assets.rs'),rust.join('\n'))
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
  await prepareNativeAssets()
  await prepareIcon()
  console.log('Prepared desktop assets', path.relative(root, index))
}

main().catch(error => {
  console.error(error)
  process.exitCode = 1
})
