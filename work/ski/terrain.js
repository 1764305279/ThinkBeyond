// Metres across the trail, above the snow, and downhill. Bend the rendered
// world around the course centre. The collision plane uses the same local X.
const ridge = d => 6*Math.sin(d*.015)+2.6*Math.sin(d*.034)
const grade = d => -.15*d+.63*Math.sin(.056*d)+1.3*Math.sin(d*.024)
const bank = x => Math.max(0,Math.abs(x)-10)*.28
const palettes = [
  {snow:0xe0eeff,light:0xfffcf1,ice:0xb9d5fa,shade:0x8fb4e3,deep:0x476799,leaf:0x154357,lit:0x347485,fog:0xbfe2fe},
  {snow:0xffe1d6,light:0xfff1cb,ice:0xe1c5dc,shade:0xae8ebb,deep:0x594879,leaf:0x293455,lit:0x755675,fog:0xffbb9e},
  {snow:0x94bfea,light:0xcaf8ff,ice:0x709bd9,shade:0x4e68ac,deep:0x253563,leaf:0x14254c,lit:0x256083,fog:0x698ab7}
]
const TAU=Math.PI*2
const inkCache=new Map()
function paint(color) {
  if (!inkCache.has(color)) inkCache.set(color,new THREE.Color(color).toArray())
  return inkCache.get(color)
}

// Batched, vertex-coloured triangles. One draw call per terrain section
// including its trees, posts, rocks, shadows and snow texture.
class SnowMesh {
  constructor() { this.xyz=[]; this.tint=[] }
  point(p,color) {
    const [x,y,d]=p
    this.xyz.push(x+ridge(d),y+grade(d),-d)
    this.tint.push(...paint(color))
  }
  tri(a,b,c,t) {this.point(a,t); this.point(b,t); this.point(c,t)}
  quad(a,b,c,d,t) { this.tri(a,b,c,t); this.tri(c,d,a,t) }
  box(x,y,d,w,h,l,t,side=t,top=t) {
    const u=x-w/2,v=x+w/2,p=d-l/2,q=d+l/2
    const a=[u,y,p],b=[v,y,p],c=[v,y,q],e=[u,y,q]
    const A=[u,y+h,p],B=[v,y+h,p],C=[v,y+h,q],E=[u,y+h,q]
    this.quad(a,b,B,A,t);this.quad(c,e,E,C,t)
    this.quad(b,c,C,B,side);this.quad(a,e,E,A,side)
    this.quad(A,B,C,E,top);this.quad(a,b,c,e,side)
  }
  line(a,b,r,t) {
    const [x,y,d]=a,[u,v,s]=b
    this.quad([x-r,y,d],[x+r,y,d],[u+r,v,s],[u-r,v,s],t)
    this.quad([x,y-r,d],[x,y+r,d],[u,v+r,s],[u,v-r,s],t)
    this.quad([x,y,d-r],[x,y,d+r],[u,v,s+r],[u,v,s-r],t)
  }
  finish() {
    const geo=new THREE.BufferGeometry()
    geo.setAttribute('position',new THREE.Float32BufferAttribute(this.xyz,3))
    geo.setAttribute('color',new THREE.Float32BufferAttribute(this.tint,3))
    return new THREE.Mesh(geo,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide}))
  }
}

function shadow(m,x,d,r,len,p) {
  const ground=(x,d)=>[x,bank(x)+.043,d]
  const a=ground(x,d-r),b=ground(x,d+r),c=ground(x+len,d+r-1),e=ground(x+len,d-r*.5-1)
  m.quad(a,b,c,e,p.shade)
}
function pine(m,x,d,h,p,rng,trail=false) {
  // Alternating, serrated boughs with individual snow caps.
  const y=bank(x)-.12, rad=h*(trail?.25:.21)
  shadow(m,x,d,rad*.75,h*.76,p)
  m.box(x,y,d,h*.085,h*.74,h*.085,0x493749,0x322b42)
  const count=7, phase=rng()
  for(let j=0;j<4;j++) {
    const ry=y+h*(.18+j*.185), rr=rad*(1-.173*j)
    const tip=[x,ry+h*(j===3?.29:.35),d]
    const ring=[],coat=[]
    for(let i=0;i<count;i++) {
      const theta=i*TAU/count+phase+j*.6, cs=Math.cos(theta),sn=Math.sin(theta)
      const l=rr*(.88+rng()*.23), b=ry-rng()*.063*h
      ring.push([x+cs*l,b,d+sn*l])
      coat.push([x+cs*l*1.018,b+h*(.036+rng()*.065),d+sn*l*1.018])
    }
    for(let i=0;i<count;i++) {
      const n=(i+1)%count, light=ring[i][0]+ring[n][0]<x*2
      m.tri(ring[i],ring[n],tip,light?p.lit:p.leaf)
      m.tri(coat[i],coat[n],tip,light?(j===3?p.light:p.snow):(i%2?p.shade:p.ice))
    }
  }
}
function boulder(m,x,d,r,p,rng) {
  const y=bank(x)-.15
  shadow(m,x,d,r*.7,r*1.35,p)
  const tip=[x-r*.21,y+r*.99,d], base=[],crest=[]
  for (let i=0;i<7;i++) {
    const a=i*TAU/7, u=r*Math.cos(a),v=r*Math.sin(a)
    base.push([x+u,y,d+v*.79]);crest.push([x+u*.73,y+r*(.5+rng()*.3),d+v*.6])
  }
  for(let i=0;i<7;i++) {
    const j=(i+1)%7
    m.quad(base[i],base[j],crest[j],crest[i],i%2?p.deep:0x48536b)
    m.tri(crest[i],crest[j],tip,i>2 && i<6?p.light:p.ice)
  }
}
function slope(m,start,end,p,course,rng) {
  const holes=course.features.filter(f=>f.kind==='rift'&&f.at<=end&&f.at+f.length>=start)
  const inHole=(x,d)=>holes.some(f=>Math.abs(x-f.x)<f.width && d>=f.at && d<f.at+f.length)
  const xs=[-68,-32,-21,-15,-10,-9,-6,-3,0,3,6,9,10,15,21,32,68]
  const ds=[start,end]
  for(let d=start+3;d<end;d+=3) ds.push(d)
  for(const f of holes) for(const d of [f.at,f.at+f.length]) if (d>start&&d<end) ds.push(d)
  ds.sort((a,b)=>a-b)
  for(let i=1;i<ds.length;i++) {
    const a=ds[i-1], b=ds[i]
    if(a===b) continue
    for(let j=1;j<xs.length;j++) {
      const x=xs[j-1],u=xs[j], mid=(x+u)*.5
      if(inHole(mid,(a+b)/2)) continue
      const edge=Math.abs(mid)>9, t=edge?(rng()<.4?p.ice:p.snow):p.snow
      m.quad([x,bank(x),a],[x,bank(x),b],[u,bank(u),b],[u,bank(u),a],t)
    }
    // Grooves left by the groomer, curving tracks and icy verge.
    for(const sign of [-1,1]) {
      for (const off of [0,.26,5.85,6.07]) {
        const fx=d=>sign*(1.1+off+.76*Math.sin(d*.22+sign)+1.3*Math.sin(d*.08))
        const left=fx(a),right=fx(b)
        if (!inHole((left+right)*.5,(a+b)*.5))
          m.quad([left,.018,a],[left+.066,.018,a],[right+.066,.018,b],[right,.018,b],p.ice)
      }
      const x=9.35*sign
      m.quad([x,.02,a],[x+.16,.02,a],[x+.16,.02,b],[x,.02,b],p.shade)
    }
  }
  // Streaks of packed snow lead the eye down the fall line.
  for(let i=0;i<150;i++) {
    const x=rng()*18-9, d=start+rng()*48, length=.8+rng()*3.7
    if (!inHole(x,d)&&!inHole(x,d+length)) {
      m.tri([x,.016,d],[x+.012+rng()*.044,.016,d],[x,.016,d+length],rng()>.4?p.ice:p.light)
    }
  }
  for(let i=0;i<680;i++) {
    const x=rng()*20-10,d=start+rng()*(end-start),w=.01+rng()**3*.14
    if (!inHole(x,d)) m.tri([x,.025,d],[x+w,.025,d+.025],[x-.01,.025,d+w*(2+rng()*3)],rng()<.5?p.light:p.ice)
  }
}

function section(start,course) {
  const p=palettes[course.level-1],rng=skiRandom(444+start*67+course.level),m=new SnowMesh(),end=start+48
  slope(m,start,end,p,course,rng)
  for (const sign of [-1,1]) {
    for (let i=0;i<30;i++) {
      const d=start+rng()*48, x=(i<8?11.4+rng()*3:15+rng()*23)*sign
      if (rng()<.17) boulder(m,x,d,1.5+rng()*3,p,rng)
      else pine(m,x,d,3+rng()*8+(Math.abs(x)>17?4:0),p,rng)
    }
    for(let d=start+7;d<end;d+=12) {
      const x=sign*9.84
      m.box(x,-.05,d,.1,1.46,.1,0x233658)
      m.box(x,.89,d,.125,.48,.125,0xff5035)
      m.box(x,1.14,d,.135,.12,.135,0xfff7ce)
      shadow(m,x,d,.06,1.3,p)
      if ((d-7)%48===0) {
        const t=sign===1?0xff5035:0x00afbb
        m.box(x,1.37,d,.075,2.6,.075,0x2a4163)
        m.quad([x,3.98,d],[x-sign*.85,3.82,d],[x-sign*.85,1.68,d],[x,1.48,d],t)
        for(let y=1.9;y<3.4;y+=.46) {
          m.quad([x,y,d-.02],[x-sign*.86,y+.23,d-.02],[x-sign*.86,y+.38,d-.02],[x,y+.15,d-.02],0xfff7de)
        }
      }
    }
    if (start%144===48) {
      for(let d=start;d<end;d+=4) {
        const x=sign*10.15
        m.box(x,0,d,.16,1.28,.16,0x623c43)
        for(const y of [.31,.92]) m.box(x,y,d+2,.09,.21,4,0xb55639,0x994132,p.light)
      }
    }
  }
  return m.finish()
}
