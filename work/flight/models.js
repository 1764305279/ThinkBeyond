// Original, metre-scale low-poly props. The nose points along -Z.
// Instances share unit geometry. Batch static groups once for split screens.
function createModels(T) {
  const materials = new Map(), shapes = new Map()
  function material(color) {
    if (color.isMaterial) return color
    if (!materials.has(color)) {
      const light = color.startsWith('!')
      materials.set(color, light ? new T.MeshBasicMaterial({color:color.slice(1)}) :
        new T.MeshPhongMaterial({color, flatShading:true, shininess:8, specular:0x131820}))
    }
    return materials.get(color)
  }
  function shape(key, create) {
    if (!shapes.has(key)) shapes.set(key, create())
    return shapes.get(key)
  }
  function put(parent, obj, x, y, z, w=1, h=1, d=1) {
    obj.position.set(x,y,z)
    obj.scale.set(w,h,d)
    parent.add(obj)
    return obj
  }
  function group(p,x=0,y=0,z=0) { return put(p,new T.Group(),x,y,z) }
  function mesh(p,geo,c,...args) { return put(p,new T.Mesh(geo,material(c)),...args) }
  function box(p,c,...args) { return mesh(p,shape('cube',()=>new T.BoxGeometry()),c,...args) }
  function ball(p,c,...args) {
    return mesh(p,shape('ball',()=>new T.IcosahedronGeometry(0.5,1)),c,...args)
  }
  function oval(p,c,...args) {
    return mesh(p,shape('oval',()=>new T.SphereGeometry(.5,18,12)),c,...args)
  }
  function cyl(p,c,x,y,z,r,h,top=r,n=12) {
    return mesh(p,shape('c'+[top/r,n],()=>new T.CylinderGeometry(top/r,1,1,n)),c,x,y,z,r,h,r)
  }
  function tube(p,c,x,y,z,r,t) {
    return mesh(p,shape('r'+t/r,()=>new T.TorusGeometry(1,t/r,6,20)),c,x,y,z,r,r,r)
  }
  function contour(w,h,b) {
    const s = new T.Shape(), x = w/2, y = h/2
    b = Math.min(b,x,y)
    s.moveTo(-x+b,-y)
    s.lineTo(x-b,-y); s.quadraticCurveTo(x,-y,x,-y+b)
    s.lineTo(x,y-b); s.quadraticCurveTo(x,y,x-b,y)
    s.lineTo(-x+b,y); s.quadraticCurveTo(-x,y,-x,y-b)
    s.lineTo(-x,-y+b); s.quadraticCurveTo(-x,-y,-x+b,-y)
    return s
  }
  function round(p,c,x,y,z,w,h,d,b=.04) {
    const geo = shape('b'+[w,h,d,b],()=>{
      const t = Math.min(b*.38,d*.28)
      return new T.ExtrudeGeometry(contour(w-2*t,h-2*t,b),{
        depth:d-2*t, bevelThickness:t, bevelSize:t, bevelSegments:1, curveSegments:3
      }).center()
    })
    return mesh(p,geo,c,x,y,z)
  }
  function decal(p,x,y,z,w,h,paint,size=256) {
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = Math.ceil(size*h/w)
    const ctx = canvas.getContext('2d')
    const texture = new T.CanvasTexture(canvas)
    texture.colorSpace = T.SRGBColorSpace
    const m = new T.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false})
    const plane = mesh(p,shape('plane',()=>new T.PlaneGeometry()),m,x,y,z,w,h,1)
    plane.draw = fn => {
      ctx.clearRect(0,0,canvas.width,canvas.height)
      fn(ctx,canvas.width,canvas.height)
      texture.needsUpdate = true
    }
    plane.draw(paint)
    return plane
  }
  function label(p,x,y,z,w,h,text,color='#fcf6cd') {
    return decal(p,x,y,z,w,h,(ctx,W,H)=>{
      ctx.fillStyle = color
      ctx.font = '900 '+Math.round(H*.78)+'px "Microsoft YaHei",sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(text,W/2,H*.53,W)
    })
  }
  function shade(p,x,y,z,w,d) {
    const o = decal(p,x,y,z,w,d,(c,W,H)=>{
      c.scale(W,H)
      const g = c.createRadialGradient(.5,.5,0,.5,.5,.5)
      g.addColorStop(0,'#05183590')
      g.addColorStop(1,'#05183500')
      c.fillStyle = g
      c.fillRect(0,0,1,1)
    },64)
    o.rotation.x = -Math.PI/2
    return o
  }
  // Collapse untextured opaque pieces to two draws per rigid assembly.
  function batch(root) {
    root.updateWorldMatrix(true,true)
    const inverse = root.matrixWorld.clone().invert()
    for (const unlit of [false,true]) {
      const items = []
      root.traverse(o=>{
        if (o.isMesh && !o.material.map && !!o.material.isMeshBasicMaterial === unlit) items.push(o)
      })
      if (items.length < 2) continue
      const pos=[], col=[], nor=[]
      for (const o of items) {
        const geo=o.geometry, index=geo.index, {position,normal}=geo.attributes
        const m=new T.Matrix4().multiplyMatrices(inverse,o.matrixWorld)
        const nm=new T.Matrix3().getNormalMatrix(m), v=new T.Vector3()
        const c=o.material.color
        for (let i=0;i<(index?.count ?? position.count);i++) {
          const j=index ? index.getX(i) : i
          v.fromBufferAttribute(position,j).applyMatrix4(m)
          pos.push(v.x,v.y,v.z)
          v.fromBufferAttribute(normal,j).applyMatrix3(nm).normalize()
          nor.push(v.x,v.y,v.z)
          col.push(c.r,c.g,c.b)
        }
        o.removeFromParent()
      }
      const geo = new T.BufferGeometry()
      for (const [key,data] of Object.entries({position:pos,normal:nor,color:col}))
        geo.setAttribute(key,new T.Float32BufferAttribute(data,3))
      const mat = material(unlit?'!#ffffff':'#ffffff').clone()
      mat.vertexColors = true
      root.add(new T.Mesh(geo,mat))
    }
    return root
  }
  function mug(p,x,y,z,filled) {
    const g = group(p,x,y,z)
    const milk='#fff3db'
    cyl(g,milk,0,0,0,.108,.21,.137,16)
    cyl(g,'#f45228',0,-.015,0,.121,.084,.133,16)
    tube(g,milk,.135,0,0,.071,.024)
    tube(g,milk,0,.106,0,.136,.012).rotation.x=Math.PI/2
    cyl(g,filled?'#713018':'#dbad80',0,.107,0,.126,.004,.126,16)
    ball(g,'#fff7ca',0,-.01,.131,.051,.075,.012).rotation.z=-.6
    return batch(g)
  }
  return {T,material,group,mesh,box,ball,oval,cyl,tube,round,contour,decal,label,shade,batch,mug}
}
