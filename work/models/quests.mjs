// Original low-poly sets. The meshes have local origins and are instanced by Rust.
// Run node work/models/quests.mjs to regenerate both self-contained GLBs.
import {Mesh, MeshStandardMaterial, REVISION, TorusGeometry} from 'three'
import {createHash} from 'node:crypto'
import {mkdirSync, writeFileSync} from 'node:fs'
import {join, resolve} from 'node:path'
import {execFileSync} from 'node:child_process'
import {Shapes, explorer} from './shapes.mjs'
import {defaultCharacter, exportVerified} from './assets.mjs'

globalThis.FileReader ??= class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer()
    this.onloadend()
  }
}

const gold = '#ffbd43', cream = '#fff3cd', ocean = '#247e98', coral = '#ec5146'
const dark = '#183850', mint = '#5cf9d4'
const pi = Math.PI
function landscape(m, coast) {
  const stones = coast ? ['#e8c88a','#f3d397','#edce8c'] : ['#709998','#779f9b','#85aba1']
  m.box(coast ? '#a9664d' : '#3a5863', [0,-.76,0], [14,1.35,14])
  m.box(coast ? '#c58f57' : '#456c70', [0,-.16,0], [14,.28,14])
  for (let x=-3;x<=3;x++) for (let z=-3;z<=3;z++) {
    const n = Math.abs(17*x+31*z+11*x*z)
    m.box(stones[n%3],[2*x,-.07,2*z],[1.984,.14,1.984])
    if (n%4===1) m.box(coast?'#ffe4b0':'#94b9ab',[2*x+.14,.003,2*z],[.48,.006,.063],[0,n,0])
  }
  for (let i=-6;i<=6;i++) for(const k of [-1,1]){
    const trim = i%3 ? (coast?'#a45d3b':'#3d6666') : gold
    m.box(trim,[k*6.91,.015,i],[.16,.035,.96])
    m.box(trim,[i,.015,k*6.91],[.96,.035,.16])
  }
  // Beyond the platform the silhouettes and wave crests give parallax on turns.
  m.box(coast ? '#259db0' : '#326f83',[0,-1.65,0],[128,.4,128])
  for(let i=0;i<130;i++){
    const a=2.4*i, d=10+i*13%29
    m.box(i%3 ? (coast?'#70dcd1':'#65acb5') : '#c7f3df',
      [Math.cos(a)*d,-1.438,Math.sin(a)*d],[.5+i%4,.02,.08+(i%4)*.08])
  }
  for (let i=0;i<24;i++){
    const a=i*2.4, d=16+i*7%26, x=Math.cos(a)*d, z=Math.sin(a)*d
    const h=1+(i*11%7)*.69
    m.gem(i%2?'#406883':'#465972',[x,-1.3,z],[2+h*.3,h,2.4],[.15,a,.18])
    m.gem(coast?'#77ae6c':'#397765',[x,h*.58-1.08,z],[1.95,h*.4,1.7],[0,a,0])
    if (i%3===0) {
      m.drum('#414e59',[x,h-.4,z],.26,.36,2.8,6)
      for(let j=0;j<3;j++)m.drum(j===2?'#83b568':'#268671',[x,h+.35+j*.83,z],0,1.67-j*.33,2.3,7)
    }
  }
  for (let i=0;i<18;i++) {
    const a=2.4*i,d=23+(i%5)*3
    for (let j=-1;j<=1;j++)
      m.gem('#fff9e6',[Math.cos(a)*d+j*1.7,5+i%6-.3*Math.abs(j),Math.sin(a)*d],[2.6,j===0?1.45:.83,1.68])
  }
  for(const x of [-1,1])for(const z of [-1,1]){
    const X=x*7.52,Z=z*7.52
    m.drum(dark,[X,-.56,Z],.72,1,1.96,8)
    if (coast) {
      m.drum('#9a5033',[X,1.65,Z],.15,.26,3.3,7,[0,0,x*.16])
      for(let i=0;i<8;i++){
        const a=i*pi/4
        m.gem(i%2?'#20825c':'#57a84e',[X-.25*x+Math.sin(a)*.84,3.3,Z+Math.cos(a)*.84],[.43,.24,1.52],[.16,a,0])
      }
    } else {
      m.box('#34536a',[X,1.3,Z],[.94,2.6,.94])
      for(const y of [.55,2.4,2.7])m.box(y===2.4?gold:'#77a294',[X,y,Z],[1.15,.18,1.15])
      m.gem(mint,[X,3.14,Z],[.36,.79,.36])
    }
    for(let i=0;i<8;i++){
      const a=2.4*i
      m.gem(i%2?'#70b459':'#248066',[(6.56-i*.58)*x,.11,6.72*z],[.42,.18,.15],[0,a,.55])
      if(i%2)m.gem(coast?coral:cream,[(6.55-i*.58)*x,.27,6.72*z],[.13,.13,.13])
    }
  }
}

function wall(m,coast) {
  const stone=coast?'#a35335':'#324e63', cap=coast?'#ffdc84':'#83b7a9'
  m.box(stone,[0,1,0],[3.7,2,.5])
  for(const side of [-1,1]) for(let i=-2;i<=2;i++){
    for(let j=0;j<3;j++)
      m.box(j%2?stone:(coast?'#c16a42':'#45677a'),[i*.73,.39+.59*j,side*.252],[.701,.565,.047])
    m.box(cap,[i*.73,2,0],[.726,.2,.56])
    if(i%2===0)m.box(gold,[i*.73,1,side*.28],[.24,.24,.028],[0,0,.785])
  }
}

function key(m) {
  m.add(new TorusGeometry(.24,.086,6,12),gold,[0,1.35,0])
  m.box(gold,[0,.79,0],[.15,.74,.15])
  m.box(cream,[0,1,0],[.26,.082,.18])
  for(const y of [.49,.71])m.box(gold,[.142,y,0],[.32,.123,.15])
  m.gem(mint,[0,1.35,0],[.12,.16,.1])
}
function gate(m,open) {
  for(const x of [-.94,.94]){
    m.box('#244059',[x,1.32,0],[.38,2.64,.63])
    for(const y of [.2,2.25,2.61])m.box(gold,[x,y,0],[.46,.16,.72])
    for(const s of [-1,1])m.box(open?mint:'#689589',[x,1.34,s*.32],[.09,1.43,.05])
  }
  m.box('#244059',[0,2.56,0],[2.35,.4,.6])
  m.box(gold,[0,2.8,0],[2.39,.1,.69])
  m.gem(open?mint:gold,[0,2.54,0],[.32,.31,.56])
  if (!open){
    for(let i=-2;i<=2;i++)m.box(i%2?'#954637':'#b95538',[i*.302,1.2,0],[.295,2.4,.24])
    for(const s of [-1,1]){
      m.box(gold,[0,1.12,s*.15],[1.53,.12,.075])
      m.box('#452f44',[0,1.12,s*.2],[.5,.5,.1],[0,0,.785])
      m.gem(gold,[0,1.15,s*.28],[.14,.16,.065])
    }
  }
}
function beacon(m,on) {
  m.drum(dark,[0,.12,0],.56,.66,.24,10)
  for(let i=0;i<4;i++)m.drum(i%2?coral:cream,[0,.45+i*.46,0],.464-i*.05,.514-i*.05,.46,10)
  m.drum(dark,[0,2.11,0],.53,.51,.12,10)
  m.drum(on?'#fff568':'#506582',[0,2.44,0],.35,.35,.55,8)
  for (let i=0;i<4;i++)m.drum(dark,[Math.cos(i*pi/2)*.35,2.44,Math.sin(i*pi/2)*.35],.025,.025,.57,5)
  m.drum(coral,[0,2.9,0],.075,.56,.43,10)
  m.gem(on?gold:dark,[0,3.22,0],[.13,.2,.13])
  if(on)for(let i=0;i<6;i++)m.gem('#ffeb69',[Math.cos(i*pi/3)*.72,2.44,Math.sin(i*pi/3)*.72],[.088,.12,.088])
}
function boat(m) {
  m.drum(coral,[0,.31,0],1.38,.95,.52,8,null,.49)
  m.drum(cream,[0,.6,0],1.41,1.39,.14,8,null,.49)
  m.box(cream,[0,1.01,0],[1.3,.74,.84])
  for(const s of [-1,1]) m.box(ocean,[0,1.13,s*.43],[1.18,.36,.05])
  m.box(coral,[0,1.45,0],[1.53,.14,1.08])
  m.drum(dark,[0,1.91,0],.036,.046,.85,6)
  m.box(gold,[.275,2.17,0],[.55,.35,.05])
}
function ring(m,on){
  const c=on?mint:cream
  m.drum(dark,[0,.027,0],.72,.76,.05,16)
  m.drum(c,[0,.061,0],.67,.67,.02,16)
  m.drum(on?'#177468':ocean,[0,.078,0],.57,.57,.02,16)
  for(const x of [-.13,.13])m.box(c,[x,.093,0],[.39,.015,.085],[0,x<0?.62:-.62,0])
}
async function buildPack(id) {
  const coast = id==='coast1'
  return exportVerified(source=>{
    const material=new MeshStandardMaterial({vertexColors:true,metalness:0,roughness:1})
    function add(name,make){
      const m=new Shapes()
      const geometry=make(m) ?? m.finish()
      const mesh=new Mesh(geometry,material)
      mesh.name=name
      source.add(mesh)
    }
    add('ground',m=>landscape(m,coast))
    add(id,()=>explorer({...defaultCharacter,height:1.55,coat:coast?'#1479ac':'#21b49a'}))
    add('wall',m=>wall(m,coast))
    add('item',m=>coast?beacon(m,false):key(m))
    if (coast) add('lit',m=>beacon(m,true))
    if (!coast) add('locked',m=>gate(m,false))
    add('exit',m=>coast?boat(m):gate(m,true))
    add('pad',m=>ring(m,false))
    add('saved',m=>ring(m,true))
  })
}

const root=resolve(import.meta.dirname,'../..')
const out=resolve(process.argv[2]||join(root,'outputs/quests'))
mkdirSync(out,{recursive:true})
const assets=[]
for (const id of ['ruins1','coast1']){
  const {buffer,size,ids,triangles}=await buildPack(id)
  const bytes=Buffer.from(buffer)
  const sha256=createHash('sha256').update(bytes).digest('hex')
  const file=id+'.glb'
  writeFileSync(join(out,file),bytes)
  assets.push({id,version:1,sha256,file,size,nodes:ids,triangles})
}
if(!process.argv.includes('--build'))execFileSync('cargo',['run','--locked','-q','-p','weft-model','--example','verify','--',...assets.map(a=>join(out,a.file))],{cwd:root,stdio:'inherit'})
writeFileSync(join(out,'manifest.json'),JSON.stringify({
  version:1,source:['quests.mjs','shapes.mjs','assets.mjs'],generator:'Three.js r'+REVISION,
  rights:'思无界原创模型，遵循项目授权。',units:'m',up:'+Y',front:'+Z',handedness:'right',assets
},null,2)+'\n')
