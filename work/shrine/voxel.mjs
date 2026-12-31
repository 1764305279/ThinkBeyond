import { BufferGeometry, Float32BufferAttribute, Color, Mesh, MeshStandardMaterial, Scene } from 'three'

// Coordinates are integer decimetres. A filled cell covers [x,x+1) on each axis.
// Paint solids first, then merge only coplanar faces with identical material and ID.
export function volume() {
  const size = [384, 288, 320], origin = [192, 156, 160]
  const stride = [1, size[0], size[0] * size[1]]
  const cells = new Uint16Array(stride[2] * size[2])
  const colors = new Map(), groups = new Map(), palette = [null]
  let group
  function part(id) {
    if (!groups.has(id)) groups.set(id, {pos: [], norm: [], rgb: []})
    group = id
  }
  function box(x,y,z,w,h,d,color) {
    x = Math.round(x) + origin[0]
    y = Math.round(y) + origin[1]
    z = Math.round(z) + origin[2]
    w = Math.round(w); h = Math.round(h); d = Math.round(d)
    if (x < 0 || y < 0 || z < 0 || x+w > size[0] || y+h > size[1] || z+d > size[2] ||
        !Number.isInteger(x+y+z+w+h+d) || !(w>0 && h>0 && d>0)) {
      throw Error('越界体素 '+[group,x,y,z,w,h,d])
    }
    const key = group + color
    if (!colors.has(key)) {
      colors.set(key, palette.length)
      palette.push({g: groups.get(group), rgb: new Color('#'+color).toArray()})
    }
    const id = colors.get(key)
    for (let k=z;k<z+d;k++) for (let j=y;j<y+h;j++) {
      const start = x + j * stride[1] + k * stride[2]
      cells.fill(id,start,start+w)
    }
  }
  function finish() {
    const scene = new Scene()
    const mat = new MeshStandardMaterial({vertexColors:true, metalness:0, roughness:1})
    let count = 0
    for (let a=0;a<3;a++) {
      const b=(a+1)%3, c=(a+2)%3, W=size[b], H=size[c]
      const mask=new Int32Array(W*H)
      const norm=[0,0,0], p=[0,0,0]
      for (let s=0;s<=size[a];s++) {
        for (let j=0,k=0;j<H;j++) {
          let n=s*stride[a]+j*stride[c]
          for (let i=0;i<W;i++,n+=stride[b]) {
            const l=s>0 ? cells[n-stride[a]]:0, r=s<size[a]?cells[n]:0
            if (a===0 && r) count++
            // Preserve underwater banks and the pool bed for the transmission pass.
            const wet = id => id && palette[id].g===groups.get('pond')
            mask[k++] = !l ? -r : !r ? l : wet(r) && !wet(l) ? l : wet(l) && !wet(r) ? -r : 0
          }
        }
        p[a]=(s-origin[a])/10
        for (let j=0;j<H;j++) for (let i=0;i<W;) {
          const offset=j*W+i, f=mask[offset]
          if (!f) {i++; continue}
          let w=1,h=1
          while (i+w<W && mask[offset+w]===f) w++
          extend: while(j+h<H) {
            for(let x=0;x<w;x++) if(mask[offset+h*W+x]!==f) break extend
            h++
          }
          for (let v=0;v<h;v++) mask.fill(0,offset+v*W,offset+v*W+w)
          norm[a]=Math.sign(f)
          const {g,rgb}=palette[Math.abs(f)]
          for(const corner of f>0 ? [0,1,3,0,3,2]:[0,2,3,0,3,1]) {
            p[b]=(i+(corner&1?w:0)-origin[b])/10
            p[c]=(j+(corner&2?h:0)-origin[c])/10
            g.pos.push(...p); g.norm.push(...norm); g.rgb.push(...rgb)
          }
          i+=w
        }
      }
    }
    for(const [id,{pos,norm,rgb}] of groups) {
      if (!pos.length) throw Error('空模型 '+id)
      const geo=new BufferGeometry()
      geo.setAttribute('position',new Float32BufferAttribute(pos,3))
      geo.setAttribute('normal',new Float32BufferAttribute(norm,3))
      geo.setAttribute('color',new Float32BufferAttribute(rgb,3))
      const mesh=new Mesh(geo,mat)
      mesh.name=id
      scene.add(mesh)
    }
    return {scene,count}
  }
  part('ground')
  return {part,box,finish}
}
