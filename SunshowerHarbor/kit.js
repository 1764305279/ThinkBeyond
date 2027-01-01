import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
const palette=new Map(), shapes=new Map();
const geom=(key,fn)=>{if(!shapes.has(key)) shapes.set(key,fn());return shapes.get(key)};
export function rng(seed=1234){
  return ()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
}
export function group(p,x=0,y=0,z=0,ry=0){const o=new T.Group();o.position.set(x,y,z);o.rotation.y=ry;p?.add(o);return o}
export function mat(c,opts){
  if(c?.isMaterial) return c;
  if(opts) return new T.MeshLambertMaterial({color:c,...opts});
  if(!palette.has(c))palette.set(c,new T.MeshLambertMaterial({color:c}));
  return palette.get(c);
}
export function mesh(p,g,c,x=0,y=0,z=0){
  const o=new T.Mesh(g,Array.isArray(c)?c:mat(c));o.position.set(x,y,z);
  o.receiveShadow=true;o.castShadow=!o.material.transparent && !o.material.isMeshBasicMaterial;p?.add(o);return o
}
export function box(p,x,y,z,w,h,d,c,b=0){
  if(b>0){
    const g=geom(['b',w,h,d,b].join(),()=>{const geo=new RoundedBoxGeometry(w,h,d,1,b);geo.clearGroups();return geo});
    return mesh(p,g,c,x,y,z);
  }
  const o=mesh(p,geom('cube',()=>new T.BoxGeometry()),c,x,y,z);o.scale.set(w,h,d);return o;
}
export function cyl(p,x,y,z,a,b,h,c,n=12){
  const f=Math.max(a,b)||1;
  const o=mesh(p,geom(['c',a/f,b/f,n].join(),()=>new T.CylinderGeometry(a/f,b/f,1,n)),c,x,y,z);o.scale.set(f,h,f);return o;
}
export function ball(p,x,y,z,a,b,d,c,n=10){
  const o=mesh(p,geom('s'+n,()=>new T.SphereGeometry(1,n,Math.max(4,n>>1))),c,x,y,z);o.scale.set(a,b,d);return o;
}
export const V=a=>a.isVector3?a:new T.Vector3(...a);
const UP=new T.Vector3(0,1,0);
export function rod(p,a,b,r,c,n=7){
  a=V(a);b=V(b);const v=b.clone().sub(a),mid=a.clone().lerp(b,.5);
  const o=cyl(p,mid.x,mid.y,mid.z,r,r,v.length(),c,n);o.quaternion.setFromUnitVectors(UP,v.normalize());return o;
}
export function pipe(p,pts,r,c,n=16,s=6){
  return mesh(p,new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(V)),n,r,s,false),c);
}
export function ring(p,x,y,z,r,t,c,n=24,s=6){
  const o=mesh(p,geom(['t',t/r,n,s].join(),()=>new T.TorusGeometry(1,t/r,s,n)),c,x,y,z);
  o.scale.setScalar(r);return o;
}
export function ink(p,pts,c=0x30495a){
  const o=new T.Line(new T.BufferGeometry().setFromPoints(pts.map(V)),c.isMaterial?c:new T.LineBasicMaterial({color:c}));p.add(o);return o;
}
export function paint(w,h,fn){
  const el=document.createElement('canvas');el.width=w;el.height=h;fn(el.getContext('2d'),w,h);
  const t=new T.CanvasTexture(el);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t;
}
export function label(p,x,y,z,w,h,t,ry=0){
  const o=mesh(p,new T.PlaneGeometry(w,h),mat(0xffffff,{map:t,side:T.DoubleSide,alphaTest:.34,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}),x,y,z);
  o.rotation.y=ry;o.castShadow=false;return o;
}
export function glow(p,x,y,z,w,h,c=0xffefac,a=.6){
  const t=geom('glow',()=>paint(128,128,ctx=>{let g=ctx.createRadialGradient(64,64,0,64,64,64);g.addColorStop(0,'#fff');g.addColorStop(.24,'#ffffff6a');g.addColorStop(1,'#ffffff00');ctx.fillStyle=g;ctx.fillRect(0,0,128,128)}));
  let o=new T.Sprite(new T.SpriteMaterial({map:t,color:c,opacity:a,transparent:true,depthWrite:false,blending:T.AdditiveBlending}));o.position.set(x,y,z);o.scale.set(w,h,1);p.add(o);return o
}
// Batch opaque painted parts in the local space of each independent moving assembly.
// Preserve pivots, hand painted maps, custom shaders and transparent draw order.
export function bake(root){
  root.updateMatrixWorld(true);
  function combine(p){
    const buckets=new Map(),keep=[];
    const inv=p.matrixWorld.clone().invert();
    function visit(o){
      if(o!==p&&o.userData.live){if(o.children.length) combine(o);return}
      if((o.isMesh||o.isLine)&&o.visible&&!o.isInstancedMesh&&!o.isSkinnedMesh){
        const m=o.material,g=o.geometry;
        if(!m||Array.isArray(m)||m.isShaderMaterial||m.map||m.transparent||m.emissive?.getHex()||m.alphaMap||g.morphAttributes?.position||o.isLineLoop||!g.attributes.position||(!o.isLine&&!g.attributes.normal)){o.children.forEach(visit);return}
        const key=[m.type,m.side,m.flatShading,m.fog,m.depthWrite,o.isLine,o.castShadow,o.receiveShadow,o.renderOrder].join();
        if(!buckets.has(key))buckets.set(key,[]);
        buckets.get(key).push(o);
      }
      o.children.forEach(visit);
    }
    p.children.forEach(visit);
    for(const objects of buckets.values()){
      if(objects.length<2)continue;
      const src=objects[0], line=src.isLine;
      let nv=0,ni=0;
      for(const o of objects){const g=o.geometry,n=g.attributes.position.count;nv+=n;ni+=line&&!o.isLineSegments?(n-1)*2:(g.index?.count||n)}
      const pos=new Float32Array(nv*3),norm=new Float32Array(nv*3),col=new Float32Array(nv*3),ix=nv>65535?new Uint32Array(ni):new Uint16Array(ni);
      let cursor=0,id=0;const v=new T.Vector3(),tr=new T.Matrix4(),normal=new T.Matrix3();
      for(const o of objects){
        const g=o.geometry,a=g.attributes,mc=o.material.color;
        tr.multiplyMatrices(inv,o.matrixWorld);normal.getNormalMatrix(tr);
        let offset=cursor;
        for(let j=0;j<a.position.count;j++,cursor++){
          v.fromBufferAttribute(a.position,j).applyMatrix4(tr).toArray(pos,cursor*3);
          if(!line)v.fromBufferAttribute(a.normal,j).applyMatrix3(normal).normalize().toArray(norm,cursor*3);
          if(a.color&&o.material.vertexColors)v.fromBufferAttribute(a.color,j);else v.setScalar(1);
          v.x*=mc.r;v.y*=mc.g;v.z*=mc.b;v.toArray(col,cursor*3)
        }
        if(line&&!o.isLineSegments){for(let j=offset;j<cursor-1;j++){ix[id++]=j;ix[id++]=j+1}}
        else {
          const flip=!line&&tr.determinant()<0;
          for(let j=0;j<(g.index?.count||a.position.count);j++){
            let k=flip?j+(j%3===0?1:j%3===1?-1:0):j;
            ix[id++]=offset+(g.index?g.index.getX(k):k)
          }
        }
        o.removeFromParent();
      }
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.BufferAttribute(pos,3));
      if(!line)g.setAttribute('normal',new T.BufferAttribute(norm,3));
      g.setAttribute('color',new T.BufferAttribute(col,3));
      g.setIndex(new T.BufferAttribute(ix,1));
      const m=src.material.clone();m.color.set(0xffffff);m.vertexColors=true;
      const b=line?new T.LineSegments(g,m):new T.Mesh(g,m);
      b.castShadow=src.castShadow;b.receiveShadow=src.receiveShadow;b.renderOrder=src.renderOrder;p.add(b);
    }
  }
  combine(root);
  function prune(o){
    [...o.children].forEach(prune);
    if(o!==root&&o.isGroup&&!o.userData.live&&!o.children.length)o.removeFromParent()
  }
  prune(root);
}
