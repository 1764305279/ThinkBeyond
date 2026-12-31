// Modelling tools only. +Z faces the viewer, +Y points up. Each rigid piece has
// its own pivot. The Rust pose graph animates these pieces without a skeleton.
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { createHash } from 'node:crypto'
import { mkdir, writeFile, readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

globalThis.FileReader = class {
  readAsArrayBuffer(blob) {
    blob.arrayBuffer().then(data => { this.result = data; this.onloadend() })
  }
}

const scene = new T.Scene()
const surface = new T.MeshStandardMaterial({vertexColors:true, roughness:.58, metalness:0})
const milk = 0xfffaf2, white = 0xffffff, ink = 0x281c3e, cocoa = 0x521d37, red = 0xff324e
const pink = 0xff609e, blush = 0xff97a4, gold = 0xffb410, lemon = 0xffe632, orange = 0xff7019
const lime = 0x99eb35, leaf = 0x11b876, aqua = 0x23dfeb, blue = 0x3477ef, grape = 0x8140d7
const pi=Math.PI, half=pi/2, sides=[-1,1]
let pieces = []
function shape(color, g, x,y,z, rz=0, rx=0, ry=0) {
  g.deleteAttribute('uv')
  g.clearGroups()
  if(!g.index) g.setIndex(Array.from({length:g.attributes.position.count},(_,i)=>i))
  g.rotateX(rx).rotateZ(rz).rotateY(ry).translate(x,y,z)
  const c = new T.Color(color)
  const rgb = new Uint8Array(g.attributes.position.count * 4)
  for (let i=0;i<rgb.length;i+=4) rgb.set([Math.round(255*c.r),Math.round(255*c.g),Math.round(255*c.b),255],i)
  g.setAttribute('color',new T.Uint8BufferAttribute(rgb,4,true))
  pieces.push(g)
}
function bake(name) {
  const mesh = new T.Mesh(mergeGeometries(pieces),surface)
  mesh.name = name
  scene.add(mesh)
  pieces=[]
}
function oval(c,x,y,z,w,h,d,rz=0,rx=0,ry=0,n=16) {
  shape(c,new T.SphereGeometry(1,n,Math.max(6,n/2)).scale(w,h,d),x,y,z,rz,rx,ry)
}
function brick(c,x,y,z,w,h,d,r=0,rz=0,rx=0,ry=0) {
  shape(c,r ? new RoundedBoxGeometry(w,h,d,1,r) : new T.BoxGeometry(w,h,d),x,y,z,rz,rx,ry)
}
function tube(c,x,y,z,top,bottom,h,rz=0,rx=0,n=24) {
  shape(c,new T.CylinderGeometry(top,bottom,h,n),x,y,z,rz,rx)
}
function ring(c,x,y,z,r,t,rx=0,ry=0,n=32) {
  shape(c,new T.TorusGeometry(r,t,10,n),x,y,z,0,rx,ry)
}
function star(c,x,y,z,r,rot=0) {
  const path=new T.Shape()
  for(let i=0;i<10;i++){
    const a=pi*i/5, s=r*(i%2?.56:1)
    path[i?'lineTo':'moveTo'](Math.sin(a)*s,Math.cos(a)*s)
  }
  path.closePath()
  shape(c,new T.ExtrudeGeometry(path,{depth:r*.15,bevelSize:r*.06,bevelThickness:r*.06,bevelSegments:2}),x,y,z,rot)
}

// A very round courier, with crooked buck teeth and eyes that disagree.
oval(milk,0,.04,0,.75,.644,.625,0,0,0,36)
for(const s of sides) {
  oval(milk,.365*s,-.112,.266,.394,.326,.356,0,0,0,24)
  oval(blush,.486*s,-.121,.579,.135,.078,.024,s*.29,0,s*.34)
  for(const t of sides) oval(0xff5b83,.48*s+.028*t,-.116,.604,.012,.037,.01,-.35)
  const x=s*.253, y=s>0?.176:.14, f=s>0?1.07:.97
  oval(ink,x,y,.568,.218*f,.252*f,.122,s*.21,0,0,28)
  oval(white,x,y,.583,.198*f,.231*f,.124,s*.21,0,0,28)
  oval(ink,x-s*.044,y+s*.05,.697,.067,.092,.036,-.16)
  oval(white,x-s*.044-.016,y+s*.05+.038,.73,.022,.024,.009)
  oval(ink,.27*s,.452+.035*s,.417,.129,.035,.04,.43*s)
}
oval(cocoa,0,-.208,.593,.271,.193,.089,-.13,0,0,24)
oval(0xff5879,.043,-.289,.658,.151,.082,.031,.14)
for(const s of sides) brick(white,s*.066,-.126,.673,.122,.139,.042,.018,.085*s)
oval(pink,0,.004,.664,.086,.051,.052)
oval(white,-.028,.021,.709,.023,.012,.01)
bake('face')
oval(milk,0,.38,0,.183,.538,.134,0,0,0,24)
oval(blush,0,.427,.081,.116,.41,.069)
oval(0xff708c,0,.334,.125,.079,.247,.031)
bake('ear')
oval(milk,0,.026,0,.478,.483,.432,0,0,0,24)
oval(milk,0,-.128,-.493,.183,.178,.158)
bake('body')
oval(milk,0,-.137,0,.117,.235,.122)
oval(milk,0,-.308,.012,.137,.143,.14)
oval(milk,.085,-.275,.09,.068,.079,.074)
bake('paw')
for(const [i,c,accent] of [[0,red,lemon],[1,blue,orange],[2,leaf,lime]]) {
  oval(c,0,-.171,.002,.495,.327,.445,0,0,0,24)
  tube(accent,0,-.048,0,.491,.494,.072)
  for(const s of sides) brick(accent,.179*s,-.231,.414,.04,.21,.032,.014,-.24*s)
  // Capped condiment bottle in its own harness.
  for(const s of sides) {
    brick(c,s*.252,.157,-.037,.093,.09,.708,.04,0,-.34)
    brick(accent,s*.24,.169,-.365,.088,.433,.077,.026,-.138*s)
  }
  brick(c,0,.177,-.477,.427,.523,.226,.09)
  brick(milk,0,.151,-.599,.352,.279,.046,.032)
  tube(accent,0,.474,-.479,.138,.138,.101)
  tube(c,0,.572,-.479,.047,.09,.13)
  oval(orange,0,.132,-.631,.074,.099,.024,-.39)
  oval(leaf,.05,.237,-.633,.032,.061,.022,-.46)
  bake('suit'+i)
  oval(milk,0,-.058,0,.15,.185,.155)
  oval(accent,0,-.157,.048,.193,.176,.258)
  brick(c,0,-.259,.05,.375,.105,.51,.051)
  brick(milk,0,-.216,.068,.389,.065,.519,.03)
  for(const s of sides) brick(c,0,-.084,.182+.068*s,.22,.045,.049,.02,0,.5)
  bake('shoe'+i)
}
// Red sweatband, its two loose ends and hot-pepper lucky charm.
oval(red,0,.38,-.018,.674,.154,.558,0,0,0,32)
oval(lemon,0,.406,-.01,.673,.046,.551,0,0,0,32)
for(const s of sides) oval(red,.716,.399+.086*s,-.17,.319,.087,.083,.39*s)
star(lemon,-.01,.401,.547,.123,-.15)
bake('hat0')
// Fried egg and a pair of enormous round glasses.
for (let i=0;i<7;i++) oval(milk,.29*Math.sin(i*.9),.605,.093+.22*Math.cos(i*.9),.239,.084,.221)
oval(gold,0,.667,.178,.282,.192,.265)
oval(lemon,-.113,.752,.38,.07,.018,.023,.41)
for(const s of sides) ring(ink,s*.272,.152,.698,.253,.032)
brick(ink,0,.147,.696,.07,.042,.048)
bake('hat1')
// Coriander crown, a moustache and a single taped-on leaf.
for(let j=-2;j<=2;j++) {
  oval(j%2?leaf:lime,j*.118,.732-.026*Math.abs(j),.17,.094,.248,.096,-j*.368)
}
ring(leaf,0,.465,0,.487,.071,half)
for(const s of sides) oval(ink,s*.14,-.062,.713,.164,.056,.044,-s*.35)
bake('hat2')

tube(orange,0,.01,0,.179,.041,.48,0,0,16)
oval(orange,0,.228,0,.18,.086,.18)
for(const s of [-1,0,1]) oval(s?leaf:lime,s*.09,.384,0,.061,.165,.059,-s*.61)
for(const s of sides) brick(gold,s*.055,.04+s*.088,.123+s*.019,.124,.032,.02,.009)
bake('carrot')
oval(white,0,0,0,1,.015,1,0,0,0,20)
bake('shadow')
oval(white,0,0,0,1,1,1,0,0,0,10)
bake('puff')
brick(white,0,0,0,1,1,1)
bake('tile')
star(lemon,0,0,0,1)
bake('star')
for(let i=0;i<6;i++) oval(white,(i-2.5)*.84,Math.sin(i*1.7)*.28,0,1.26,1+Math.sin(i*3.8)*.39,1.08,0,0,0,12)
bake('cloud')

// Podium and track furniture.
tube(grape,0,-.28,0,1.81,1.77,.36,0,0,64)
tube(pink,0,-.134,0,1.875,1.84,.221,0,0,64)
tube(milk,0,-.029,0,1.838,1.838,.05,0,0,64)
tube(lemon,0,-.003,0,1.575,1.575,.012,0,0,64)
ring(gold,0,-.021,0,1.547,.029,half,0,64)
for(let j=0;j<40;j++) {
  const a=j*pi/20
  brick(j%2?ink:milk,1.871*Math.sin(a),-.154,1.871*Math.cos(a),.298,.12,.018,0,0,0,a)
}
bake('podium')
for(const s of sides) {
  brick(milk,s*3.895,.15,0,.39,.45,6,.101)
  for(const k of [-2,0,2]) brick(pink,s*3.895,.154,k,.41,.474,1.05,.091)
  brick(grape,s*3.895,-.311,0,.42,.48,6)
  brick(white,s*1.222,.009,0,.065,.017,3.1)
  brick(milk,s*3.571,.009,0,.115,.019,6)
}
bake('rail')
function chevron(x,y,z,sign,c,size=1) {
  for(const s of sides) brick(c,x+.21*s*size,y,z,.584*size,.205*size,.056,.027,-s*sign*.638)
}
for(const s of sides) brick(orange,s*1.019,.42,0,.23,.91,.66,.1)
brick(0xff385e,0,.465,0,2.09,.691,.532,.12)
for(const s of sides) chevron(s*.491,.474,.276,1,white,.855)
brick(lemon,0,.852,0,2.207,.112,.621,.047)
bake('hurdle')
for(const s of sides) brick(grape,s*1.11,1.12,0,.146,2.24,.54,.05)
brick(0x7351ed,0,1.754,0,2.37,1.309,.74,.177)
for(const s of sides) chevron(s*.481,1.72,.38,-1,white,.88)
brick(aqua,0,1.115,0,2.33,.14,.735,.068)
bake('gate')
brick(0xfa4563,0,1.21,0,2.096,2.42,1.19,.222)
for(const s of sides) {
  brick(milk,0,1.22,.596,1.544,.306,.081,.04,.785*s)
  for(const j of [0,1,2,3]) brick(ink,(j-1.5)*.529,1.21+s*.925,.597,.255,.158,.032)
}
bake('block')
brick(ink,0,.137,0,2.17,.27,2.263,.125)
brick(lime,0,.215,0,2.087,.173,2.192,.081)
for(const p of [-.45,.42]) for(const s of sides) brick(milk,s*.367,.305,p,.968,.043,.314,.015,0,0,-s*.624)
bake('spring')
// The entire hammer travels along X. Its floor guide telegraphs the swing.
brick(pink,0,1.116,0,1.571,2.02,1.245,.37)
for(const s of sides) {
  oval(ink,s*.295,1.32,.619,.072,.124,.042)
  oval(blush,s*.447,1.107,.623,.134,.066,.031)
}
oval(ink,0,1.032,.619,.108,.123,.043)
ring(lemon,0,1.117,0,.553,.065)
tube(ink,0,2.315,0,.094,.094,.481)
oval(lemon,0,2.577,0,.209,.19,.196)
bake('bumper')
for(const s of sides) {
  tube(pink,s*3.49,2.165,0,.253,.253,4.32)
  ring(lemon,s*3.49,3.01,0,.26,.072,half)
  oval(gold,s*3.49,4.227,0,.42,.42,.42)
}
brick(grape,0,3.627,0,7.074,.935,.35,.134)
for(let j=0;j<20;j++) for(let k=0;k<2;k++) brick((j+k)%2?white:ink,(j-9.5)*.346,3.463+.326*k,.178,.348,.329,.05)
star(lemon,0,3.7,.284,.656,.173)
bake('finish')

// Sky fair attractions.
for(const s of sides) {
  oval(milk,s*.32,1.27,0,.173,.599,.158,s*-.24)
  oval(blush,s*.32,1.27,.093,.103,.47,.093,s*-.24)
  oval(ink,s*.284,.132,.738,.058,.109,.072)
  oval(blush,s*.421,-.025,.682,.135,.073,.048)
}
oval(milk,0,0,0,.909,.964,.781,0,0,0,24)
oval(pink,0,-.021,.781,.075,.05,.049)
tube(gold,0,-1.442,0,.358,.304,.422)
for(const s of sides) tube(cocoa,s*.284,-1.021,0,.023,.023,.623,-s*.178)
bake('balloon')
for(let j=-3;j<=3;j++) brick(j%2?lemon:gold,j*.246,.61+Math.cos(j*5)*.122,.065, .234,1.43,.363,.051,-j*.084)
brick(red,0,-.244,0,1.827,1.495,.844,.184)
star(lemon,0,-.218,.461,.526,-.19)
bake('fries')
tube(aqua,0,0,0,.862,.621,1.929)
tube(milk,0,.958,0,.906,.939,.161)
tube(blue,0,1.061,0,.718,.718,.093)
tube(pink,.149,1.424,0,.104,.104,.835,-.317)
star(milk,0,0,.77,.459,.189)
bake('soda')
ring(orange,0,0,0,.797,.37)
ring(pink,0,0,.117,.795,.337)
for(let j=0;j<23;j++) {
  const a=j*2.4, d=.803+.171*Math.sin(j*17)
  brick([milk,lemon,aqua][j%3],Math.cos(a)*d,Math.sin(a)*d,.435,.183,.055,.052,.026,j)
}
bake('donut')
tube(white,0,1.793,0,.052,.052,3.586)
oval(lemon,0,3.667,0,.115,.115,.115)
for(let j=0;j<5;j++)for(let k=0;k<3;k++) brick((j+k)%2?ink:milk,.18+j*.275,3.394-k*.275,.087*Math.cos(j*1.51),.29,.277,.108)
bake('flag')
for(let j=0;j<6;j++) {
  const a=j*pi/3
  brick(j%2?milk:pink,Math.sin(a)*1.17,Math.cos(a)*1.17,0,.573,1.889,.232,.085,-a)
}
oval(lemon,0,0,.137,.476,.476,.177)
bake('mill')

const glb = await new GLTFExporter().parseAsync(scene,{binary:true})
const check = await new GLTFLoader().parseAsync(glb,'')
assert.equal(check.animations.length,0)
assert.equal(check.scene.children.length,scene.children.length)
const parts={}
for (const original of scene.children) {
  const mesh=check.scene.getObjectByName(original.name)
  assert(mesh?.isMesh && !mesh.isSkinnedMesh && !mesh.material.map)
  assert(mesh.matrix.equals(original.matrix) && mesh.material.vertexColors)
  assert.equal(mesh.material.roughness,surface.roughness)
  assert.equal(mesh.material.metalness,surface.metalness)
  assert(mesh.material.color.equals(surface.color))
  const g=mesh.geometry
  assert.deepEqual(g.index.array,original.geometry.index.array)
  for (const key of ['position','normal','color']) {
    const a=g.attributes[key], b=original.geometry.attributes[key]
    assert.equal(a.normalized,b.normalized)
    assert.equal(a.array.length,b.array.length)
    for(let i=0;i<a.array.length;i++) assert(Math.abs(a.array[i]-b.array[i])<.00001)
  }
  const box=new T.Box3().setFromObject(mesh)
  assert(box.equals(new T.Box3().setFromObject(original)))
  parts[mesh.name]={triangles:g.index.count/3,bounds:[...box.min,...box.max].map(x=>+x.toFixed(4)||0)}
}
const catalog={id:'rabbit-party',version:1,file:'rabbit-party-v1.glb',source:'ThinkBeyond original geometry',
  axes:'+Y up, +Z front',sha256:createHash('sha256').update(Buffer.from(glb)).digest('hex'),parts}
const index=new URL('catalog.json',import.meta.url)
if(process.argv.includes('--update')) await writeFile(index,JSON.stringify(catalog,null,2)+'\n')
else assert.deepEqual(catalog,JSON.parse(await readFile(index,'utf8')))
const output=new URL('../../outputs/',import.meta.url)
await mkdir(output,{recursive:true})
await writeFile(new URL(catalog.file,output),new Uint8Array(glb))
console.log('Verified GLB round trip:',Object.keys(parts).length,'parts,',glb.byteLength,'bytes')
