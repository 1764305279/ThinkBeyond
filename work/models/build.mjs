// Authoring only. Bake transforms, merge by material, then verify the actual GLB.
import * as T from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import {glaze, grow, installImageIO, paving, recipes, synthCompiler, verifyMaps} from './materials.mjs'

installImageIO()

let reading=Promise.resolve()
globalThis.FileReader = class {
  readAsArrayBuffer(blob) {
    reading=reading.then(()=>blob.arrayBuffer()).then(data => { this.result = data; this.onloadend() })
  }
}

const palette = {
  ivory:[0xfff1d4,.12,.5], red:[0xf46445,.22,.43], teal:[0x197a82,.24,.42],
  tile:[0x326175,.14,.62], slate:[0x356779,.12,.62], stone:[0x71889b,.22,.46],brass:[0xc9874b,.48,.37],
  amber: [0xf2a32e, .62, .28], gold: [0xffdc76, .64, .23], bronze: [0x98431c, .6, .32],
  jade: [0x2ed9be, .25, .14], ink: [0x153146, .2, .65]
}
const shapes = new Map()
function add(color, geometry, x, y, z, rz=0, rx=0) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry
  g.deleteAttribute('uv')
  g.clearGroups()
  g.rotateX(rx).rotateZ(rz).translate(x,y,z)
  if (!shapes.has(color)) shapes.set(color, [])
  shapes.get(color).push(g)
}
const box = (c,x,y,z,w,h,d,r=0) => add(c, new T.BoxGeometry(w,h,d), x,y,z,r)
const ring = (c,x,y,z,r,t) => add(c,new T.TorusGeometry(r,t,8,32),x,y,z)
const disc = (c,x,y,z,r,d,n=16) => add(c,new T.CylinderGeometry(r,r,d,n),x,y,z,0,Math.PI/2)

// A second key silhouette for the creator's asset picker. The two keys share
// a gameplay role, but keep separate immutable mesh IDs.
function starlight() {
  const star = new T.Shape()
  for (let i=0;i<10;i++) {
    const a=Math.PI/2+i*Math.PI/5
    const r=i%2?.14:.265
    star[i?'lineTo':'moveTo'](r*Math.cos(a),r*Math.sin(a))
  }
  star.closePath()
  add('gold',new T.ExtrudeGeometry(star,{
    depth:.065,bevelThickness:.012,bevelSize:.014,bevelSegments:2
  }),0,.22,-.0325)
  for (const sign of [-1,1]) {
    disc('ink',0,.22,sign*.048,.112,.015,10)
    add('jade',new T.OctahedronGeometry(.097),0,.22,sign*.056)
  }
  add('teal',new T.CylinderGeometry(.042,.056,.57,8),0,-.192,0)
  for (const y of [-.04,-.313,-.46])
    add('gold',new T.CylinderGeometry(.068,.068,.032,10),0,y,0)
  for (const y of [-.24,-.395])
    box('gold',.116,y,0,.186,.065,.08)
}

function key() {
  // Sun bow with an open centre, twin teeth, a fluted shaft and an asymmetric maker's mark.
  ring('amber',0,.26,0,.177,.047)
  ring('gold',0,.26,.033,.177,.013)
  ring('bronze',0,.26,-.033,.177,.013)
  for (const sign of [-1,1]) {
    box('gold',sign*.193,.26,0,.075,.075,.072,Math.PI/4)
    disc('jade',sign*.193,.26,.04,.026,.018,8)
  }
  box('amber',0,.454,0,.1,.1,.075,Math.PI/4)
  disc('ink',0,.454,.042,.045,.014,4)
  disc('jade',0,.454,.056,.032,.022,4)
  add('amber',new T.CylinderGeometry(.048,.043,.57,12),0,-.19,0)
  for(const y of [.058,.008,-.455]) add('gold',new T.CylinderGeometry(.069,.069,.034,12),0,y,0)
  box('gold',0,-.224,.043,.018,.41,.01)
  for(const [y,width] of [[-.246,.144],[-.395,.19]]) {
    box('amber',width/2,y,0,width,.082,.065)
    box('gold',width-.019,y,0,.045,.095,.077)
  }
  box('bronze',.105,-.344,0,.04,.056,.054)
}


// Keep the original baked stage byte-for-byte for existing v3 releases.
// Editable scenes draw the same two meshes at independent placements.
function stage() { floor(); wall() }

function floor(textured=false) {
  box('ink',0,-.34,0,12,.50,8)
  box('amber',0,-.28,0,12.03,.05,8.03)
  if(textured)box('ink',0,-.055,0,12,.109,8)
  else for(let ix=0;ix<12;ix++)for(let iz=0;iz<8;iz++){
    const x=ix-5.5,z=iz-3.5
    box((ix+iz)%2?'tile':'slate',x,-.055,z,.985,.11,.985)
  }
  for(const side of [-1,1]){
    box('brass',side*5.81,.008,0,.028,.016,7.65)
    box('brass',0,.008,side*3.81,11.64,.016,.028)
    for(const end of [-1,1]){
      box('amber',side*5.63,.017,end*3.63,.18,.025,.18,Math.PI/4)
      box('jade',side*5.63,.033,end*3.63,.095,.025,.095,Math.PI/4)
    }
  }
}

function wall() {
  box('ink',0,.47,0,3.6,.94,.4)
  for(let i=-2;i<=2;i++){
    box('stone',i*.706,.465,0,.681,.82,.416)
    box('teal',i*.706,.47,.215,.28,.28,.03,Math.PI/4)
    box('brass',i*.706,.47,.24,.14,.14,.03,Math.PI/4)
  }
  box('brass',0,.956,0,3.65,.072,.46)
  box('stone',0,1.004,0,3.6,.062,.42)
}

function actor(){
  // Hooded courier with a white visor and a coral scarf.
  add('ink',new T.CylinderGeometry(.31,.33,.012,18),0,.014,0)
  for(const s of [-1,1]){
    box('ink',s*.11,.108,.018,.15,.17,.21)
    box('ivory',s*.236,.32,.02,.11,.19,.13,s*.11)
  }
  add('teal',new T.CylinderGeometry(.176,.242,.31,10),0,.32,0)
  box('red',0,.466,-.16,.115,.13,.43,0)
  add('red',new T.CylinderGeometry(.232,.248,.085,12),0,.49,0)
  add('ivory',new T.SphereGeometry(.276,12,8),0,.72,0)
  box('ink',0,.72,.207,.39,.167,.107)
  for(const s of [-1,1]) box('jade',s*.103,.738,.266,.046,.079,.023)
  box('amber',0,.977,0,.107,.107,.095,Math.PI/4)
}

function marker(){
  for(const r of [.38,.47])add('jade',new T.TorusGeometry(r,.022,6,28),0,.027,0,0,Math.PI/2)
  add('teal',new T.BoxGeometry(.48,.025,.48).rotateY(Math.PI/4),0,.013,0)
  add('jade',new T.BoxGeometry(.25,.022,.25).rotateY(Math.PI/4),0,.037,0)
}

function door(){
  box('ink',0,.048,0,1.57,.096,.77)
  for (const s of [-1,1]){
    box('stone',s*.61,.77,0,.17,1.5,.38)
    box('gold',s*.61,1.48,0,.205,.09,.41)
    box('brass',s*.61,.22,0,.21,.28,.43)
    box('bronze',s*.255,.779,0,.485,1.42,.16)
    box('amber',s*.435,.78,.09,.042,1.38,.06)
  }
  box('stone',0,1.61,0,1.52,.16,.42)
  box('amber',0,1.71,0,1.6,.072,.45)
  box('jade',0,1.633,.213,.235,.235,.053,Math.PI/4)
  disc('gold',0,.86,.123,.226,.07,8)
  disc('ink',0,.91,.165,.078,.04,12)
  box('ink',0,.82,.176,.086,.16,.028)
}

function beacon(){
  add('stone',new T.CylinderGeometry(.423,.48,.16,10),0,.08,0)
  for (let i=0;i<4;i++)add(i%2?'red':'ivory',new T.CylinderGeometry(.297-i*.031,.328-i*.031,.242,12),0,.28+i*.242,0)
  add('ink',new T.CylinderGeometry(.32,.27,.095,12),0,1.17,0)
  add('amber',new T.CylinderGeometry(.216,.216,.3,10),0,1.36,0)
  for(const sx of [-1,1])for(const sz of [-1,1])box('ink',sx*.165,1.35,sz*.165,.033,.32,.033)
  add('red',new T.ConeGeometry(.36,.28,12),0,1.645,0)
  box('ivory',0,1.83,0,.052,.15,.052)
}

function boat(){
  const hull=new T.CylinderGeometry(.66,.44,.37,8)
  hull.scale(1.38,1,.72)
  add('red',hull,0,.24,0)
  box('ivory',0,.441,0,1.31,.095,.64)
  box('ivory',-.05,.686,0,.76,.425,.54)
  box('teal',-.05,.715,0,.785,.211,.566)
  box('ink',-.05,.937,0,.89,.095,.61)
  box('ivory',-.12,1.09,0,.052,.31,.052)
  box('red',.029,1.196,0,.279,.147,.04)
  for(const s of [-1,1])ring('gold',s*.402,.385,.426,.106,.032)
}
async function exportVerified(id, make, tile) {
  const version=tile?.version??1
  shapes.clear()
  make()
  const source = new T.Scene()
  for (const [name, parts] of shapes) {
    const [color, metalness, roughness] = palette[name]
    const mat = new T.MeshStandardMaterial({ color, metalness, roughness })
    mat.name = name
    const mesh = new T.Mesh(mergeGeometries(parts), mat)
    mesh.name = id + '-' + name
    source.add(mesh)
  }
  if(tile)source.add(paving(tile))
  const buffer = await new GLTFExporter().parseAsync(source, {binary:true})
  const file = id + '-v' + version + '.glb'
  const dest = join(staging,file)
  await writeFile(dest, new Uint8Array(buffer))
  const bytes = await readFile(dest)
  const { scene, animations, parser } = await new GLTFLoader().parseAsync(
    bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')
  assert.equal(animations.length,0)
  const doc = parser.json
  assert.equal(doc.buffers.length,1)
  assert(!doc.buffers[0].uri && !doc.skins && bytes.length<=1024*1024)
  if(tile){
    assert.equal(doc.images.length,3)
    assert.equal(doc.textures.length,3)
    assert.ok(doc.images.every(img=>img.mimeType==='image/png'&&!img.uri))
  }else assert(!doc.images&&!doc.textures)
  assert.equal(scene.children.length, source.children.length)
  let triangles = 0
  for (const [i, mesh] of scene.children.entries()) {
    const orig = source.children[i]
    assert(mesh.isMesh && !mesh.isSkinnedMesh && !mesh.geometry.index)
    assert.equal(mesh.name, orig.name)
    assert(mesh.matrix.equals(orig.matrix))
    for (const attr of ['position','normal']) {
      const data = mesh.geometry.attributes[attr].array
      assert(data.every(Number.isFinite))
      assert.deepEqual(data,orig.geometry.attributes[attr].array)
    }
    triangles += mesh.geometry.attributes.position.count/3
    const { material: mat } = mesh
    assert.equal(mat.name, orig.material.name)
    assert(mat.color.equals(orig.material.color))
    assert.equal(mat.metalness, orig.material.metalness)
    assert.equal(mat.roughness, orig.material.roughness)
    if(orig.material.map){
      assert.deepEqual(mesh.geometry.attributes.uv.array,orig.geometry.attributes.uv.array)
      verifyMaps(mat,orig.material)
    }else assert.equal(mat.map,null)
  }
  const bounds = new T.Box3().setFromObject(scene)
  assert(bounds.equals(new T.Box3().setFromObject(source)))
  const size = bounds.getSize(new T.Vector3()).toArray().map(n=>+n.toFixed(5))
  assert(size.every(n=>n>0 && n<=16))
  if (id==='key') assert(size[1]>.98 && size[1]<1.01 && size[0]>.46 && size[2]<.2)
  console.log(file, triangles, 'triangles', bytes.length, 'bytes', size)
  return {id, version, file, sha256:createHash('sha256').update(bytes).digest('hex'),
    size, triangles, license:tile?.preset?'MapSynth / '+tile.preset+' · local bake':'ThinkBeyond original',
    axes:'metres / +Y up / +Z front',...(tile?{label:tile.label}:{})}
}

// Re-import the actual files, but keep the last good bake intact if any recipe fails.
const generated = new URL('generated/',import.meta.url)
await mkdir(generated, {recursive:true})
const staging = await mkdtemp(new URL('bake-',generated))
try {
  const assets = []
  for (const [id,make] of Object.entries({key,stage,actor,marker,door,beacon,boat,floor,wall,starlight})) {
    assets.push(await exportVerified(id,make))
  }
  assets.push(await exportVerified('floor',()=>floor(true),glaze()))
  const catalogs = [['catalog.json',assets]]
  const index = process.argv.indexOf('--mapsynth')
  if (index !== -1) {
    assert.ok(process.argv[index+1],'请指定本机 MapSynth 源码目录')
    const binary = synthCompiler(process.argv[index+1])
    const extra = []
    for (const recipe of recipes) {
      extra.push(await exportVerified('floor',()=>floor(true),await grow(binary,recipe)))
    }
    catalogs.push(['mapsynth.json',extra])
  }
  for (const [name,entries] of catalogs) {
    const manifest = new URL(name,import.meta.url)
    if (process.argv.includes('--update-catalog')) {
      await writeFile(manifest,JSON.stringify(entries,null,2)+'\n')
    } else {
      assert.deepEqual(entries,JSON.parse(await readFile(manifest,'utf8')), 'Unexpected GLB revision in '+name)
    }
  }
  for (const [,entries] of catalogs) {
    for (const {file} of entries) await rename(join(staging,file),new URL(file,generated))
  }
} finally {
  await rm(staging,{recursive:true,force:true})
}
