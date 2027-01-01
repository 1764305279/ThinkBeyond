// Studio-scale rigid toys. Units are relative to a 2.2-unit turret plinth.
// Each mesh has a local posing origin and its own place in the GLB showroom.
import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'

globalThis.FileReader=class {
  async readAsArrayBuffer(blob){this.result=await blob.arrayBuffer();this.onloadend()}
}
const scene=new T.Scene()
const clay=new T.MeshStandardMaterial({vertexColors:true,roughness:.64,metalness:0})
const pi=Math.PI, sides=[-1,1], ink=0x291e3a, cocoa=0x742e32, tan=0xcb733a, caramel=0xffae48
const sky=0x54dafa, ice=0x91ffff, navy=0x263362, suit=0x39437e, blue=0x286aff
const white=0xfffaff, paper=0xffedcc, peach=0xffb69b, rose=0xf93d61, red=0xf8213e
const pink=0xff7699, tomato=0xff532f, gold=0xffac0c, yellow=0xffda17, leaf=0x51d139, violet=0x9742e4
let parts=[]
function shape(color,g,x,y,z,rz=0,rx=0,ry=0){
  g.deleteAttribute('uv')
  g.clearGroups()
  if(!g.index)g.setIndex(Array.from({length:g.attributes.position.count},(_,i)=>i))
  g.rotateX(rx).rotateZ(rz).rotateY(ry).translate(x,y,z)
  g.computeBoundingSphere()
  parts.push({g,c:new T.Color(color)})
}
function ball(c,x,y,z,a,b=a,d=a,...rot){
  const n=a>.48?26:14
  shape(c,new T.SphereGeometry(1,n,Math.ceil(n*.68)).scale(a,b,d),x,y,z,...rot)
}
function box(c,x,y,z,a,b,d,r=.05,...rot){
  shape(c,r?new RoundedBoxGeometry(a,b,d,1,r):new T.BoxGeometry(a,b,d),x,y,z,...rot)
}
function drum(c,x,y,z,t,b,h,rz=0,rx=0,n=26){shape(c,new T.CylinderGeometry(t,b,h,n),x,y,z,rz,rx)}
function rim(c,x,y,z,r,t,rx=0){shape(c,new T.TorusGeometry(r,t,9,30),x,y,z,0,rx)}
function star(c,x,y,z,r){
  const path=new T.Shape()
  for(let i=0;i<10;i++){
    const l=r*(i%2?.48:1),a=i*pi/5
    path[i?'lineTo':'moveTo'](l*Math.sin(a),l*Math.cos(a))
  }
  path.closePath()
  shape(c,new T.ExtrudeGeometry(path,{depth:r*.18,bevelSize:r*.048,bevelThickness:r*.05,bevelSegments:1}),x,y,z)
}
function bake(name){
  // Bake soft contact shadows from nearby pieces into vertex colour.
  const p=new T.Vector3(),v=new T.Vector3(),n=new T.Vector3()
  for(const {g,c} of parts){
    const rgb=new Uint8Array(g.attributes.position.count*4)
    for(let i=0;i<g.attributes.position.count;i++){
      p.fromBufferAttribute(g.attributes.position,i)
      n.fromBufferAttribute(g.attributes.normal,i)
      let occ=0
      for(const other of parts){
        if(other.g===g)continue
        const s=other.g.boundingSphere
        v.subVectors(s.center,p)
        const d=Math.max(.001,v.length())
        occ+=Math.max(0,v.dot(n)/d)*Math.min(1,(s.radius/d)**3)*.33
      }
      const f=1-Math.min(.38,occ)
      rgb.set([c.r,c.g,c.b].map(q=>Math.round(q*255*f)).concat(255),4*i)
    }
    g.setAttribute('color',new T.Uint8BufferAttribute(rgb,4,true))
  }
  const mesh=new T.Mesh(mergeGeometries(parts.map(({g})=>g)),clay)
  assert(mesh.geometry.attributes.position.count<65535)
  mesh.name=name
  const i=scene.children.length
  mesh.position.set((i%5-2)*4.4,0,Math.floor(i/5)*5)
  scene.add(mesh)
  parts=[]
}
function eyes(x,y,z,r,angry=true){
  for(const s of sides){
    ball(white,s*x,y,z,r,r*1.12,r*.78)
    ball(ink,s*(x-r*.23),y-.02,z+r*.735,r*.42,r*.58,r*.17)
    ball(white,s*(x-r*.23)+r*.12,y+r*.15,z+r*.9,r*.106)
    if(angry)box(ink,s*(x+.015),y+r*.91,z+r*.55,r*1.95,r*.45,r*.54,.043,s*.39)
  }
}
function shoes(c,y=.12){for(const s of sides)ball(c,s*.33,y,.15,.27,.135,.38)}
function tie(y,z){
  box(red,0,y-.13,z,.165,.325,.08,.04,-.17)
  box(rose,0,y+.07,z+.025,.196,.176,.13,.035,.7)
}
// Duck has a cavernous orange megaphone beak and a very short fuse.
shoes(gold)
ball(white,0,.46,0,.61,.47,.54)
tie(.54,.55)
ball(yellow,0,1.09,0,.88,.78,.742)
for(const s of sides){
  ball(yellow,s*.72,.56,0,.23,.42,.33,-s*.81)
  ball(0xff9229,s*.595,1.045,.538,.126,.07,.068)
}
ball(yellow,-.1,1.83,-.06,.136,.262,.151,.61)
ball(yellow,.095,1.8,.014,.122,.23,.11,-.36)
drum(red,0,1.57,0,.65,.838,.166,0,0)
for(let i=0;i<2;i++)ball(red,.73+i*.12,1.59-i*.15,-.24,.427,.106,.127,i?-.49:.38)
eyes(.32,1.31,.623,.285)
ball(0xff7216,0,.892,.767,.49,.349,.218)
ball(0x602035,0,.91,.914,.406,.278,.116)
ball(rose,0,.779,1.012,.252,.128,.058)
ball(gold,0,1.088,.982,.462,.116,.167)
ball(0xff8610,0,.653,.893,.362,.079,.101)
bake('duck')
// Unbothered capybara wearing a citrus fruit and mirrored sunglasses.
shoes(cocoa)
ball(tan,0,.625,0,.72,.61,.57)
box(0xdc8b4c,0,1.18,0,1.535,1.285,1.237,.46)
for(const s of sides){
  ball(tan,s*.599,1.7,0,.173,.213,.128,-s*.3)
  ball(cocoa,s*.599,1.731,.082,.105,.123,.072)
  ball(tan,s*.615,.52,.265,.209,.318,.235,s*.53)
  box(ink,s*.38,1.39,.635,.69,.397,.178,.115,s*.035)
  box(0x636e97,s*.38-.1,1.44,.735,.08,.24,.024,.01,-.61)
  ball(cocoa,s*.112,1.096,.923,.049,.062,.03)
}
box(ink,0,1.41,.65,.266,.079,.12)
ball(0x9a5337,0,.989,.638,.48,.299,.291)
box(ink,0,.915,.934,.306,.039,.022,.01)
ball(0xff770b,0,1.99,0,.299,.258,.299)
ball(leaf,.122,2.23,.02,.198,.058,.121,.38)
rim(ice,0,.391,0,.7,.123,pi/2)
bake('capy')
// Keyboard cat, bent ears, neon gaming headset.
shoes(navy)
ball(violet,0,.552,0,.646,.58,.583)
ball(0xffa84c,0,1.191,0,.852,.721,.72)
for(const s of sides){
  drum(tan,s*.556,1.755,0,.037,.335,.597,-s*.31,0,4)
  drum(pink,s*.56,1.76,.105,.028,.222,.421,-s*.31,0,4)
  ball(paper,s*.176,1.052,.678,.229,.175,.124)
  ball(navy,s*.838,1.227,0,.181,.367,.32)
  ball(ice,s*.93,1.227,0,.121,.252,.224)
  for(let k=0;k<2;k++)box(cocoa,s*.645,1.055-k*.106,.546,.428,.039,.051,.015,s*(.09-.2*k))
}
eyes(.311,1.362,.61,.217)
ball(rose,0,1.144,.79,.094,.073,.066)
box(navy,0,.491,.717,1.624,.561,.168,.08,-.096,-.32)
for(let i=-3;i<=3;i++)for(let j=-1;j<=1;j++)box(j===0&&i===0?rose:ice,i*.21,.49+j*.145-i*.021,.836-j*.052,.166,.11,.079,.025,-.096,-.32)
bake('cat')
// Martial arts chicken with heavyweight boxing gloves.
shoes(gold)
ball(white,0,.846,0,.752,.833,.696)
for(const s of [-1,0,1])ball(red,s*.175,1.66-s*s*.065,0,.144,.254,.151,-s*.45)
ball(rose,0,.755,.671,.143,.262,.111)
eyes(.252,1.241,.547,.208)
drum(gold,0,1.001,.78,0,.253,.362,0,pi/2,6)
for(const s of sides){
  ball(red,s*.662,.706,.462,.344,.354,.356)
  ball(rose,s*.463,.646,.689,.165,.182,.162)
  box(white,s*.676,.438,.441,.41,.155,.388,.062)
}
bake('chick')
for(const [i,c] of [gold,sky,violet,red].entries()){
  drum(cocoa,0,.153,0,1.055,1.187,.299)
  drum(0xb76545,0,.562,0,.889,1.023,.773)
  for(let j=0;j<12;j++){
    const a=j*pi/6
    box(j%2?0xe89c52:0xffb865,Math.sin(a)*.969,.614,Math.cos(a)*.969,.461,.694,.119,.032,0,0,a)
  }
  drum(c,0,.301,0,1.095,1.114,.135)
  drum(cocoa,0,.989,0,1.16,1.092,.194)
  drum(c,0,1.09,0,1.157,1.16,.175)
  drum(paper,0,1.201,0,1.104,1.16,.062)
  drum(c,0,.687,1.068,.348,.348,.113,0,pi/2)
  star(white,0,.697,1.126,.25)
  bake(['squawk','ice','keys','coop'][i])
}
function feet(c){for(const s of sides)ball(c,s*.303,.139,.08,.214,.148,.267)}
feet(cocoa)
box(paper,0,.905,0,1.212,1.404,.462,.123)
box(red,0,1.488,0,1.214,.267,.479,.069)
for(const s of sides)box(navy,s*.324,1.601,.04,.105,.298,.332,.044)
eyes(.252,1,.225,.206)
box(cocoa,0,.607,.242,.359,.088,.071,.025,.119)
for(const s of sides)ball(rose,s*.671,.72,0,.171,.173,.184)
bake('todo')
feet(navy)
box(0x1c945a,0,.987,0,1.013,1.523,.402,.177,.092)
box(0x89ff59,0,.983,.16,.903,1.292,.159,.124,.092)
eyes(.229,1.127,.224,.196,false)
ball(ink,.024,.73,.256,.173,.21,.056)
ball(rose,.039,.655,.321,.132,.075,.037)
ball(red,.496,1.625,.153,.319)
box(white,.496,1.625,.47,.095,.276,.044)
bake('phone')
feet(ink)
box(ink,0,1.47,0,.69,.522,.343,.103)
box(0x995538,0,.923,0,1.666,1.336,.885,.142)
box(cocoa,0,1.156,.103,1.724,.858,.84,.093)
for(const s of sides)box(gold,s*.535,.765,.483,.231,.314,.147,.04)
eyes(.31,1.182,.524,.25)
box(white,0,.657,.479,.586,.134,.073,.036)
bake('case')
box(white,0,.851,0,1.566,1.067,.284,.12)
for(const s of sides){
  box(sky,s*.389,1.14,.176,.906,.092,.077,.04,s*.557)
  for(let j=0;j<3;j++)ball(paper,s*(.99-j*.039),.784+j*.158,0,.354,.119,.104,s*(.22+j*.273))
}
eyes(.257,.884,.181,.222)
ball(red,0,.564,.15,.093)
bake('mail')
// All-hands pig boss, tailored suit, ridiculous crown and an actual pizza.
shoes(ink)
box(navy,0,.703,0,1.655,1.134,1.134,.316)
box(white,0,.723,.533,.683,1.036,.174,.084)
tie(.743,.668)
for(const s of sides){
  box(suit,s*.42,.673,.565,.42,.962,.193,.075,-s*.339)
  ball(suit,s*.926,.781,.097,.322,.473,.38,s*.417)
  ball(pink,s*.798,2.187,0,.327,.399,.255,-s*.576)
  ball(0xda406e,s*.811,2.244,.19,.206,.239,.128,-s*.576)
}
ball(0xff93ad,0,1.71,0,1.097,.925,.878)
eyes(.398,1.967,.759,.293)
ball(ink,0,1.327,.666,.423,.239,.15)
box(white,0,1.326,.811,.584,.123,.084,.04)
ball(rose,0,1.625,.952,.543,.324,.228)
for(const s of sides)ball(cocoa,s*.189,1.65,1.151,.079,.126,.048)
drum(gold,0,2.595,0,.511,.474,.274)
for(let i=0;i<6;i++){
  const a=i*pi/3
  drum(yellow,Math.sin(a)*.421,2.816,Math.cos(a)*.421,.063,.232,.406,0,0,5)
  ball(gold,Math.sin(a)*.421,3.026,Math.cos(a)*.421,.096)
}
ball(red,0,2.62,.507,.123)
ball(pink,.982,.745,.515,.299)
ball(pink,-1.023,.909,.57,.311)
drum(caramel,-1.097,1.106,.783,.63,.63,.177,-.37,1.02)
drum(yellow,-1.062,1.168,.882,.543,.543,.062,-.37,1.02)
for(let i=0;i<6;i++){
  const a=i*pi/3
  ball(red,-1.042+Math.sin(a)*.383,1.208+Math.cos(a)*.164,.964-Math.cos(a)*.298,.097,.071,.097)
}
bake('boss')
// Clock-out gate. The dial reads six.
box(0xe88b47,0,1.064,0,2.733,2.224,1.556,.196)
box(paper,0,1.054,.137,2.493,2.102,1.441,.165)
box(cocoa,0,.625,.84,1.271,1.539,.214,.356)
box(ink,0,.551,.943,.948,1.25,.187,.28)
for(const s of sides){
  box(tomato,s*.978,.868,.911,.299,1.737,.235,.039)
  drum(red,s*1.066,2.243,0,.08,.809,1.11,0,0,8)
  ball(gold,s*1.066,2.833,0,.139)
}
box(tomato,0,2.092,0,3.127,.313,2.083,.102)
drum(red,0,2.603,0,.28,1.589,1.052,0,0,8)
drum(cocoa,0,2.142,.917,.707,.707,.263,0,pi/2)
drum(white,0,2.142,1.067,.581,.581,.129,0,pi/2)
box(navy,0,2.202,1.164,.092,.758,.097,.039)
ball(red,0,2.142,1.205,.107)
drum(gold,0,3.393,0,.045,.045,.938)
box(rose,.436,3.627,0,.803,.411,.087)
bake('gate')
const output=new URL('../../outputs/',import.meta.url)
await mkdir(output,{recursive:true})
const file='clockout-v1.glb',target=new URL(file,output)
const bytes=await new GLTFExporter().parseAsync(scene,{binary:true})
await writeFile(target,new Uint8Array(bytes))
const disk=await readFile(target)
const read=await new GLTFLoader().parseAsync(disk.buffer.slice(disk.byteOffset,disk.byteOffset+disk.length),'')
assert.equal(read.scene.children.length,scene.children.length)
assert.equal(read.animations.length,0)
const models={}
for(const src of scene.children){
  const m=read.scene.getObjectByName(src.name)
  assert(m.isMesh&&!m.isSkinnedMesh&&!m.material.map&&m.material.vertexColors)
  assert(m.matrix.equals(src.matrix)&&m.material.color.equals(clay.color))
  assert.equal(m.material.metalness,clay.metalness)
  assert.equal(m.material.roughness,clay.roughness)
  assert.deepEqual(m.geometry.index.array,src.geometry.index.array)
  for(const k of ['position','normal','color']){
    const a=src.geometry.attributes[k],b=m.geometry.attributes[k]
    assert.equal(a.normalized,b.normalized)
    assert.equal(a.count,b.count)
    assert(a.array.every((v,i)=>Math.abs(v-b.array[i])<.00001))
  }
  const bounds=new T.Box3().setFromObject(m)
  assert(bounds.equals(new T.Box3().setFromObject(src)))
  models[m.name]={triangles:m.geometry.index.count/3,bounds:[...bounds.min,...bounds.max].map(v=>+v.toFixed(4))}
}
const catalog={id:'clockout',version:1,file,source:'ThinkBeyond original geometry',axis:'+Y up / +Z front',
  sha256:createHash('sha256').update(disk).digest('hex'),models}
const manifest=new URL('catalog.json',import.meta.url)
if(process.argv.includes('--update'))await writeFile(manifest,JSON.stringify(catalog,null,2)+'\n')
else assert.deepEqual(catalog,JSON.parse(await readFile(manifest,'utf8')))
console.log('Verified',Object.keys(models).length,'meshes,',disk.length,'bytes')
