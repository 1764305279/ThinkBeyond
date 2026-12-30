const view=document.querySelector('#view')
const renderer=new T.WebGLRenderer({canvas:view,alpha:true,antialias:true,powerPreference:'high-performance'})
renderer.shadowMap.enabled=true
renderer.shadowMap.type=T.PCFSoftShadowMap
const scene=new T.Scene(),camera=new T.OrthographicCamera(-12,12,8,-8,.1,100)
const hud=document.querySelector('#effects'),ctx=hud.getContext('2d')
const toScreen=new T.Vector3(),ray=new T.Raycaster(),plane=new T.Plane(new T.Vector3(0,1,0))
const size={w:0,h:0,unit:0}
let zoom=1,panX=0,panZ=0
function thumbnail(obj,close=false) {
  const s=new T.Scene(),cam=new T.OrthographicCamera(-1,1,1,-1,.01,30)
  const copy=obj.clone()
  s.add(copy)
  lightScene(s,false)
  copy.rotation.y=close?-.23:.18
  const bounds=new T.Box3().setFromObject(copy),center=bounds.getCenter(new T.Vector3())
  const dim=bounds.getSize(new T.Vector3())
  const r=close?.805:Math.max(dim.x,dim.y,dim.z)*.61
  if(close)center.set(0,1.257,0)
  cam.position.set(0,close?2.79:6,8)
  cam.lookAt(center)
  Object.assign(cam,{left:-r,right:r,top:r,bottom:-r})
  cam.updateProjectionMatrix()
  renderer.render(s,cam)
  return view.toDataURL()
}
renderer.setSize(216,216,false)
const portraits=mascots.map(obj=>thumbnail(obj,true))
const buildings=Array.from({length:6},(_,i)=>[building(i,1)])
const tiles=buildings.map(a=>thumbnail(a[0]))
ground(scene)
lightScene(scene,true)
const world=group(scene),villagers=group(scene)
const objects=new Map(),trails=[],sparks=[]
let layoutKey=''
function positionView() {
  const b=state.battle
  const w=size.w,h=size.h
  const narrow=w<h*.9
  const top= narrow ? h*.194 : Math.min(88,h*.13)
  const bottom= narrow ? h*.25 : Math.min(141,h*.205)
  const maxW=b?26.4:narrow?20.25:23.3
  const maxH=b?14.7:narrow?17.9:11.8
  size.unit=Math.min(w/maxW,(h-top-bottom)/maxH)*zoom
  const f=size.unit
  const aim=(b?-.42:-.71)+panZ
  const angle=narrow?.872:.743
  camera.position.set(panX,36*sin(angle),36*cos(angle)+aim)
  camera.lookAt(panX,0,aim)
  const center=(h+top-bottom)/2
  Object.assign(camera,{left:-w/2/f,right:w/2/f,top:center/f,bottom:(center-h)/f})
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
}
function resize() {
  const w=innerWidth,h=innerHeight,dpr=Math.min(devicePixelRatio,2,2100/Math.max(w,h))
  Object.assign(size,{w,h})
  renderer.setPixelRatio(dpr)
  renderer.setSize(w,h,false)
  hud.width=Math.round(w*dpr)
  hud.height=Math.round(h*dpr)
  ctx.setTransform(dpr,0,0,dpr,0,0)
  positionView()
}
function screen(x,y,z) {
  toScreen.set(x,y,z).project(camera)
  return [(toScreen.x+1)*size.w/2,(1-toScreen.y)*size.h/2]
}
function groundAt(x,y) {
  ray.setFromCamera(new T.Vector2(x*2/size.w-1,1-y*2/size.h),camera)
  return ray.ray.intersectPlane(plane,new T.Vector3())
}
function syncWorld() {
  const b=state.battle,s=state.save
  const key=b?'battle'+b.stage:JSON.stringify([s.built,s.slots])
  if(layoutKey!==key){
    world.clear()
    villagers.clear()
    objects.clear()
    layoutKey=key
    trails.length=sparks.length=0
    const bases=b?b.bases:s.built.flatMap((level,i)=>{
      const [x,z]=state.sites[s.slots[i]]
      return level?[{x,z,kind:state.types[i],id:i,level}]:[]
    })
    for(const a of bases){
      const l=(a.level||1)-1,k=a.kind
      const m=(buildings[k][l]??=building(k,l+1)).clone()
      m.position.set(a.x,0,a.z)
      world.add(m)
      objects.set(a.id,m)
    }
    if(!b)for(let i=0;i<7;i++){
      const toy=mascots[i%4].clone()
      toy.scale.setScalar(i===0?1.07:.733)
      villagers.add(toy)
    }
    zoom=1
    panX=panZ=0
    positionView()
  }
  if(!b)return
  if(b.shots.length&&Math.random()<.21)sound('hit')
  for(const a of b.shots)trails.push({...a,age:0})
  for(const a of b.bases){
    const obj=objects.get(a.id)
    if(!a.hp&&obj.visible){
      obj.visible=false
      burst(a.x,1,a.z,30)
      sound('boom')
    }
    if(a.kind===4&&a.cool>0)obj.rotation.y=a.face+.36
    obj.scale.y=1-.113*a.hit/.16
    obj.rotation.z=sin(a.hit*39)*.04
  }
  for(const u of b.units){
    let toy=objects.get(u.id)
    if(!toy){
      toy=mascots[u.kind].clone()
      toy.scale.setScalar(u.kind===5?1.14:u.kind===1?.843:.729)
      world.add(toy)
      objects.set(u.id,toy)
      burst(u.x,.36,u.z,6)
    }
    toy.userData.run=Number(Math.hypot(toy.position.x-u.x,toy.position.z-u.z)>.003)
    toy.position.set(u.x,u.hit*.49,u.z)
    toy.rotation.y=u.face
    toy.rotation.z=u.hit*1.08
  }
  for(const [id,toy] of objects)if(id>=20&&!b.units.some(u=>u.id===id)){
    burst(toy.position.x,.592,toy.position.z,11)
    world.remove(toy)
    objects.delete(id)
  }
}
function burst(x,y,z,n) {
  for(let i=0;i<n;i++){
    const a=Math.random()*TAU,d=1+Math.random()*2.65
    sparks.push({x,y,z,vx:d*sin(a),vz:d*cos(a),vy:2+Math.random()*4,age:0,
      color:['#fff6cc','#ffb52b','#ff6021','#fff'][i%4]})
  }
}
function oval(x,y,r,s,color) {
  ctx.fillStyle=color
  ctx.beginPath()
  ctx.ellipse(x,y,r,s,0,0,TAU)
  ctx.fill()
}
function drawScene(t,dt) {
  const b=state.battle,f=size.unit
  ctx.clearRect(0,0,size.w,size.h)
  if(!b){
    const walks=[[-1.01,2.727],[-4.471,.88],[3.9,.919],[2.236,2.385],[-6.726,-.084],[6.646,.431],[.015,5.673]]
    villagers.children.forEach((toy,i)=>{
      const [x,z]=walks[i],a=t*.851+i*2.5
      const d=i?.756:.171
      toy.position.set(x+d*sin(a),0,z+d*.311*cos(a))
      toy.rotation.y=i?cos(a)*1.183:.294*sin(a)
      animateToy(toy,t+i,i?.496:.153)
    })
    for(const [i,obj] of objects){
      const s=i===hovered?1.042:1
      obj.scale.setScalar(obj.scale.x+(s-obj.scale.x)*.18)
    }
  }else{
    for(const u of b.units){
      const toy=objects.get(u.id)
      animateToy(toy,t+u.id,toy.userData.run,u.act)
    }
  }
  renderer.render(scene,camera)
  if(b){
    if(!b.defense&&b.pool.some(Boolean)){
      const [x,y]=screen(-9.5,0,-6.7),[u,v]=screen(9.5,0,6.7)
      const [l,top]=screen(-12,0,-9),[r,bot]=screen(12,0,9)
      ctx.beginPath()
      ctx.rect(l,top,r-l,bot-top)
      ctx.rect(x,y,u-x,v-y)
      ctx.fillStyle='#fffbd03d'
      ctx.fill('evenodd')
      ctx.lineWidth=3
      ctx.strokeStyle='#fff8ad'
      ctx.setLineDash([10,6])
      ctx.lineDashOffset=-t*16
      ctx.stroke()
      ctx.setLineDash([])
    }
    for(const a of b.bases.concat(b.units)){
      if(a.hp<=0)continue
      const unit=a.id>=20,ally=unit?a.kind<4:b.defense
      const [x,y]=screen(a.x,unit?(a.kind===5?2.61:1.87):[5.42,3.54,3.78,3.13,2.73,5.53][a.kind],a.z)
      const w=unit?Math.max(f*.746,17):Math.max(f*1.48,27),h=unit?4:6
      ctx.fillStyle='#331e28'
      ctx.fillRect(x-w*.5-1.5,y-1.5,w+3,h+3)
      ctx.fillStyle=ally?'#69fc50':'#ff544a'
      ctx.fillRect(x-w*.5,y,w*a.hp/a.max,h)
      if(ally&&unit&&b.rage>0)oval(x,y-h*1.42,h*.876,h,'#ff9e00')
    }
  }
  for(let i=trails.length-1;i>=0;i--){
    const a=trails[i],k=a.kind,q=Math.min(1,a.age/.186)
    const [x,y]=screen(a.x+(a.tx-a.x)*q,(k>=7?1.93:.96)+sin(q*PI)*1.14,a.z+(a.tz-a.z)*q)
    const c=k===3?'#8cf943':k===2?'#c458ff':'#ff7e12'
    const r=Math.max(3,f*(k===7?.198:.109))
    oval(x,y,r*1.55,r*1.55,c)
    oval(x,y,r,r,k===7?'#443961':'#fff7b5')
    a.age+=dt
    if(q===1)trails.splice(i,1)
  }
  for(let i=sparks.length-1;i>=0;i--){
    const a=sparks[i],q=a.age
    const [x,y]=screen(a.x+a.vx*q,a.y+q*(a.vy-9*q),a.z+a.vz*q)
    const r=f*.102*(1-q/.595)
    if(r>0)oval(x,y,r,r,a.color)
    a.age+=dt
    if(a.age>.595)sparks.splice(i,1)
  }
}
