import * as T from 'three';
import {group,mesh,mat,box,cyl,ball,rod,pipe,ring,paint,glow,rng} from './kit.js';
import {wetSpots} from './sea.js';
const PI=Math.PI,tau=PI*2,r=rng(92431),rand=(a,b)=>a+r()*(b-a);
function gull(p){
  const g=group(p);g.userData.live=true;
  const white=0xfffdf1,grey=0xd4dfdf,tip=0x304957;
  ball(g,0,0,0,.184,.074,.083,white,10);
  ball(g,.155,.058,0,.083,.075,.074,white,10);
  cyl(g,.258,.049,0,.009,.031,.107,0xe39529,6).rotation.z=-PI/2;
  for(let s of [-1,1]){
    ball(g,.192,.078,s*.061,.011,.011,.011,tip,7);
    ball(g,-.197,.012,s*.041,.122,.018,.052,grey,8).rotation.y=s*.33;
    rod(g,[-.037,-.051,.026*s],[-.075,-.121,.046*s],.009,0xd88038,5)
  }
  const wings=[];
  for(let s of [1,-1]){
    let a=group(g,0,.027,s*.049);a.userData.live=true;
    let b=group(a,-.014,.081,s*.284);b.userData.live=true;
    function feather(p,pts,c){
      let geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pts.flatMap(([x,y,z])=>[x,y,z*s]),3));
      geo.setIndex([0,1,2,0,2,3]);geo.computeVertexNormals();mesh(p,geo,mat(c,{side:T.DoubleSide}));
    }
    feather(a,[[-.145,0,0],[.116,0,0],[.1,.081,.289],[-.106,.084,.3]],white);
    feather(b,[[-.097,.001,0],[.119,0,0],[.022,-.025,.245],[-.124,-.038,.235]],grey);
    feather(b,[[-.125,-.038,.232],[.023,-.025,.244],[-.14,-.069,.426],[-.123,-.065,.35]],tip);
    for(let i=0;i<3;i++)feather(b,[[-.124,-.039,.16+i*.037],[-.063,-.03,.224+i*.041],[-.166,-.06,.261+i*.047],[-.163,-.06,.21+i*.034]],i?tip:grey);
    wings.push({a,b,s})
  }
  return {g,pose(t,f,beat){
    for(let {a,b,s} of wings){
      a.rotation.x=s*((1-f)*(.076+beat*Math.sin(t*7.7)*.56)+f*.356);
      a.rotation.y=-s*f*1.37;
      b.rotation.y=-s*f*2.48;b.rotation.x=s*(f*.226+(1-f)*beat*.414*Math.sin(t*7.7-.914));
    }
  }}
}
function birds(p,update,perches){
  const points=[()=>new T.Vector3(1.44,1.307,5.82),...perches];
  for(let i=0;i<7;i++){
    let {g,pose}=gull(p);
    let high=rand(4.6,6.88),phase=rand(0,tau),vel=rand(.141,.232),R=rand(3.6,7.4);
    g.scale.setScalar(rand(.808,1.126));
    const smooth=a=>T.MathUtils.smoothstep(a,0,1);
    update.push(t=>{
      let a=t*vel+phase,x=R*Math.cos(a),z=R*.64*Math.sin(a)-1.89;
      let d=0;if(i===4)d=smooth((Math.cos(t*.252+.72)-.63)*3);
      let y=high+.44*Math.sin(2*a);
      if(i===4){x=3.46+3.31*Math.cos(a);z=-1.53+2.38*Math.sin(a);y=T.MathUtils.lerp(y,.272+.082*Math.cos(t*3.45),d)}
      let k=0,loc;
      if(i<3){
        let t1=(t+i*15+6)%48;k=smooth(Math.min(t1/4.8,(18-t1)/4.8));loc=points[i%points.length]();
        x=T.MathUtils.lerp(x,loc.x,k);y=T.MathUtils.lerp(y,loc.y+.123*g.scale.x,k);z=T.MathUtils.lerp(z,loc.z,k)
      }
      g.position.set(x,y,z);g.rotation.y=Math.atan2(-Math.cos(a)*.7,-Math.sin(a))*(1-k)+(.49+i+.09*Math.sin(t*2))*k;
      g.rotation.z=.041*Math.sin(t*1.7+i);g.rotation.x=(1-k)*(.19+.16*Math.sin(a));
      pose(t+.74*i,smooth((k-.933)*17),.074+.795*Math.max(0,Math.cos(t*1.18+phase))**5+.47*k)
    })
  }
}
function rings(p,update){
  for(let water of [true,false]){
    const material=new T.MeshBasicMaterial({color:water?0xc1fcf8:0xffffed,transparent:true,opacity:water?.57:.72,side:T.DoubleSide,depthWrite:false});
    const count=water?136:54,geo=new T.RingGeometry(.924,1,24);geo.rotateX(-PI/2);
    const inst=new T.InstancedMesh(geo,material,count*2);inst.frustumCulled=false;inst.renderOrder=6;p.add(inst);
    const obj=new T.Object3D(),drops=Array.from({length:count},(_,i)=>({h:r(),w:rand(.81,1.32),x:0,z:0,i}));
    function reset(d){
      if(water){d.x=rand(-4.63,9.81);d.z=rand(-9.81,5.21)}
      else{
        let [x,z,w,h]=wetSpots[d.i%wetSpots.length],a=r()*tau,b=Math.sqrt(r())*.327;
        d.x=x+w*b*Math.cos(a);d.z=z+h*b*Math.sin(a);
      }
    }
    drops.forEach(reset);
    update.push(t=>{
      let j=0;
      for(let d of drops){
        let f=(t*d.w+d.i*.738)%1;if(f<d.h)reset(d);d.h=f;
        for(let k=0;k<2;k++){
          let a=f-k*.22,S=a>0&&a<.82?(.022+(water?.16:.122)*a):.000001;
          obj.position.set(d.x,water?.027+.018*Math.sin(3.18*d.z+1.48*d.x+t*1.53)+.012*Math.sin(2.91*d.x-3.64*d.z+t*1.4):.955,d.z);
          obj.scale.set(S,S,S);obj.updateMatrix();inst.setMatrixAt(j,obj.matrix);inst.setColorAt(j,new T.Color(1-.36*f,1-.2*f,1-.21*f));j++
        }
      }
      inst.instanceMatrix.needsUpdate=true;inst.instanceColor.needsUpdate=true;
    })
  }
}
function shower(p,update){
  const count=1820,geo=new T.BufferGeometry(),pos=[],seeds=[];
  for(let i=0;i<count;i++){
    const x=rand(-10,10),y=rand(0,10),z=rand(-10,10),s=r();
    pos.push(x,y,z,x,y,z);seeds.push(s,0,s,1);
  }
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setAttribute('seed',new T.Float32BufferAttribute(seeds,2));
  let timer={value:0},rain={value:1};
  const m=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{time:timer,rain},vertexShader:`
  uniform float time;attribute vec2 seed;varying float alpha;varying float hue;
  void main(){
    vec3 p=position;float h=mod(p.y-time*(3.6+seed.x*2.6),10.);
    p.y=h+(.067+.221*seed.x)*seed.y;p.x=mod(p.x-p.y*.264+10.,20.)-10.;p.z+=p.y*.066;
    float shine=.5+.5*sin(time*3.+position.y*23.);
    alpha=(.18+.42*shine)*(.51+.49*seed.y)*smoothstep(0.,.5,h)*(1.-smoothstep(6.8,9.9,h));
    hue=seed.x;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
  }`,fragmentShader:`
  varying float alpha;varying float hue;uniform float rain;
  void main(){gl_FragColor=vec4(mix(vec3(1.,1.,.95),vec3(1.,.83,.434),hue),alpha*rain);
  #include <colorspace_fragment>
  }`});
  const o=new T.LineSegments(geo,m);o.frustumCulled=false;o.renderOrder=7;p.add(o);
  const arc=mesh(p,new T.RingGeometry(3.02,3.389,88,12,0,PI),new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:{fade:{value:0}},
    vertexShader:`varying vec2 q;void main(){q=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 q;uniform float fade;void main(){
     float x=(length(q)-3.02)/.369;
     vec3 hue=.71+.29*cos(6.28*(x*.81+vec3(.106,.442,.746)));
     gl_FragColor=vec4(hue,fade*sin(3.14159*x)*smoothstep(0.,1.46,q.y));
     #include <colorspace_fragment>
    }`
  }),5.582,.25,-4.18);arc.rotation.y=.72;arc.castShadow=false;arc.renderOrder=6;
  update.push(t=>{
    const f=Math.max(0,Math.sin(Math.min(1,Math.max(0,((t+37)%124-108)/10))*PI));
    timer.value=t;rain.value=1-f*.821;arc.visible=f>.06;arc.material.uniforms.fade.value=.26*f*f;
  })
}
function atmosphere(p,update){
  for(let i=0;i<6;i++){
    let g=group(p,rand(-2.5,5.72),.21,-8.71);
    let o=glow(g,0,.1,0,rand(3,7),rand(.31,1.14),0xd5ffff,.188);
    update.push(t=>{o.position.x=1.13*Math.sin(.21*t+i);o.material.opacity=.12+.09*Math.cos(.33*t+i)})
  }
  for(let i=0;i<7;i++){
    let width=rand(.231,1.43);
    const geo=new T.PlaneGeometry(width,12);
    const o=mesh(p,geo,new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
      uniforms:{gain:{value:1}},vertexShader:`varying vec2 q;void main(){q=uv;vec3 p=position;p.x-=p.y*.55;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
      fragmentShader:`varying vec2 q;uniform float gain;void main(){gl_FragColor=vec4(1.,.836,.41,gain*sin(q.x*3.14159)*sin(q.y*3.14159));}`
    }),-6.471+i*1.716,5.326,-3.141+(i%3)*2.878);
    o.rotation.y=.41;o.castShadow=false;o.renderOrder=5;
    update.push(t=>o.material.uniforms.gain.value=.041+.027*Math.sin(.49*t+i))
  }
}
export function weather(p,update,perches,drips){
  birds(p,update,perches);rings(p,update);shower(p,update);atmosphere(p,update);
  for(let i=0;i<drips.length;i++){
    let d=ball(p,0,0,0,.014,.045,.014,new T.MeshBasicMaterial({color:0xfff8dd}),7);d.userData.live=true;d.renderOrder=8;
    update.push(t=>{let f=(t+.51*i)%(1.82+i*.081),a=drips[i]();
      d.position.copy(a);d.position.y-=3.49*f*f;
      d.visible=d.position.y>(a.x<-4.8||a.z>5.5?.956:0);
    })
  }
}
