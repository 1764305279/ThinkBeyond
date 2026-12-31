// Three independent, closed cubic B-splines. The centreline, paint, guard rails
// and trigger coordinates are all sampled from the same arc-length table.
import {Color, Curve, Mesh, MeshStandardMaterial, Vector3} from 'three'
import {Shapes} from '../models/shapes.mjs'

const routes = [
  [[0,0], [0,-130], [122,-184], [241,-85], [361,-116], [401,10],
    [245,179], [141,135], [0,135]],
  [[0,0], [0,-158], [-131,-214], [-276,-87], [-372,-165], [-478,-47],
    [-367,154], [-238,260], [-175,221], [-151,109], [0,125]],
  [[0,0], [0,-156], [136,-219], [255,-83], [382,-212], [505,-174],
    [556,-18], [414,-4], [292,90], [403,203], [264,293], [119,272], [0,150]]
]
const lengths = [1000, 1300, 1550]
const tau = Math.PI * 2

class Loop extends Curve {
  constructor(id) {
    super()
    this.id = id
    this.net = routes[id].map(([x,z]) => new Vector3(x,0,z))
    this.arcLengthDivisions = 8192
  }

  getPoint(t) {
    const n = this.net.length, u = t * n, i = Math.floor(u), a = u - i, b = 1 - a
    const p = new Vector3()
    const weights = [b**3, 4 - 6*a*a + 3*a**3, 4 - 6*b*b + 3*b**3, a**3]
    for (let k = 0; k < 4; k++) p.addScaledVector(this.net[(i+n+k-1)%n], weights[k]/6)
    p.y = (4 + 2*this.id) * (1 - Math.cos(tau * t * 2)) + 1.5 * (1 - Math.cos(tau * t * 4))
    return p
  }
}

function route(id) {
  const path = new Loop(id), origin = path.getPoint(0)
  const scale = lengths[id] / path.getLength()
  return path.getSpacedPoints(Math.round(lengths[id]/2.5)).slice(0,-1)
    .map(v => v.sub(origin).multiplyScalar(scale))
}

// A horizontal right vector keeps the wall exactly nine metres from the road
// centre. Interpolate the very same sections for paint on hills and bends.
function sections(points) {
  const n = points.length
  const rights = points.map((p,i) => {
    const v = points[(i+1)%n].clone().sub(points[(i+n-1)%n])
    return new Vector3(-v.z,0,v.x).normalize()
  })
  function sample(m, x=0, h=0) {
    const s = (m/2.5 + n) % n, i = Math.floor(s), f = s-i, j = (i+1)%n
    const p = points[i].clone().lerp(points[j],f)
    p.addScaledVector(rights[i],(1-f)*x).addScaledVector(rights[j],f*x)
    p.y += h
    return p.toArray()
  }
  return sample
}

const white = '#fff8df', ink = '#192b48', coral = '#f84641', yellow = '#ffcf49'
const aqua = '#4ceffc', pink = '#ff4fba'
const palettes = [
  {wall:'#137aa4', trim:yellow, field:'#92d15b', cliff:'#eab872', road:'#535e72', edge:'#344157'},
  {wall:'#523549', trim:'#ffa44c', field:'#f5a75a', cliff:'#a64238', road:'#665564', edge:'#453948'},
  {wall:'#22174f', trim:aqua, field:'#483087', cliff:'#201746', road:'#413b63', edge:'#261e48'}
]

class Landscape extends Shapes {
  tri(color,a,b,c) {
    const {r,g,b:blue} = new Color(color)
    this.positions.push(...a, ...b, ...c)
    this.colors.push(r,g,blue, r,g,blue, r,g,blue)
  }
  quad(color,a,b,c,d) {
    this.tri(color,a,b,c)
    this.tri(color,a,c,d)
  }
}

function road(scene, at, id, pads) {
  const length = lengths[id], paint = palettes[id]
  for (let m=0; m<length; m+=2.5) {
    const i = m/2.5
    function ribbon(color,x,y,u,v) {
      scene.quad(color,at(m,x,y),at(m,u,v),at(m+2.5,u,v),at(m+2.5,x,y))
    }
    ribbon(paint.road,-7.5,0,7.5,0)
    for (const side of [-1,1]) {
      const x = d => d*side
      if (i%3===1) ribbon(id===2?'#afa7ef':'#f8ebc7',x(2.58),.014,x(2.74),.014)
      ribbon(white,x(7.5),0,x(7.68),0)
      ribbon(i%2 ? white : id===2 ? pink : coral,x(7.68),0,x(8.56),.065)
      ribbon(paint.edge,x(8.56),.065,x(9),.08)
      ribbon(i%8<2 ? paint.trim : paint.wall,x(9),.08,x(9),1.02)
      ribbon(id===2 ? (side===1 ? aqua : pink) : white,x(9),1.02,x(9.4),1.02)
      if (id!==2) {
        const w = (t) => x(17 + 3*Math.sin(t/17+side))
        scene.quad(paint.field,at(m,side*9,-.08),at(m,w(m),-.2),
          at(m+2.5,w(m+2.5),-.2),at(m+2.5,side*9,-.08))
        scene.quad(paint.cliff,at(m,w(m),-.2),at(m,x(24),-22),
          at(m+2.5,x(24),-22),at(m+2.5,w(m+2.5),-.2))
      } else {
        ribbon(paint.cliff,x(9.4),1.02,x(9.4),-1.5)
      }
    }
  }
  // Each arrow sits above the coloured plate. Split it along the spine so
  // that even the narrowest curve at the crest keeps all three arrows visible.
  for (const [fraction,offset] of pads) {
    const m = fraction*length
    const p = (d,x,h=.074) => at(m+d,offset+x,h)
    for (let d=-4; d<4; d+=2) {
      scene.quad('#00c4d9',p(d,-2.5,.038),p(d,2.5,.038),p(d+2,2.5,.038),p(d+2,-2.5,.038))
      for (const s of [-1,1]) {
        scene.quad('#acfff4',p(d,2.24*s),p(d,2.5*s),p(d+2,2.5*s),p(d+2,2.24*s))
      }
    }
    for (let d=-3.5; d<2; d+=2.45) {
      for (const s of [-1,1]) {
        scene.quad('#f5ffcb',p(d,1.85*s),p(d+1,0),p(d+2,0),p(d+1,1.85*s))
      }
    }
  }
  for (const side of [-1,1]) {
    for (let x=-7.5; x<7.5; x+=.75) {
      scene.quad((Math.round(x/.75)%2===0)===(side===1)?ink:white,
        at(0,x,.025),at(0,x+.75,.025),at(.75*side,x+.75,.025),at(.75*side,x,.025))
    }
  }
}

function gantry(scene, id) {
  const {wall,trim} = palettes[id]
  for (const s of [-1,1]) {
    scene.box(ink,[s*10,3,0],[1.65,8,1.45])
    scene.box(trim,[s*9.74,1.3,0],[1.45,2.8,1.7])
    scene.box(wall,[s*10,5.26,0],[1.98,4.4,1.63])
    scene.box(white,[s*9.74,5.28,.85],[.25,3.6,.08])
    scene.box(ink,[s*8.26,5.95,0],[.48,3.45,.88],[0,0,s*.69])
  }
  scene.box(ink,[0,7.2,0],[22.7,2.16,1.84])
  scene.box(trim,[0,8.36,0],[23.1,.29,2])
  scene.box(white,[0,6.09,0],[22.1,.15,1.87])
  for (const s of [-1,1]) {
    for (let col=0; col<12; col++) {
      for (let row=0; row<3; row++) {
        if ((col+row)%2===0) continue
        const x = (3.5+col*.625)*s, y = 6.26+row*.625
        scene.quad(white,[x,y,.93],[x+.625*s,y,.93],[x+.625*s,y+.625,.93],[x,y+.625,.93])
      }
    }
  }
  // Six slanted strokes of the race emblem.
  for (let j=-3; j<3; j++) {
    scene.box(j<0?trim:white,[(j+.5)*.87,7.2,.96],[.65,1.56,.13],[0,0,-.38])
  }
}

function markers(scene, at, id) {
  for (let m=15; m<lengths[id]-10; m+=12.5) {
    const a = at(m-16), b = at(m), c = at(m+16)
    const turn = (b[0]-a[0])*(c[2]-b[2])-(b[2]-a[2])*(c[0]-b[0])
    if (Math.abs(turn)<33) continue
    const s = Math.sign(turn)
    // Point diagonally at incoming cars, just outside the outer guardrail.
    const p = (u,y,lift=0) => at(m+.65*u,-s*(11.5-.74*u-lift),y)
    scene.quad(ink,p(-2.2,1.12),p(2.2,1.12),p(2.2,3.12),p(-2.2,3.12))
    for (const u of [-1.28,0,1.28]) for (const h of [-1,1]) {
      scene.quad(id===2 ? pink : yellow,p(u-.56,2.12+h*.8,.05),p(u+.04,2.12+h*.8,.05),
        p(u+.65,2.12,.05),p(u+.05,2.12,.05))
    }
    scene.box(ink,at(m,-s*11.5,.53),[.26,1.65,.26])
  }
}

function palm(scene,[x,y,z],i) {
  const size = 7 + i%5, lean = .16*Math.sin(1.9*i)
  scene.drum('#985638',[x,y+size/2-.4,z],.19,.36,size+1,6,[0,0,-lean])
  const base = x+size*.5*Math.sin(lean), height = y+size-.5
  for (let j=0; j<8; j++) {
    const a = tau*j/8+i, sin = Math.sin(a), cos = Math.cos(a)
    function p(d,h,w=0) {return [base+cos*d-sin*w,height+h,z+sin*d+cos*w]}
    const color = ['#2fb778','#108866','#7cc946','#36a14c'][j%4]
    const arched = 1+(j%2)*.8
    for (const s of [-1,1]) {
      scene.quad(color,p(0,0),p(2.15,arched-.55,.84*s),p(4.65,arched-1.95),p(2,arched))
    }
  }
}

function beacon(scene,[x,y,z]) {
  for (let j=0; j<5; j++) {
    scene.drum(j%2?coral:white,[x,y+j*3.2,z],3-.24*j,3.24-.24*j,3.2,10)
  }
  scene.drum(ink,[x,y+14.6,z],2.62,2.38,.46,10)
  scene.drum(yellow,[x,y+16.2,z],1.75,1.75,2.76,10)
  scene.drum(coral,[x,y+18.52,z],.25,2.42,2,10)
  scene.box(ink,[x,y+20,z],[.18,2,.18])
}

function harbor(scene,at) {
  scene.box('#22bfc6',[160,-6,0],[1500,2,1500])
  for (let i=0; i<50; i++) {
    const side = i%3 ? 1 : -1
    palm(scene,at(i*20+8,side*(12.75+i%3*.45)),i)
    if (i%2!==0) palm(scene,at(i*20+12,-side*13.2),i+5)
    for (let j=0; j<4; j++) {
      const [x,,z] = at(i*20+7*j,-(23+j*12))
      scene.quad(j%2?'#85f6e6':'#4ad4c9',[x,-4.92,z],[x+6,-4.92,z],[x+7,-4.92,z-1],[x+1,-4.92,z-1])
    }
    if (i%4===2) {
      const [x,,z] = at(i*20,-42-i%5*6)
      scene.drum(white,[x,-4.5,z],5.5,4.2,1.9,6,null,.31)
      scene.box(ink,[x,-.25,z],[.14,9,.14])
      scene.tri(i%3 ? yellow : coral,[x-4.5,-3,z],[x-.19,-3,z],[x-.19,3.65,z])
      scene.tri(white,[x+.18,-3,z],[x+4.4,-3,z],[x+.18,2.58,z])
    }
    if (i%5===1) {
      const [x,,z] = at(i*20,38)
      scene.drum('#ffdb96',[x,-1,z],16,23,10,8)
      scene.drum('#89c843',[x,3.5,z],15,16,1.7,8)
      if (i===1 || i===16 || i===36) beacon(scene,[x,4.14,z])
      else {
        for (let j=0; j<3; j++) {
          const px = x+j*7-7, pz = z+Math.sin(j+i)*4
          scene.box(white,[px,6.1,pz],[6,4,5])
          scene.drum(j===1?'#368da2':coral,[px,9,pz],1.6,5.48,2.3,4,[0,tau/8,0])
          for (const s of [-1,1]) scene.box('#2f7fa0',[px,6.3,pz+s*2.5],[3.7,1.4,.05])
        }
      }
    }
  }
  for (let i=0; i<28; i++) {
    const [x,,z] = at(i*35,-107-i%4*22), h = 18+i%5*7
    scene.gem('#258a9d',[x,-5,z],[55,h,46],[0,i,0])
    scene.gem('#5fba78',[x,h*.55-5,z],[25,h*.45,24],[0,i,0])
  }
}

function turbine(scene,[x,y,z],i) {
  scene.drum(white,[x,y+12,z],.58,1.1,27,7)
  scene.box('#dacbda',[x,y+25,z],[2.4,1.88,4])
  scene.gem(coral,[x,y+25,z+2.4],[1.5,1.5,1.2])
  for (let j=0; j<3; j++) {
    const a = i*1.35+j*tau/3, sin = Math.sin(a), cos = Math.cos(a)
    const p = (d,w) => [x+d*sin+w*cos,y+25+d*cos-w*sin,z+2.6]
    scene.quad(white,p(0,0),p(5,-1.37),p(13,.57),p(4,.66))
    scene.tri(coral,p(11.9,.3),p(13,.57),p(11.9,.58))
  }
}

function canyon(scene,at) {
  scene.box('#db7343',[-220,-21,0],[1600,2,1600])
  for (let i=0; i<70; i++) {
    const m = 18*i+10, s = i%2 ? -1 : 1
    if (i%9===0) turbine(scene,at(m,13*s),i)
    else {
      const [x,y,z] = at(m,12.75*s)
      if (i%3===0) {
        scene.box('#27866b',[x,y+1.5,z],[.77,4.4,.72])
        for (const side of [-1,1]) {
          const h = 1.48+side*.43
          scene.box('#3da765',[x+side*.68,y+h,z],[1.5,.55,.57])
          scene.box('#3da765',[x+side*1.23,y+h+.43,z],[.5,1.43,.56])
        }
        scene.gem(coral,[x,y+3.84,z],[.28,.3,.28])
      } else {
        scene.gem(i%2?'#b64e30':'#db7844',[x,y,z],[1.5,.88+i%3*.7,1.4],[0,i,0])
      }
    }
    const [x,,z] = at(m,-s*(34+i%5*15)), h = 19+i%7*6
    const layers = ['#9c4750','#d46034','#f58c48','#bc4730','#f49a50']
    const levels = [0,.52,.78,.84,.96,1]
    const radius = 13+2*(i%4)
    const width = v => radius*(1-.38*v)
    for (let j=0; j<5; j++) {
      const a = levels[j], b = levels[j+1]
      scene.drum(layers[j],[x,(a+b)*h*.5-20,z],width(b),width(a),(b-a)*h,6,[0,i,0])
    }
  }
}

function city(scene,at) {
  scene.box('#0b1645',[250,-31,0],[1600,2,1600])
  const neon = [pink,aqua,'#9272ff','#ffc84d','#6ba6ff']
  const towers = ['#172447','#212953','#2e2559','#2f2264']
  for (let i=0; i<100; i++) {
    const s = i%2 ? 1 : -1, m = 15.5*i+6
    const [x,,z] = at(m,(27+(7*i%5)*7)*s)
    const w = 6+i%4, h = 13+i*13%68, color = neon[i%5]
    scene.box(towers[i%4],[x,(h-30)*.5,z],[2*w,h+30,2*w])
    scene.box(color,[x,h,z],[2*w+.18,.48,2*w+.18])
    if (i%3===0) {
      scene.box('#4f4c91',[x,h+1,z],[w,2,w])
      scene.box(color,[x,h+5,z],[.4,8,.4])
    }
    // A mix of scattered office lights and neon strips on two street-facing sides.
    const [px,,pz] = at(m)
    for (const along of [-1,1]) {
      const p = (u,y) => along===1 ? [x+u,y,z+Math.sign(pz-z)*(w+.07)]
        : [x+Math.sign(px-x)*(w+.07),y,z+u]
      for (let j=0; j<12; j++) {
        const y = h-3-3.6*j, a = (i*17+j*11)%4
        const u = a*w*.48-.9*w, end = i%3===1 ? w*.81 : u+w*.33
        if (y < -13 || (i+j)%4===0) continue
        scene.quad(j%3===0 ? '#485dc6' : color,p(u,y),p(end,y),p(end,y+1.12),p(u,y+1.12))
      }
      if (i%3===1) scene.quad(color,p(-w,-15),p(.5-w,-15),p(.5-w,h),p(-w,h))
    }
  }
  for (let i=0; i<48; i++) {
    const m = i*32+16
    for (const s of [-1,1]) {
      const [x,y,z] = at(m,10*s)
      scene.box('#423675',[x,y+2.7,z],[.42,8,.42])
      scene.box(s===1 ? aqua : pink,[x,y+6,z],[.54,2.1,.54])
    }
    if (i%6===2) {
      for (let j=0; j<5; j++) {
        const d = m+6*j
        const p = (x,y) => at(d,x,y)
        for (const s of [-1,1]) {
          scene.quad('#33286b',p(9.25*s,0),p(10.9*s,0),p(10.9*s,9),p(9.25*s,9))
          scene.quad(neon[j],p(9*s,0),p(9.25*s,0),p(9.25*s,9),p(9*s,9))
        }
        scene.quad('#33286b',p(-10.9,9),p(10.9,9),p(10.9,10),p(-10.9,10))
        scene.quad(neon[j],p(-9,8.7),p(9,8.7),p(9,9),p(-9,9))
      }
    }
  }
}

const boostPlates = [
  [[.065,0],[.22,-4],[.37,3],[.53,-3],[.69,0],[.82,4],[.95,-3]],
  [[.052,-3],[.19,4],[.31,0],[.46,-3],[.61,4],[.77,-4],[.87,0],[.96,3]],
  [[.046,4],[.18,-4],[.29,0],[.43,-3],[.56,4],[.71,3],[.82,-4],[.94,0]]
]

export function circuit(id) {
  if (!Number.isInteger(id) || !routes[id]) throw new RangeError('赛道编号无效。')
  const path = route(id), at = sections(path), pads = boostPlates[id]
  const scene = new Landscape()
  road(scene,at,id,pads)
  gantry(scene,id)
  markers(scene,at,id)
  const decorate = [harbor,canyon,city][id]
  decorate(scene,at)
  const mesh = new Mesh(scene.finish(),new MeshStandardMaterial({vertexColors:true,metalness:0,roughness:1}))
  mesh.name = 'ground'
  return {meshes:[mesh], points:path.map(p=>p.toArray()), pads}
}
