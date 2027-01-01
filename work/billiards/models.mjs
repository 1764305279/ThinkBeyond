// ThinkBeyond · original, editable, metre-scale pool hall. All transforms are
// baked once here. Only the verified GLB is needed by the offline player.
import {
  BoxGeometry, BufferGeometry, CircleGeometry, Color, CylinderGeometry, Euler,
  Float32BufferAttribute, Matrix4, Mesh, MeshStandardMaterial, Path, PlaneGeometry,
  REVISION, RingGeometry, Shape, ShapeGeometry, SphereGeometry
} from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {createHash} from 'node:crypto'
import {mkdirSync, writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {resolve, join} from 'node:path'
import {exportVerified} from '../models/assets.mjs'

globalThis.FileReader ??= class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer()
    this.onloadend()
  }
}

const pi = Math.PI, tau = pi * 2
const width = .635, length = 1.27, radius = .028575, hole = .062
const brass = '#d9a660', gold = '#f0cc86', bronze = '#91603b', ink = '#181418'
const wood = '#613329', walnut = '#381e1b', leather = '#231919'
const flat = [-pi/2, 0, 0]
const sides = [-1, 1]

// Keep the source normals so that turned parts and the ball shade smoothly.
class MeshBuilder {
  parts = []
  frame = new Matrix4()

  at(position, yaw, draw) {
    const parent = this.frame
    this.frame = parent.clone().multiply(new Matrix4().makeRotationY(yaw).setPosition(...position))
    draw()
    this.frame = parent
  }

  add(geometry, paint, position = [0,0,0], rotation = [0,0,0]) {
    const vertices = geometry.getAttribute('position')
    const colors = []
    const solid = typeof paint === 'function' ? null : new Color(paint)
    for (let i=0; i<vertices.count; i++) {
      const color = solid ?? paint(vertices.getX(i), vertices.getY(i), vertices.getZ(i))
      colors.push(color.r, color.g, color.b)
    }
    geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
    geometry.deleteAttribute('uv')
    geometry.applyMatrix4(new Matrix4().makeRotationFromEuler(new Euler(...rotation)).setPosition(...position))
    geometry.applyMatrix4(this.frame)
    this.parts.push(geometry.index ? geometry.toNonIndexed() : geometry)
  }

  box(paint, position, dimensions, rotation) {
    this.add(new BoxGeometry(...dimensions), paint, position, rotation)
  }

  turn(paint, position, top, bottom, height, sides = 16) {
    this.add(new CylinderGeometry(top, bottom, height, sides), paint, position)
  }

  face(paint, a, b, c, d) {
    const geometry = new BufferGeometry()
    const vertices = [...a,...b,...c]
    if (d) vertices.push(...a,...c,...d)
    geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3))
    geometry.computeVertexNormals()
    this.add(geometry, paint)
  }

  finish() {
    const geometry = mergeGeometries(this.parts)
    const {position, normal, color} = geometry.attributes
    for (let i=0; i<position.count; i++) {
      const n = Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i))
      if (!(Math.abs(n-1)<.001)) throw new Error('网格法线异常')
    }
    if (!color.array.every(x=>x>=0 && x<=1)) throw new Error('顶点色异常')
    return geometry
  }
}

function felt(m) {
  const x = width+.07, z = length+.07
  const cloth = new Shape().moveTo(-x,-z).lineTo(x,-z).lineTo(x,z).lineTo(-x,z).closePath()
  for (const i of sides) for (const j of [-1,0,1]) {
    cloth.holes.push(new Path().absarc(i*width, j*length, hole, 0, tau, true))
  }
  m.add(new ShapeGeometry(cloth, 24), '#0c9281', [0,0,0], flat)
}

// A rail is drawn in local +Z. The slanted jaw ends clear the six leather liners.
function rail(m) {
  const span = width-.097
  const profile = [
    [.012,.0005,.078], [0,.034,.084], [.002,.038,.083], [.009,.042,.079],
    [.039,.044,.054], [.045,.042,.049], [.045,.0005,.049]
  ]
  const cloth = ['#07584f','#0a7364','#1a9e89','#108774','#0d695e','#06352e']
  const points = ([z,y,gap]) => [[gap-width,y,z],[width-gap,y,z]]
  for (let i=0; i<profile.length-1; i++) {
    const [a,b] = points(profile[i]), [d,c] = points(profile[i+1])
    m.face(cloth[i], a,d,c,b)
  }
  for (const s of sides) {
    const [a,b,c,d,e,f,g] = profile.map(([z,y,gap])=>[s*(width-gap),y,z])
    const cap = (...v)=>m.face('#086257', ...(s>0 ? v : v.reverse()))
    cap(a,b,c,g)
    cap(g,c,d,e)
    cap(g,e,f)
  }

  // Satin walnut with longitudinal grain, paired brass lines and pearl sights.
  m.box(wood,[0,.011,.096],[span*2,.064,.102])
  m.add(new PlaneGeometry(span*2,.102,9,14),(x,y)=>{
    const grain = Math.sin(420*y + 1.6*Math.sin(6*x+13*y))
    return new Color('#723d2c').multiplyScalar(.88 + grain*.17 + Math.cos(y*78)*.08)
  },[0,.0431,.096],flat)
  for (const z of [.051,.137]) {
    m.box(brass,[0,.0433,z],[2*span,.0004,.0024])
    m.box(walnut,[0,.0433,z-.003],[2*span,.0004,.001])
  }
  for (const x of [-width/2,0,width/2]) {
    for (const [material,y,w] of [[ink,.0436,.011],[gold,.044,.0085],['#ffeed2',.0444,.0065]]) {
      m.box(material,[x,y,.094],[w,.0006,w],[0,pi/4,0])
    }
  }
  m.box(walnut,[0,-.104,.082],[width*2-.154,.166,.118])
  for (const [y,h,tone] of [[-.015,.006,brass],[-.027,.012,ink],[-.149,.009,wood],[-.17,.004,bronze]]) {
    m.box(tone,[0,y,.145],[span*2,h,.006])
  }
}

function pocket(m, corner) {
  // A side pocket has one rail behind it. A corner pocket wraps around two.
  const lip = new Shape().moveTo(-.097,-.045).lineTo(-.097,-.147)
  if (corner) {
    lip.lineTo(.07,-.147).quadraticCurveTo(.147,-.147,.147,-.07)
      .lineTo(.147,.097).lineTo(.045,.097)
  } else {
    lip.lineTo(.097,-.147).lineTo(.097,-.045)
  }
  // ShapeGeometry lives in XY. On the playing surface local Y maps to -Z.
  const angle = corner ? pi/4 : -pi/4
  lip.absarc(0,0,hole, angle, -3*pi/4, true).closePath()
  m.add(new ShapeGeometry(lip, 24),(x,y)=>{
    const distance = Math.hypot(x,y)
    const blend = .5+.5*Math.sin(64*distance + 13*x)
    return new Color(bronze).lerp(new Color(gold), blend)
  },[0,.043,0],flat)

  const arc = (r,y,t)=>[r*Math.sin(t),y,r*Math.cos(t)]
  const edge = (r,y,t)=>[r*Math.cos(t),y,r*Math.sin(t)]
  function rim(from, to, inner, outer, top, bottom, material) {
    const steps = Math.round(48*(to-from)/tau)
    for (let i=0; i<steps; i++) {
      const a = from + (to-from)*i/steps, b = from + (to-from)*(i+1)/steps
      const points = [edge(inner,top,a),edge(inner,top,b),edge(outer,bottom,b),edge(outer,bottom,a)]
      m.face(material, ...(outer<=inner ? points.reverse() : points))
    }
  }
  rim(0,tau,hole,.053,0,-.105,'#100f12')
  rim(-angle,3*pi/4,hole,hole,.043,0,leather)
  rim(-angle,3*pi/4,hole,.074,.045,.0432,'#382523')
  rim(-angle,3*pi/4,.074,.076,.0434,.0434,gold)
  m.turn('#08090b',[0,-.106,0],.054,.054,.003,32)
  for (let i=0; i<12; i++) for (const s of sides) {
    const a = tau*i/12, b = a + s*pi*.36
    m.face('#8f6444',arc(.054,-.105,a),arc(.054,-.105,a+.06),
      arc(.036,-.24,b+.06),arc(.036,-.24,b))
  }
  m.turn(leather,[0,-.237,0],.038,.035,.017,12)

  // Rolled brass corner apron. The outer edge follows the curved casting.
  const path = [[-.097,.147]]
  if (corner) {
    for (let i=0;i<=8;i++) {
      const t = i/8
      path.push([.147-.077*(1-t)**2,.147-.077*t*t])
    }
    path.push([.147,-.097])
  } else path.push([.097,.147])
  for (let i=1;i<path.length;i++) {
    const [x,z] = path[i-1], [X,Z] = path[i]
    for (const [y,Y,c] of [[.043,.039,gold],[.039,-.016,brass],[-.016,-.03,bronze],[-.03,-.165,walnut]]) {
      m.face(c,[x,y,z],[x,Y,z],[X,Y,Z],[X,y,Z])
    }
  }
}

function table(m) {
  for (let i=0;i<4;i++) {
    const yaw = pi/2*i
    m.at([Math.sin(yaw)*width,0,Math.cos(yaw)*length],yaw,()=>{
      if (i%2===0) {
        rail(m)
      } else {
        for (const s of sides) m.at([s*width,0,0],0,()=>rail(m))
        pocket(m,false)
      }
    })
  }
  for (const x of sides) for (const z of sides) {
    m.at([width*x,0,length*z], Math.atan2(x,z)-pi/4,()=>pocket(m,true))
    m.at([.54*x,0,1.095*z],0,()=>{
      m.turn(walnut,[0,-.226,0],.131,.113,.14,8)
      m.turn(bronze,[0,-.3,0],.107,.106,.02)
      m.turn(wood,[0,-.357,0],.109,.073,.102,12)
      m.turn(walnut,[0,-.525,0],.081,.064,.245,12)
      m.turn(brass,[0,-.646,0],.067,.07,.012)
      m.turn(walnut,[0,-.69,0],.07,.082,.08)
      m.turn(bronze,[0,-.737,0],.084,.085,.02)
      m.turn(ink,[0,-.758,0],.086,.086,.024)
    })
  }
  m.box(walnut,[0,-.115,0],[1.13,.117,2.46])
}

function cue(m) {
  const sections = [
    [.003,.0061,'#2698b8'], [.005,.0061,'#4b3028'], [.025,.0063,'#fff4db'],
    [.026,.0063,'#9f6741'], [.123,.0069,'#e9c28c'], [.67,.0096,'#ddb380'],
    [.675,.0098,ink], [.682,.0098,gold], [.692,.01,ink], [.697,.01,gold],
    [.973,.013,'#61301e'], [.981,.0131,gold], [.988,.0131,ink], [.992,.0131,gold],
    [1.355,.015,'#201d21'], [1.36,.015,gold], [1.365,.015,ink], [1.372,.015,gold],
    [1.428,.0152,'#51261f'], [1.44,.0152,brass], [1.45,.0152,ink], [1.46,.012,ink]
  ]
  let z=0, r=.00535
  for (const [end,R,color] of sections) {
    m.add(new CylinderGeometry(R,r,end-z,28,1,true),color,[0,0,(z+end)/2],[pi/2,0,0])
    z=end
    r=R
  }
  m.add(new CircleGeometry(.00535,28),'#49c0e4',[0,0,0],[0,pi,0])
  m.add(new CircleGeometry(r,28),ink,[0,0,z])
  for (let i=0;i<6;i++) {
    const a = i*pi/3
    const p = (d,z,r)=>[Math.cos(a+d)*r, Math.sin(a+d)*r, z]
    m.face(gold,p(0,.715,.0104),p(.19,.953,.0132),p(0,.972,.0134),p(-.19,.953,.0132))
  }
}

function floor(m) {
  m.add(new PlaneGeometry(7,8.4,14,16),(x,z)=>{
    const glow = Math.exp(-.5*(x*x+z*z))
    return new Color('#1b1a20').lerp(new Color('#584337'),glow)
  },[0,-.786,0],flat)
  for (let i=-10;i<=10;i++) {
    m.box('#110f15',[i*.31,-.785,0],[.004,.001,8])
    for (let j=-2;j<2;j++) {
      m.box('#110f15',[i*.31+.155,-.785,j*2+Math.abs(i%3)*.6],[.31,.001,.004])
    }
  }

  // Soft-worn indigo rug with an Art Deco border and a shadow under the cabinet.
  m.add(new PlaneGeometry(3.8,5.2,24,30),(x,z)=>{
    const d = Math.max(0,Math.abs(x)-.48)**2 + Math.max(0,Math.abs(z)-1.11)**2
    return new Color('#263538').multiplyScalar(1-.91*Math.exp(-9*d))
  },[0,-.77,0],flat)
  for (const s of sides) {
    for (const [offset,color,w] of [[.028,'#877050',.019],[.08,'#675742',.006],[.23,'#726043',.009]]) {
      m.box(color,[(1.9-offset)*s,-.769,0],[w,.001,5.2-offset*2])
      m.box(color,[0,-.769,(2.6-offset)*s],[3.8-offset*2,.001,w])
    }
    for (let i=-9;i<=9;i++) {
      m.box('#564938',[s*1.748,-.769,i*.25],[.055,.001,.055],[0,pi/4,0])
      if (Math.abs(i)<7) m.box('#564938',[i*.25,-.769,s*2.45],[.055,.001,.055],[0,pi/4,0])
    }
  }
}

function sconce(m) {
  m.box('#211d1b',[0,.27,.074],[.21,.92,.063])
  for (const y of [-.06,.60]) {
    m.box(bronze,[0,y,.13],[.044,.04,.2])
    m.turn(bronze,[0,y,.215],.076,.076,.094)
    m.turn(gold,[0,y,.215],.08,.08,.018)
  }
  m.turn('#ffe3a1',[0,.27,.215],.062,.062,.578)
  for (const x of [-.047,.047]) m.box(bronze,[x,.27,.26],[.008,.588,.011])
  for (let i=-2;i<=2;i++) {
    const height = 1.17-.15*Math.abs(i)
    m.box('#9c703f',[i*.055,.27,.086],[.013,height,.013])
  }
}

// Original enamel eight-ball medallion with stepped wings, facing local +Z.
function emblem(m) {
  const y = .215
  m.add(new CircleGeometry(.295,64),'#121d22',[0,y,.06])
  for (const [r,w,c] of [[.286,.009,brass],[.258,.004,gold],[.219,.011,bronze]]) {
    m.add(new RingGeometry(r-w,r,64),c,[0,y,.065])
  }
  m.add(new CircleGeometry(.151,48),'#efca8d',[0,y,.069])
  for (const s of sides) {
    m.add(new RingGeometry(.034,.058,32),ink,[0,y+.047*s,.071])
    for (let i=-2;i<=2;i++) {
      const span = .515-.1*Math.abs(i)
      m.box(i===0?gold:bronze,[s*(.315+span/2),y+i*.046,.042],[span,.012,.01])
    }
    m.box(brass,[s*.892,y,.042],[.035,.035,.017],[0,0,pi/4])
  }
}

function banquette(m) {
  const seat = '#612e28'
  m.box('#20171b',[0,-.594,.4],[1.65,.352,.72])
  m.box(bronze,[0,-.676,.766],[1.65,.015,.018])
  m.box('#3c1d1e',[0,-.117,.184],[1.65,.754,.27])
  for (let i=0;i<12;i++) {
    const x = (i-5.5)*.137
    m.box(i%2 ? '#582722' : seat,[x,-.116,.245],[.132,.736,.221],[-.085,0,0])
    m.box('#774538',[x,.241,.22],[.13,.006,.202])
  }
  for (const s of sides) {
    m.box(seat,[.411*s,-.333,.58],[.814,.181,.508])
    m.box('#884f38',[.411*s,-.29,.836],[.814,.009,.01])
    m.box(walnut,[.85*s,-.277,.445],[.078,.533,.751])
    m.box(wood,[.85*s,-.01,.445],[.09,.025,.76])
  }
}

function wall(m, half, long) {
  // Warm pools of light are baked into panel vertices. A high red channel
  // (linear > .92) is reserved for the glowing fixture cores.
  m.add(new PlaneGeometry(half*2,4,31,15),(x,y)=>{
    const dx = Math.abs(x)-1.35
    const falloff = Math.exp(-(dx*dx*4+(y+.9)**2*1.5))
    return new Color('#14252b').lerp(new Color('#9b6231'),falloff)
  },[0,1.15,0])
  for (const [y,h,d,color] of [
    [-.45,.72,.041,walnut],[-.7,.062,.093,ink],[-.112,.025,.069,bronze],
    [-.068,.032,.09,wood],[1.24,.044,.075,wood],[1.29,.012,.064,'#ffab54'],
    [1.39,.13,.094,walnut],[1.47,.021,.119,brass]
  ]) m.box(color,[0,y,d/2],[2*half,h,d])
  for (const s of sides) {
    for (const x of [1.06,1.65,half-.21]) {
      m.box(walnut,[s*x,.57,.022],[.083,1.33,.043])
      m.box(bronze,[s*x,.57,.047],[.009,1.33,.01])
    }
    for (let i=0;i<9;i++) m.box('#4d2c21',[s*(i+.5)*.36,-.425,.05],[.023,.552,.023])
    m.at([s*1.35,0,0],0,()=>sconce(m))
    const seatX = long ? 2.32 : 2.59
    m.at([s*seatX,0,0],0,()=>banquette(m))
    for (const dx of [-.675,.675]) {
      m.box(bronze,[s*seatX+dx,.714,.022],[.012,.738,.01])
    }
    for (const y of [.345,1.083]) m.box(bronze,[s*seatX,y,.022],[1.362,.012,.01])
    // Slender sunburst marquetry over the seats.
    for (let i=-6;i<=6;i++) {
      const a = i*pi/18
      m.box(i%2 ? '#664632' : '#966640',[s*seatX+Math.sin(a)*.32,.35+Math.cos(a)*.32,.027],
        [.012,.604,.009],[0,0,-a])
    }
  }
  if (!long) return emblem(m)
  // House cues parked on the long walls.
  for (const y of [-.425,.495]) {
    m.box(wood,[0,y,.115],[1.65,.084,.135])
    m.box(brass,[0,y,.186],[1.65,.009,.007])
  }
  for (let i=-5;i<=5;i++) {
    const x=i*.137
    m.turn(i%2?ink:wood,[x,-.226,.11],.012,.016,.622,8)
    m.turn(brass,[x,.091,.11],.013,.013,.017,8)
    m.turn('#bc9360',[x,.51,.11],.007,.012,.827,8)
  }
}

function room(m) {
  for (const s of sides) {
    m.at([0,0,-4.1*s],s===1?0:pi,()=>wall(m,3.5,false))
    m.at([-3.5*s,0,0],s*pi/2,()=>wall(m,4.1,true))
  }
}

const {buffer, size, ids, triangles} = await exportVerified(source=>{
  const material = new MeshStandardMaterial({vertexColors:true, metalness:0, roughness:1})
  const meshes = {
    ground: floor, felt, table, room, cue,
    ball: m=>m.add(new SphereGeometry(radius,48,32),'#ffffff')
  }
  for (const [id,make] of Object.entries(meshes)) {
    const m = new MeshBuilder()
    make(m)
    const mesh = new Mesh(m.finish(),material)
    mesh.name = id
    source.add(mesh)
  }
})

const root = resolve(import.meta.dirname, '../..')
const args = process.argv.slice(2)
const out = resolve(args.find(a=>a!=='--build') || join(root,'outputs/billiards'))
mkdirSync(out,{recursive:true})
const bytes = Buffer.from(buffer)
const sha256 = createHash('sha256').update(bytes).digest('hex')
const file = 'club.glb'
writeFileSync(join(out,file),bytes)
if (!args.includes('--build')) {
  execFileSync('cargo',['run','--locked','-q','-p','weft-model','--example','verify','--',join(out,file)],
    {cwd:root,stdio:'inherit'})
}
writeFileSync(join(out,'manifest.json'),JSON.stringify({
  format:'ThinkBeyondAssets', version:1, generator:'Three.js r'+REVISION,
  source:['work/billiards/models.mjs','work/models/assets.mjs','work/models/shapes.mjs'],
  rights:'思无界原创模型，遵循项目授权。',
  coordinates:{units:'m',handedness:'right',up:'+Y',front:'+Z',sizeOrder:'XYZ'},
  playingSurface:{halfWidth:width,halfLength:length,pocketRadius:hole,ballRadius:radius},
  assets:[{id:'club',file,version:sha256.slice(0,16),sha256,size,nodes:ids,triangles}]
},null,2)+'\n')
