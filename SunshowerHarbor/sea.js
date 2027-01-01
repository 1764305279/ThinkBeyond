import * as T from 'three';
import {rng,group,mesh,mat,box,cyl,ball,rod,pipe,ring,paint,label,ink,glow} from './kit.js';
const PI=Math.PI,tau=PI*2,r=rng(8547),rand=(a,b)=>a+(b-a)*r(),pick=a=>a[Math.floor(r()*a.length)];
const basic=(c,a=1)=>new T.MeshBasicMaterial({color:c,transparent:a<1,opacity:a,depthWrite:a===1,side:T.DoubleSide});
export function underwater(p,update){
  box(p,0,-1.635,0,19.97,.071,19.97,0x718e85);
  const pebble=new T.DodecahedronGeometry(1,0);
  for(let i=0;i<1060;i++){
    const x=rand(-4.55,9.83),z=rand(-9.82,5.32),d=Math.min(10-x,10+z);
    let s=Math.min(d*.73,.035+.29*r()**3+(d<1?.119*r():0));
    let o=mesh(p,pebble,pick([0x8fa59a,0x709086,0xa6b2a2,0x729197,0xb6bca8,0x416875,0x6b898a]),x,-1.562,z);
    o.rotation.set(r(),r()*6,r());o.scale.set(s,s*rand(.39,.91),s*rand(.54,1.24));o.castShadow=false;
  }
  for(let [x,z] of [[9.164,.9],[8.6,-.049],[5,-7.211],[-1.55,2.53]]){
    const k=group(p,x,-1.38,z);k.rotation.x=1.27;k.rotation.y=-.23;
    ring(k,0,0,0,.35,.12,0x1c3c44,28,8);ring(k,0,0,.09,.312,.028,0x324e50,20);
    for(let i=0;i<24;i++){
      let a=tau*i/24;
      box(k,.467*Math.cos(a),.467*Math.sin(a),0,.014,.047,.126,0x2d484c).rotation.z=a
    }
  }
  for(let i=0;i<36;i++){
    const x=9.326-.72*Math.sin(i*.129),z=-5+i*.17;
    const link=ring(p,x,-1.41+Math.sin(i*.3)*.066,z,.091,.023,i%2?0x795745:0x655445,12,4);
    link.rotation.y=PI/2;link.rotation.x=(i%2)*PI/2;link.scale.x*=1.27;
  }
  for(let i=0;i<63;i++){
    let x=i<22?rand(8.7,9.73):rand(-4.46,9.29),z=rand(-9.6,4.34);
    let y=-1.53;
    if(i>45){x=-4.69;z=rand(-6.85,4.82);y=-.21}
    const g=group(p,x,y,z);g.userData.live=true;
    for(let j=0;j<9;j++){
      let h=rand(.22,.69)*(y>-.4?-1:1),s=rand(-.17,.17),z=rand(-.1,.1);
      const pts=[],ix=[];
      for(let k=0;k<6;k++){
        let a=k/5,b=Math.sin(a*5+j)*.035,xx=s*(a+.4)+b,w=.031*(1-a**3);
        pts.push(xx-w,h*a,z*a+b,xx+w,h*a,z*a+b);
        if(k>0){let t=2*k;ix.push(t-2,t-1,t,t-1,t+1,t)}
      }
      let geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pts,3));geo.setIndex(ix);geo.computeVertexNormals();
      mesh(g,geo,mat(pick([0x30695c,0x558954,0x76a254,0x447851,0x235f56]),{side:T.DoubleSide})).castShadow=false;
    }
    update.push(t=>{g.rotation.z=.18*Math.sin(1.55*t+i*.6);g.rotation.x=.16*Math.cos(1.32*t+.84*i)})
  }
  for(let i=0;i<29;i++){
    const g=group(p);g.userData.live=true;
    const silver=i%5?0x9ecac2:0xf5b957;
    ball(g,0,0,0,.154,.058,.043,silver,8);ball(g,.017,.026,0,.126,.036,.041,0x216879,8);
    cyl(g,-.178,.004,0,.009,.095,.131,silver,4).rotation.z=-PI/2;
    for(let f of [-1,1])ball(g,.091,.008,f*.032,.011,.014,.007,0x102c36,6);
    const X=i<13?8.81+(i%3)*.135:rand(-2.4,6.5),Z=i<13?rand(-5.78,1.2):rand(-6,2.1),w=i<13?.49:1.19;
    g.scale.setScalar(rand(.68,1.21));
    update.push(t=>{
      let a=i*.8+t*(.348+i%3*.043);
      g.position.set(X+w*Math.sin(a),-.65-.26*Math.sin(i*1.5)-.073*Math.cos(t+i),Z+1.72*Math.cos(a));
      g.rotation.y=Math.atan2(1.72*Math.sin(a),w*Math.cos(a))+.104*Math.sin(t*7+i)
    })
  }
}
function tetra(p,x,y,z,s,a,b){
  let g=group(p,x,y,z,a);g.rotation.z=b;g.scale.setScalar(s);
  const c=pick([0xc5cfcf,0xd7dacf,0xc2c9c6,0xd0d4ce,0xa4baba]);
  for(let i=0;i<4;i++){
    let n=i?new T.Vector3(.9428*Math.sin(i*tau/3),-1/3,.9428*Math.cos(i*tau/3)):new T.Vector3(0,1,0);
    let arm=group(g);arm.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),n);
    cyl(arm,0,.35,0,.186,.302,.901,c,10);cyl(arm,0,.823,0,.162,.186,.046,c,10);
    cyl(arm,0,.846,0,.037,.037,.004,0x93a5a3,8);
  }
}
export function splash(p,update){
  for(let i=0;i<21;i++){
    const a=i*2.38,d=.18+.23*Math.sqrt(i),s=rand(.55,.951);
    let x=8.25+Math.sin(a)*d,z=-7.34+1.17*Math.cos(a)*d;
    tetra(p,x,.934-i*.087,z,s,i*1.6,i*.939);
  }
  for(let i=0;i<10;i++)tetra(p,-3.92+.7*i,rand(-.17,.36),-9.477,rand(.435,.613),i*2.6,i*1.4);
  for(let i=0;i<66;i++){
    const a=i*.853,d=rand(1.175,1.571),k=group(p,8.25+d*Math.sin(a),0,-7.34+d*Math.cos(a));
    k.userData.live=true;
    for(let j=0;j<5;j++){
      let q=rand(.057,.156);ball(k,rand(-.143,.143),r()*.056,rand(-.089,.089),q,.55*q,q,j%2?0xf6fff4:0xb8f8ed,7).castShadow=false
    }
    update.push(t=>{k.position.y=.03+.122*Math.sin(t*1.56+a*1.1);k.scale.setScalar(.71+.33*Math.sin(t*1.56+a*1.1))})
  }
  for(let [x,z,color,num] of [[5.76,-3.94,0xf66030,'08'],[.26,-4.94,0xffac25,'12'],[7.21,1.13,0xf08433,'05']]){
    let g=group(p,x,0,z,.72);g.userData.live=true;
    ball(g,0,.046,0,.268,.302,.268,color,14);
    cyl(g,0,.067,0,.266,.268,.141,0xf7ebc6,24);cyl(g,0,.346,0,.069,.103,.096,0x466570);
    ring(g,0,.433,0,.064,.015,0x754c32,12);
    label(g,0,.072,.271,.232,.124,paint(128,64,(c,w,h)=>{c.font='bold 62px monospace';c.fillStyle='#795345';c.textAlign='center';c.fillText(num,64,53)}));
    pipe(p,[[x,-.05,z],[x+.066,-.9,z+.074],[x+.531,-1.5,z+.17]],.016,0x305452);
    update.push(t=>{g.position.y=.044*Math.sin(x+t*1.66);g.rotation.z=.077*Math.sin(z+t*1.29)})
  }
}
const common=`
float hash(vec2 p) {
  vec3 p3=fract(vec3(p.xyx)*vec3(.1031,.11369,.13787));
  p3+=dot(p3,p3.yzx+19.19);
  return fract((p3.x+p3.y)*p3.z);
}
float noise(vec2 p){
 vec2 u=fract(p);p=floor(p);u=u*u*(3.-2.*u);
 return mix(mix(hash(p),hash(p+vec2(1.,0.)),u.x),mix(hash(p+vec2(0.,1.)),hash(p+1.),u.x),u.y);
}
float swell(vec2 p,float t){
 return sin(3.18*p.y+1.48*p.x+t*1.53)*.018+sin(2.91*p.x-3.64*p.y+t*1.4)*.012+sin(7.8*p.y+2.38*p.x-t*2.18)*.006;
}
`;
const vert=common+`
uniform mat4 mirrorVP;
uniform float time;
uniform float kind;
varying vec3 W;
varying vec2 coords;
varying vec4 proj;
void main(){
 vec4 world=modelMatrix*vec4(position,1.);
 coords=uv;
 if(kind<.5 || (kind>1.5 && uv.y>.97)) world.y+=swell(world.xz,time);
 W=world.xyz;proj=mirrorVP*world;
 gl_Position=projectionMatrix*viewMatrix*world;
}`;
const frag=common+`
varying vec3 W;
varying vec2 coords;
varying vec4 proj;
uniform sampler2D mirror;
uniform float time;
uniform float kind;
float footprint(vec2 p,vec2 center,vec2 sz){vec2 d=abs(p-center)-sz;return length(max(d,vec2(0.)))+min(max(d.x,d.y),0.);}
void main(){
 vec2 p=W.xz;
 float t=time;
 vec2 wave=p*vec2(1.7,5.8)+vec2(.32,-.71)*t;
 wave.x+=.56*sin(p.y*2.3+.91*t);
 float a=noise(wave),b=noise(wave*2.25+vec2(t*.26,t*.38)),c=noise(wave*.37+t*.24);
 float f=a*.56+b*.2+c*.24;
 vec3 col; float alpha;
 if(kind>1.5){
   float h=clamp(-W.y/1.6,0.,1.);
   col=mix(vec3(.164,.764,.755),vec3(.034,.389,.514),.13+h*.81);
   float u=W.x-W.z;
   float ladder=noise(vec2(u*.85+sin(W.y*2.+t)*.04,W.y*.28+t*.04));
   col+=.17*smoothstep(.52,.87,ladder)*(1.-h);
   col+=.072*step(.7,noise(vec2(u*8.+t*.31,W.y*12.)));
   col=mix(col,vec3(.68,1.,.94),smoothstep(-.115,.016,W.y)*.72);
   alpha=.45+.18*h;
 }else{
   bool ground=kind>.5;
   vec2 screen=proj.xy/proj.w*.5+.5;
   vec2 block=floor(vec2(a-.5,f-.5)*12.)/12.;
   vec2 scatter=(vec2(b,c)-.5)*vec2(.021,.042)+block*vec2(.032,.083);
   vec2 uvR=clamp(screen+scatter*(ground?.11:1.),vec2(.001),vec2(.999));
   vec4 refl=texture2D(mirror,uvR);
   float luma=dot(refl.rgb,vec3(.299,.587,.114));
   if(ground){
     float radius=length(coords*2.-1.);
     float mask=radius+.23*noise(p*4.)+.081*noise(p*11.)+.177*noise(p*1.4);
     if(mask>1.099) discard;
     col=mix(vec3(.777,.893,.93),pow(max(vec3(.001),refl.rgb),vec3(.45))*.72+vec3(.147,.22,.24),refl.a*.94);
     col+=.1*step(.62,b);
     if(mask>1.05)col=vec3(.586,.708,.724);
     if(mask>1.072&&a>.42)col=vec3(.956,.985,.946);
     alpha=.63;
   }else{
     float boat=min(min(footprint(p,vec2(-3.42,-3.55),vec2(1.13,2.02)),footprint(p,vec2(-3.42,1.68),vec2(1.14,2.01))),footprint(p,vec2(4.06,4.16),vec2(2.26,1.09)));
     float shore=min(min(p.x+4.8,5.5-p.y),footprint(p,vec2(-.69,-8.31),vec2(4.17,.896)));
     float shade=1.-smoothstep(-.08,1.04,min(boat,shore)+.43*(a-.45));
     float glass=.29*noise(p*.61+t*.066)+.71*f;
     col=mix(vec3(.127,.665,.726),vec3(.428,.872,.812),smoothstep(.31,.71,glass));
     col+=.045*step(.574,f)+.034*step(.64,b)-.035*step(f,.376);
     col=mix(col,vec3(.048,.353,.443),.83*shade);
     vec3 shape=mix(vec3(.043,.337,.441),vec3(.134,.574,.613),step(.139,luma));
     shape=mix(shape,vec3(.608,.879,.833),step(.422,luma));
     shape=mix(shape,vec3(.889,.984,.938),step(.814,luma));
     if(refl.r>refl.g*1.62 && refl.r>.31)shape=mix(shape,vec3(.973,.585,.295),.64);
     float breakup=.85-.27*step(.59,b)-.19*step(a,.32);
     col=mix(col,shape,clamp(refl.a*breakup,0.,1.));
     float foam=1.-smoothstep(.042,.117,abs(min(boat,shore)-.14+.151*(b-.5)));
     col=mix(col,vec3(.795,.982,.94),foam*.71*step(.43,f));
     float flash=smoothstep(.702,.746,f+.058*sin(t*1.6+p.y*4.));
     col=mix(col,vec3(.94,1.,.97),flash);
     if(a>.851 && c>.54 && b>.354)col=vec3(1.,.99,.836);
     alpha=.82+.104*max(refl.a,shade);
   }
 }
 gl_FragColor=vec4(pow(max(col,vec3(0.)),vec3(2.2)),alpha);
 #include <colorspace_fragment>
}`;
export const wetSpots=[[3.62,7.514,3.01,1.186],[.48,9.137,3.16,.763],[-4.45,7.818,1.98,.847],[-8.21,8.297,2.48,1.12],[5.495,8.36,1.51,.713],[-5.46,-2.15,.685,2.98],[8.21,8.81,2.033,.908],[2.137,6.437,1.071,.423]];
export function ocean(root,update){
  const g=group(root);g.userData.live=true;
  const timer={value:0};
  function pass(w,h){
    const target=new T.WebGLRenderTarget(w,h,{minFilter:T.LinearFilter,magFilter:T.LinearFilter});
    return {target,mat:new T.Matrix4()}
  }
  const sea=pass(768,576),pud=pass(448,336);
  function shader(kind,source){
    return new T.ShaderMaterial({vertexShader:vert,fragmentShader:frag,uniforms:{time:timer,kind:{value:kind},mirror:{value:source.target.texture},mirrorVP:{value:source.mat}},transparent:true,depthWrite:kind===0,side:T.DoubleSide,forceSinglePass:true});
  }
  function surface(x,y,z,w,h,kind,angle=0){
    const geo=kind===0?new T.PlaneGeometry(w,h,172,172):new T.PlaneGeometry(w,h,kind===2?138:1,1);
    let o=mesh(g,geo,shader(kind,kind===1?pud:sea),x,y,z);o.castShadow=o.receiveShadow=false;
    if(kind===2)o.rotation.y=angle;else o.rotation.x=-PI/2;
    o.renderOrder=kind===0?2:kind===2?3:4;return o;
  }
  surface(2.6,0,-2.25,14.8,15.5,0);
  surface(10,-.833,-3.052,13.89,1.666,2,PI/2);
  surface(2.6,-.833,-10,14.8,1.666,2);
  for(const [x,z,w,d] of wetSpots)surface(x,.948,z,w,d,1);
  update.push(t=>timer.value=t);
  const mirrorCamera=new T.PerspectiveCamera(),v=new T.Vector3(),plane=new T.Plane(new T.Vector3(0,1,0),0);
  const reflect=(renderer,scene,cam,src,y)=>{
    const mc=mirrorCamera;mc.copy(cam);
    cam.getWorldDirection(v);v.y*=-1;
    mc.position.y=2*y-cam.position.y;mc.up.set(0,-1,0);mc.lookAt(v.add(mc.position));mc.updateMatrixWorld();
    src.mat.multiplyMatrices(mc.projectionMatrix,mc.matrixWorldInverse);
    plane.constant=-y-.035;
    renderer.clippingPlanes=[plane];renderer.setRenderTarget(src.target);renderer.render(scene,mc)
  };
  return (renderer,scene,cam,water,wet)=>{
    const bg=scene.background;scene.background=null;
    g.visible=false;renderer.setClearColor(0x000000,0);
    if(water)reflect(renderer,scene,cam,sea,0);
    if(wet)reflect(renderer,scene,cam,pud,.93);
    renderer.clippingPlanes=[];renderer.setRenderTarget(null);g.visible=true;scene.background=bg;
  }
}
