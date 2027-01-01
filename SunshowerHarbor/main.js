import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {group,mesh,paint,bake,rng} from './kit.js';
import {harbor} from './harbor.js';
import {town} from './town.js';
import {boats} from './boats.js';
import {props} from './props.js';
import {underwater,ocean,splash} from './sea.js';
import {weather} from './weather.js';
const canvas=document.querySelector('canvas'),renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
renderer.outputColorSpace=T.SRGBColorSpace;renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=false;
const scene=new T.Scene(), camera=new T.PerspectiveCamera(24,1,.1,230);
scene.fog=new T.FogExp2(0xdff7fa,.002);
const root=group(scene),updates=[],perches=[],drips=[];
function part(name,fn){
  const g=group(root);g.name=name;fn(g,updates);bake(g);return g;
}
part('汐音港 · 防波堤',(g,u)=>harbor(g,u,drips));
part('汐音坂 · 渔协与候船室',town);
part('港边 · 放学以后',props);
part('船团',(g,u)=>boats(g,u,perches,drips));
part('礁石与浮标',splash);
const lower=part('海床',underwater);
const reflection=ocean(scene,updates);
const particles=group(scene);weather(particles,updates,perches,drips);bake(particles);
const hemi=new T.HemisphereLight(0xe5f6ff,0xa6cfdd,1.97);scene.add(hemi);
const sun=new T.DirectionalLight(0xffedcd,2.07);sun.position.set(-8,16,9);sun.castShadow=true;
Object.assign(sun.shadow.camera,{left:-14.9,right:14.9,bottom:-15,top:15,near:.5,far:48});
sun.shadow.camera.updateProjectionMatrix();sun.shadow.mapSize.set(2048,2048);
sun.shadow.normalBias=.014;sun.shadow.bias=-.00013;sun.shadow.radius=2.2;scene.add(sun);
const fill=new T.DirectionalLight(0xccf4ff,.614);fill.position.set(6,5,-9);scene.add(fill);
const sky=paint(1024,1024,(c,w,h)=>{
  const grad=c.createLinearGradient(0,0,0,h);
  for(const [s,k] of [[0,'#b7e2ef'],[.31,'#e1f5fa'],[.67,'#f7fbf5'],[1,'#d9edf0']])grad.addColorStop(s,k);
  c.fillStyle=grad;c.fillRect(0,0,w,h);
  let random=rng(924);c.filter='blur(12px)';
  for(let i=0;i<110;i++){c.beginPath();c.ellipse(random()*w,random()*h*.39,random()*194,random()*16,0,0,7);c.fillStyle='#ffffff1c';c.fill()}
});sky.wrapS=T.MirroredRepeatWrapping;scene.background=sky;
const shade=paint(512,512,(c,w,h)=>{
  c.filter='blur(20px)';c.fillStyle='#31566d77';c.fillRect(69,69,379,379);c.fillStyle='#437b8f7c';c.fillRect(82,80,354,354)
});
const contact=mesh(scene,new T.PlaneGeometry(27.3,27.3),new T.MeshBasicMaterial({map:shade,transparent:true,opacity:.65,depthWrite:false}),.26,-2.015,-.16);
contact.rotation.x=-Math.PI/2;contact.castShadow=false;
const controls=new OrbitControls(camera,canvas);controls.enableDamping=true;controls.dampingFactor=.108;
controls.minDistance=1.24;controls.maxDistance=150;controls.maxPolarAngle=Math.PI*.56;controls.minPolarAngle=.03;
controls.rotateSpeed=.586;controls.panSpeed=.785;controls.zoomSpeed=1.01;controls.zoomToCursor=true;controls.screenSpacePanning=true;
let auto=true,dirty=true,dist=1,lastShadow=-10,lastMirror=-10,lastWet=-10;
function home(){
  auto=true;controls.target.set(0,.81,0);
  camera.position.copy(controls.target).addScaledVector(new T.Vector3(.703,.82,1).normalize(),dist);controls.update();dirty=true
}
function resize(){
  const w=innerWidth,h=innerHeight,a=w/h;
  renderer.setPixelRatio(Math.min(devicePixelRatio,2,Math.sqrt(3600000/(w*h))));
  renderer.setSize(w,h,false);camera.aspect=a;camera.updateProjectionMatrix();
  dist=Math.max(10.64,15.91/a)/Math.tan(camera.fov*Math.PI/360);
  controls.maxDistance=dist*2.35;
  if(auto)home();dirty=true
}
controls.addEventListener('start',()=>{auto=false});controls.addEventListener('change',()=>{dirty=true});
window.addEventListener('resize',resize);resize();
const ray=new T.Raycaster(),mouse=new T.Vector2();
let anim=null;
canvas.addEventListener('dblclick',e=>{
  mouse.set(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2);
  ray.setFromCamera(mouse,camera);
  const hit=ray.intersectObject(root,true).find(h=>h.point.y>-.08&&h.object.isMesh);
  if(!hit||camera.position.distanceTo(controls.target)<9){home();anim=null;return}
  const dir=camera.position.clone().sub(controls.target).normalize();
  anim={from:camera.position.clone(),target:controls.target.clone(),to:hit.point.clone().addScaledVector(dir,10.6),at:hit.point.clone(),time:performance.now()};
  auto=false
});
controls.addEventListener('start',()=>anim=null);
window.addEventListener('keydown',e=>{if(e.key==='Home'||e.key.toLowerCase()==='r'){anim=null;home()}});
const clock=new T.Clock();let t=0,frames=0;
function frame(sec,force=false){
  if(anim){
    let f=T.MathUtils.smoothstep((performance.now()-anim.time)/605,0,1);
    camera.position.lerpVectors(anim.from,anim.to,f);controls.target.lerpVectors(anim.target,anim.at,f);
    if(f>=1)anim=null
  }
  controls.update();camera.updateMatrixWorld();controls.target.clamp(new T.Vector3(-11,-1.85,-11),new T.Vector3(11,8,11));
  updates.forEach(fn=>fn(sec));sun.intensity=2.046+.107*Math.sin(.284*sec);sky.offset.x=sec*.0024;
  const w=force||dirty||sec-lastMirror>.108,h=force||dirty||sec-lastWet>.302;
  if(w||h){
    particles.visible=lower.visible=contact.visible=false;reflection(renderer,scene,camera,w,h);particles.visible=lower.visible=contact.visible=true;
    if(w)lastMirror=sec;if(h)lastWet=sec
  }
  if(force||sec-lastShadow>.324){renderer.shadowMap.needsUpdate=true;lastShadow=sec}
  renderer.render(scene,camera);frames++;dirty=false;
}
function loop(){
  if(!document.hidden){t+=Math.min(clock.getDelta(),.07);frame(t)}
  requestAnimationFrame(loop)
}
if(__PROOF__){
 window.proof={
  view(eye,at,Tm=2){camera.position.set(...eye);controls.target.set(...at);auto=false;controls.update();frame(Tm,true);frame(Tm,true)},
  shot(Tm=1){frame(Tm,true);frame(Tm,true);return canvas.toDataURL('image/png')},
  stats(){return {draws:renderer.info.render.calls,triangles:renderer.info.render.triangles,frames,eye:camera.position.toArray(),at:controls.target.toArray()}},
  root,home
 }
}
frame(0,true);frame(.05,true);loop();
