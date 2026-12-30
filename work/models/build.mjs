// Authoring only. Bake transforms, merge by material, then verify the actual GLB.
import * as T from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

globalThis.FileReader = class {
  readAsArrayBuffer(blob) {
    blob.arrayBuffer().then(data => { this.result = data; this.onloadend() })
  }
}

const palette = {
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

async function exportVerified(id, make, version=1) {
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
  const buffer = await new GLTFExporter().parseAsync(source, {binary:true})
  const file = id + '-v' + version + '.glb'
  const dest = new URL('generated/' + file, import.meta.url)
  await writeFile(dest, new Uint8Array(buffer))
  const bytes = await readFile(dest)
  const { scene, animations, parser } = await new GLTFLoader().parseAsync(
    bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')
  assert.equal(animations.length,0)
  const doc = parser.json
  assert.equal(doc.buffers.length,1)
  assert(!doc.buffers[0].uri && !doc.images && !doc.textures && !doc.skins)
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
    assert.equal(mat.map,null)
  }
  const bounds = new T.Box3().setFromObject(scene)
  assert(bounds.equals(new T.Box3().setFromObject(source)))
  const size = bounds.getSize(new T.Vector3()).toArray().map(n=>+n.toFixed(5))
  assert(size.every(n=>n>0 && n<=16))
  if (id==='key') assert(size[1]>.98 && size[1]<1.01 && size[0]>.46 && size[2]<.2)
  console.log(file, triangles, 'triangles', bytes.length, 'bytes', size)
  return {id, version, file, sha256:createHash('sha256').update(bytes).digest('hex'),
    size, triangles, license:'ThinkBeyond original', axes:'metres / +Y up / +Z front'}
}

await mkdir(new URL('generated/',import.meta.url), {recursive:true})
const assets = [await exportVerified('key',key)]
const catalog = new URL('catalog.json',import.meta.url)
if (process.argv.includes('--update-catalog')) {
  await writeFile(catalog,JSON.stringify(assets,null,2)+'\n')
} else {
  assert.deepEqual(assets,JSON.parse(await readFile(catalog,'utf8')), 'Unexpected GLB revision')
}
