// Additional performances of the pinned Adventurers clips. Share the knight's
// translations by clip name, never by a potentially different track order.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdir, readFile, readdir, writeFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {join} from 'node:path'
import {build} from 'esbuild'
import sharp from 'sharp'
import launchBrowser from '../browser.cjs'

const dir = fileURLToPath(new URL('./actors/',import.meta.url))
const cache = fileURLToPath(new URL('../../outputs/motion-src/',import.meta.url))
const read = async file => JSON.parse(await readFile(join(dir,file),'utf8'))
const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const base = (await read('../motions/sources.json')).find(s=>s.key==='knight')
const templates = (await read('../motions/catalog.json')).filter(m=>m.glb===base.glb)
const actors = [
  ['Barbarian','野蛮人','cefc311a0e10c7858b6141f5ada7e33268727564fb8ac1347aab97d000669cc6'],
  ['Mage','法师','cf898585da33fab50c724d31605fb931eb2912e6d2280092141e98ca81ad507d'],
  ['Rogue','游侠','e825437cd4d2ee9c1960b517a74a69101e33eb409ae7fa8cedc7134a998fbb7d'],
  ['Rogue_Hooded','兜帽游侠','93e6e25213009952276d9cf34f5d96a243767334c66f280db0433ddfabb91545']
].map(([actor,label,digest])=>{
  const key=actor.toLowerCase().replace('_','-'), file=actor+'.glb'
  return {key,label,digest,file,url:base.url.replace(base.file,file),pack:base.pack,license:base.license,glb:'motion-'+key+'-v1.glb'}
})
function entries({key,label,glb}) {
  return templates.map(t=>({...t,id:t.id.replace('motion-knight-','motion-'+key+'-'),
    name:t.name.replace('骑士',label),tags:t.tags+' '+key.replace('-',' '),glb}))
}
async function input({file,url,digest}) {
  const path=join(cache,file)
  let bytes
  try {bytes=await readFile(path)} catch(e) {
    if(e.code!=='ENOENT'||!process.argv.includes('--download'))throw e
    const response=await fetch(url)
    assert(response.ok,file+' '+response.status)
    bytes=Buffer.from(await response.arrayBuffer())
    assert.equal(hash(bytes),digest)
    await writeFile(path,bytes)
  }
  assert.equal(hash(bytes),digest,file)
  return bytes
}
async function bake() {
  await mkdir(cache,{recursive:true})
  const bundle=await build({entryPoints:[join(dir,'../motions/prepare.mjs')],globalName:'baker',bundle:true,write:false})
  const browser=await launchBrowser(), sources=[]
  try {
    for(const actor of actors){
      const raw=await input(actor)
      const page=await browser.newPage()
      await page.context().setOffline(true)
      await page.addScriptTag({content:bundle.outputFiles[0].text})
      const {binary,clips,poses,stats}=await page.evaluate(([data,key])=>baker.prepare(data,key),[raw.toString('base64'),actor.key])
      const model=Buffer.from(binary,'base64')
      assert.deepEqual([...clips].sort(),templates.map(m=>m.clip).sort())
      assert.deepEqual([...poses].sort(),templates.filter(m=>m.frames===1||m.pose).map(m=>m.clip).sort())
      await writeFile(join(dir,actor.glb),model)
      sources.push({...actor,bytes:model.length,sha256:hash(model),...stats,clips:clips.length})
      for(const {clip,id,cols,frames,fps} of entries(actor)){
        const {png,...grid}=await page.evaluate(i=>baker.preview(i),clips.indexOf(clip))
        assert.deepEqual(grid,{cols,frames,fps},id)
        await sharp(Buffer.from(png,'base64')).resize(cols*112).webp({quality:76,alphaQuality:85,effort:4})
          .toFile(join(dir,id+'.webp'))
      }
      await page.close()
      console.log(actor.key,clips.length,model.length)
    }
  } finally {await browser.close()}
  await writeFile(join(dir,'sources.json'),JSON.stringify(sources,null,2)+'\n')
  await writeFile(join(dir,'catalog.json'),JSON.stringify(actors.flatMap(entries),null,2)+'\n')
}
async function verify(){
  const sources=await read('sources.json'), catalog=await read('catalog.json')
  assert.equal(templates.length,75)
  assert.deepEqual(catalog,actors.flatMap(entries))
  assert.equal(sources.length,actors.length)
  const files=await readdir(dir)
  assert.deepEqual(files.filter(f=>f.endsWith('.glb')).sort(),actors.map(a=>a.glb).sort())
  assert.deepEqual(files.filter(f=>f.endsWith('.webp')).sort(),catalog.map(m=>m.id+'.webp').sort())
  for(const [i,actor] of actors.entries()){
    const source=sources[i], bytes=await readFile(join(dir,actor.glb))
    for(const key of Object.keys(actor))assert.equal(source[key],actor[key])
    assert.equal(source.license,'CC0-1.0')
    assert.equal(source.bytes,bytes.length)
    assert.equal(source.sha256,hash(bytes))
    assert.equal(bytes.toString('ascii',0,4),'glTF')
    assert.equal(bytes.readUInt32LE(8),bytes.length)
    const model=JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)))
    assert(model.skins.length&&model.meshes.length&&model.buffers.length===1&&!model.buffers[0].uri)
    assert(!model.images?.some(img=>img.uri))
    assert.equal(model.animations.length,source.clips)
    assert.deepEqual(model.animations.map(c=>c.name).sort(),templates.map(m=>m.clip).sort())
  }
  for (const {id,frames,cols} of catalog) {
    const {data,info}=await sharp(join(dir,id+'.webp')).ensureAlpha().raw().toBuffer({resolveWithObject:true})
    assert.equal(info.width,112*cols)
    assert.equal(info.height,112*Math.ceil(frames/cols))
    const hits=Array(frames).fill(0)
    for(let y=0;y<info.height;y++)for(let x=0;x<info.width;x++){
      if(data[(y*info.width+x)*4+3]<64)continue
      const i=Math.floor(y/112)*cols+Math.floor(x/112)
      assert(i<frames&&x%112>0&&x%112<111&&y%112>0&&y%112<111,id+' invalid boundary')
      hits[i]++
    }
    assert(hits.every(n=>n>15),id+' blank frame')
  }
  console.log('Verified',sources.length,'models,',catalog.length,'performances,',catalog.filter(m=>m.frames===1).length,'stills')
}

await mkdir(dir,{recursive:true})
if(!process.argv.includes('--verify'))await bake()
await verify()
