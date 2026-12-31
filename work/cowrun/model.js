// Original toy-like props built in local coordinates (+Z faces the player).
const T = THREE, TAU = 2 * Math.PI
const {sin, cos, abs, max, min, PI} = Math
const clamp = (v, a, b) => max(a, min(b, v))
const vec = (x, y, z) => new T.Vector3(x, y, z)
const ink = 0x211932, milk = 0xfff8eb, pop = 0xff3549, gold = 0xffb821
const paint = new Map(), forms = new Map()
const cubeGeo = new T.BoxGeometry()
const eggGeo = new T.SphereGeometry(1, 24, 16)
const beadGeo = new T.SphereGeometry(1, 10, 7)
const diskGeo = new T.PlaneGeometry()
const baked = new T.MeshLambertMaterial({vertexColors:true, side:T.DoubleSide})

function material(c) {
  if (c.isMaterial) return c
  if (!paint.has(c)) paint.set(c, new T.MeshLambertMaterial({color:c}))
  return paint.get(c)
}
function put(parent, obj, x, y, z) {
  obj.position.set(x,y,z)
  parent.add(obj)
  return obj
}
function part(parent, x=0, y=0, z=0) {
  return put(parent, new T.Group(), x,y,z)
}
function mesh(g, geometry, c, x,y,z, w=1,h=1,d=1) {
  const o = put(g, new T.Mesh(geometry, material(c)), x,y,z)
  o.scale.set(w,h,d)
  return o
}
function egg(g,c, x,y,z,w,h,d) { return mesh(g, eggGeo,c,x,y,z,w,h,d) }
function bead(g,c, x,y,z,w,h,d) { return mesh(g, beadGeo,c,x,y,z,w,h,d) }
function box(g,c, x,y,z,w,h,d) { return mesh(g,cubeGeo,c,x,y,z,w,h,d) }

// Rounded boxes retain flat panels for stickers and the soft corners of vinyl toys.
function soft(g,c, x,y,z,w,h,d,r) {
  const key = [w,h,d,r].join()
  if (!forms.has(key)) {
    const geo = new T.BoxGeometry(w,h,d,6,6,6)
    const p = geo.attributes.position, n = geo.attributes.normal
    const limit = vec(w/2-r,h/2-r,d/2-r), neg = limit.clone().negate()
    for (let i=0;i<p.count;i++) {
      const v = vec().fromBufferAttribute(p,i)
      // Place two bevel loops on each side, independent of face size.
      for (const k of ['x','y','z']) {
        const a = Math.sign(v[k]), t = Math.round(3*abs(v[k])/(limit[k]+r))
        v[k] = a * (t ? limit[k]+(t-1)*r*.5 : 0)
      }
      const core = v.clone().clamp(neg, limit), normal = v.sub(core).normalize()
      n.setXYZ(i, normal.x,normal.y,normal.z)
      core.addScaledVector(normal,r)
      p.setXYZ(i,core.x,core.y,core.z)
    }
    forms.set(key,geo)
  }
  return mesh(g,forms.get(key),c,x,y,z)
}
function rod(g,c,x,y,z,top,bottom,height,sides=16) {
  const key = 'r'+[top,bottom,height,sides].join()
  if (!forms.has(key)) forms.set(key,new T.CylinderGeometry(top,bottom,height,sides))
  return mesh(g,forms.get(key),c,x,y,z)
}
function hose(g,c,points,r) {
  const line = new T.CatmullRomCurve3(points.map(p=>vec(...p)))
  return mesh(g, new T.TubeGeometry(line,12,r,8,false),c,0,0,0)
}
function span(g,c,a,b,r1,r2=r1) {
  const first=vec(...a), last=vec(...b), dir=last.clone().sub(first)
  const half=first.lerp(last,.5)
  const shape=rod(g,c,half.x,half.y,half.z,r2,r1,dir.length(),10)
  shape.quaternion.setFromUnitVectors(vec(0,1,0),dir.normalize())
  return shape
}

// Pack rigid parts into a single indexed mesh. Preserve separate joints and decals.
function pack(g) {
  const pos=[], norm=[], cols=[], idx=[]
  const normal = new T.Matrix3(), v = vec(), color = new T.Color()
  g.updateWorldMatrix(true,true)
  const inv = g.matrixWorld.clone().invert()
  g.traverse(o=>{
    if (!o.isMesh) return
    const m = new T.Matrix4().multiplyMatrices(inv,o.matrixWorld)
    normal.getNormalMatrix(m)
    const {position,normal:n,color:rgb}=o.geometry.attributes, start=pos.length/3
    for(let i=0;i<position.count;i++) {
      v.fromBufferAttribute(position,i).applyMatrix4(m)
      pos.push(v.x,v.y,v.z)
      v.fromBufferAttribute(n,i).applyNormalMatrix(normal)
      norm.push(v.x,v.y,v.z)
      color.copy(o.material.color)
      if(rgb) color.fromBufferAttribute(rgb,i)
      cols.push(color.r,color.g,color.b)
    }
    const ii=o.geometry.index
    for(let i=0;i<(ii ? ii.count : position.count);i++) idx.push(start+(ii ? ii.getX(i):i))
  })
  const geo=new T.BufferGeometry()
  for(const [name,array] of [['position',pos],['normal',norm],['color',cols]]) {
    geo.setAttribute(name,new T.Float32BufferAttribute(array,3))
  }
  geo.setIndex(idx)
  g.clear()
  g.add(new T.Mesh(geo,baked))
  return g
}
function texture(w,h,draw) {
  const canvas=document.createElement('canvas')
  canvas.width=w
  canvas.height=h
  draw(canvas.getContext('2d'),w,h)
  const t=new T.CanvasTexture(canvas)
  t.colorSpace=T.SRGBColorSpace
  t.anisotropy=4
  return t
}
function sticker(g,map,x,y,z,w,h,transparent=false) {
  const mat=new T.MeshBasicMaterial({map,transparent,side:T.DoubleSide,depthWrite:!transparent})
  return mesh(g,diskGeo,mat,x,y,z,w,h)
}
const shadowMap=texture(128,128,ctx=>{
  const grad=ctx.createRadialGradient(64,64,20,64,64,64)
  grad.addColorStop(0,'#241834ad')
  grad.addColorStop(.58,'#251c4766')
  grad.addColorStop(1,'#24305d00')
  ctx.fillStyle=grad
  ctx.fillRect(0,0,128,128)
})
function shadow(g,x,z,w,d) {
  const obj=sticker(g,shadowMap,x,.023,z,w,d,true)
  obj.rotation.x=-PI/2
  return obj
}
