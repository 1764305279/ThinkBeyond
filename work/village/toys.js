// Toy modelling primitives. Weld each rigid part into one indexed buffer so
// even a crowd with moving arms and feet only needs a few draws per unit.
const T = THREE, PI = Math.PI, TAU = PI*2, {sin,cos} = Math
const cream=0xfff3cf, white=0xfffdf1, ink=0x291d32, red=0xf23424, orange=0xff8d14
const wood=0x95401c, oak=0xe47c30, gold=0xffbd16, steel=0x526484, iron=0x293458
const parts = new Map()
const paint = new T.MeshLambertMaterial({vertexColors:true, side:T.DoubleSide})
function group(p,x=0,y=0,z=0,name='') {
  const obj=new T.Group()
  obj.position.set(x,y,z)
  obj.name=name
  if(p)p.add(obj)
  return obj
}
function part(p,geo,c,x,y,z,w=1,h=1,d=1) {
  const obj=new T.Mesh(geo,paint)
  obj.userData.tint=c
  obj.position.set(x,y,z)
  obj.scale.set(w,h,d)
  p.add(obj)
  return obj
}
function primitive(key,fn) {
  if(!parts.has(key))parts.set(key,fn())
  return parts.get(key)
}
function ball(p,c,x,y,z,w,h=w,d=w,n=12) {
  return part(p,primitive('o'+n,()=>new T.SphereGeometry(1,n,Math.max(6,n*0.67|0))),c,x,y,z,w,h,d)
}
function box(p,c,x,y,z,w,h,d,r=0) {
  const geo=primitive('b'+r,()=>{
    if(!r)return new T.BoxGeometry()
    const g=new T.BoxGeometry(1,1,1,4,4,4)
    const pos=g.attributes.position,norm=g.attributes.normal
    const v=new T.Vector3(),q=new T.Vector3()
    for(let i=0;i<pos.count;i++){
      v.fromBufferAttribute(pos,i)
      q.copy(v).clampScalar(-.5+r,.5-r)
      v.sub(q).normalize()
      norm.setXYZ(i,v.x,v.y,v.z)
      q.addScaledVector(v,r)
      pos.setXYZ(i,q.x,q.y,q.z)
    }
    return g
  })
  return part(p,geo,c,x,y,z,w,h,d)
}
function cyl(p,c,x,y,z,r,h,t=1,n=14) {
  return part(p,primitive('c'+t+','+n,()=>new T.CylinderGeometry(t,1,1,n)),c,x,y,z,r,h,r)
}
function rod(p,c,a,b,r,t=1,n=9) {
  const u=new T.Vector3(...a),v=new T.Vector3(...b)
  const mid=u.clone().lerp(v,.5)
  const obj=cyl(p,c,...mid.toArray(),r,u.distanceTo(v),t,n)
  obj.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),v.sub(u).normalize())
  return obj
}
function ring(p,c,x,y,z,r,s,n=18) {
  return part(p,primitive('r'+s/r+','+n,()=>new T.TorusGeometry(1,s/r,6,n)),c,x,y,z,r,r,r)
}
function merge(p) {
  p.updateWorldMatrix(true,true)
  const inv=p.matrixWorld.clone().invert(),m=new T.Matrix4(),nm=new T.Matrix3()
  const bits=[]
  let count=0,indices=0
  p.traverse(o=>{
    if(!o.isMesh)return
    bits.push(o)
    const n=o.geometry.attributes.position.count
    count+=n
    indices+=o.geometry.index?.count??n
  })
  const pos=new Float32Array(count*3),normal=new Float32Array(count*3)
  const tint=new Float32Array(count*3),idx=new (count>65535?Uint32Array:Uint16Array)(indices)
  const v=new T.Vector3(),color=new T.Color()
  let a=0,b=0
  for(const o of bits){
    const geo=o.geometry,attrs=geo.attributes,n=attrs.position.count
    m.multiplyMatrices(inv,o.matrixWorld)
    nm.getNormalMatrix(m)
    color.set(o.userData.tint)
    for(let j=0;j<n;j++){
      v.fromBufferAttribute(attrs.position,j).applyMatrix4(m).toArray(pos,(a+j)*3)
      v.fromBufferAttribute(attrs.normal,j).applyNormalMatrix(nm).toArray(normal,(a+j)*3)
      color.toArray(tint,(a+j)*3)
    }
    if(geo.index){for(const i of geo.index.array)idx[b++]=a+i}
    else for(let i=0;i<n;i++)idx[b++]=a+i
    a+=n
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.BufferAttribute(pos,3))
  g.setAttribute('normal',new T.BufferAttribute(normal,3))
  g.setAttribute('color',new T.BufferAttribute(tint,3))
  g.setIndex(new T.BufferAttribute(idx,1))
  const mesh=new T.Mesh(g,paint)
  mesh.castShadow=mesh.receiveShadow=true
  p.clear().add(mesh)
  return p
}
function lightScene(scene,shadows) {
  scene.add(new T.HemisphereLight(0xfffaff,0xffd8b0,1.86))
  const sun=new T.DirectionalLight(0xfff0d5,2.03)
  sun.position.set(-9,17,7)
  if(shadows){
    sun.castShadow=true
    Object.assign(sun.shadow.camera,{left:-17,right:17,top:17,bottom:-17,near:.1,far:55})
    sun.shadow.mapSize.set(2048,2048)
    sun.shadow.normalBias=.026
    sun.shadow.bias=-.00035
    sun.shadow.radius=2.2
  }
  const rim=new T.DirectionalLight(0xcbdfff,1.04)
  rim.position.set(4,5,-7)
  scene.add(sun,rim)
}
function eye(head,x,y,z,rx=.068,ry=.098) {
  ball(head,ink,x,y,z,rx,ry,.05)
  ball(head,white,x-.016,y+.032,z+.046,.021)
}
function pot(head) {
  const helmet=group(head,-.045,.38,-.05)
  helmet.rotation.z=.145
  cyl(helmet,steel,0,.13,0,.52,.35,.84,22)
  cyl(helmet,iron,0,-.021,0,.57,.075,1,22)
  cyl(helmet,0x9bb7da,0,.285,0,.46,.05,.97,22)
  box(helmet,ink,0,.381,0,.35,.15,.14,.18)
  for(const s of [-1,1]){
    box(helmet,ink,s*.585,.05,0,.25,.095,.21,.18)
    ball(helmet,0xd1e6ff,s*.31,.14,.39,.034)
  }
  ball(helmet,gold,0,.135,.493,.109,.109,.04)
  box(helmet,wood,0,.135,.53,.067,.066,.02).rotation.z=.7
}
function goose(head) {
  ball(head,white,0,0,0,.605,.55,.55,22)
  for(const s of [-1,1]){
    eye(head,s*.228,.03,.5,.059,.088)
    box(head,ink,s*.217,.147,.512,.306,.079,.066,.18).rotation.z=s*.43
    ball(head,0xff9783,s*.374,-.115,.414,.106,.056,.04)
  }
  ball(head,0xe26b0d,0,-.287,.632,.283,.089,.206).rotation.x=.32
  ball(head,0x71252a,0,-.209,.617,.264,.132,.169)
  ball(head,0xff6a62,0,-.27,.733,.164,.047,.11)
  ball(head,orange,0,-.11,.624,.326,.106,.239,20)
  for(const s of [-1,1])ball(head,0xad400b,s*.079,-.05,.78,.024,.022,.031)
  pot(head)
}
function shiba(head) {
  const fur=0xfc8a1c
  ball(head,fur,0,0,0,.685,.547,.55,20)
  for(const s of [-1,1]){
    const ear=group(head,s*.476,.38,-.01)
    ear.rotation.z=-s*.34
    cyl(ear,fur,0,.088,0,.23,.54,.09,7)
    cyl(ear,0xffb59e,0,.09,.078,.151,.35,.01,7)
    ball(head,cream,s*.255,-.182,.348,.355,.248,.221)
    ball(head,cream,s*.274,.179,.473,.09,.05,.047)
    box(head,ink,s*.269,.03,.518,.166,.048,.062,.19).rotation.z=s*.22
    ball(head,0xff9770,.44*s,-.101,.481,.076,.043,.042)
    ball(head,cream,.102*s,-.131,.556,.154,.113,.102)
  }
  ball(head,ink,0,-.098,.669,.09,.061,.045)
  rod(head,ink,[-.09,-.232,.595],[.185,-.173,.602],.022)
  ball(head,0xfe7377,.105,-.246,.604,.063,.088,.039)
  const hat=group(head,0,.38,0)
  ball(hat,gold,0,.016,0,.52,.316,.484,18)
  ball(hat,0xffb010,0,-.056,.138,.622,.065,.579,18)
  box(hat,0xffd635,0,.183,.036,.142,.302,.866,.25)
  box(hat,cream,0,.103,.484,.306,.215,.049,.16)
  for(const a of [0,1.57])box(hat,0x148665,0,.108,.523,.15,.056,.021).rotation.z=a
}
function panda(head) {
  for(const s of [-1,1])ball(head,ink,s*.49,.36,-.04,.237,.237,.146)
  ball(head,white,0,0,0,.664,.544,.551,20)
  for(const s of [-1,1]){
    ball(head,ink,.274*s,-.003,.453,.19,.225,.096).rotation.z=s*.58
    ball(head,white,s*.257,.004,.547,.102,.066,.022)
    ball(head,ink,s*.252,.024,.569,.052,.062,.022)
    box(head,ink,s*.258,.064,.573,.238,.056,.041,.15).rotation.z=-s*.15
    ball(head,0xfa897f,.409*s,-.179,.44,.084,.045,.028)
  }
  ball(head,ink,0,-.091,.548,.078,.055,.046)
  ball(head,ink,0,-.237,.488,.063,.084,.038)
  const band=group(head,0,.289,0)
  band.rotation.z=.11
  cyl(band,0x8034d6,0,0,0,.608,.167,.89,22).scale.z=.496
  ball(band,0xff65bc,0,0,.47,.093,.093,.048)
  for(const s of [-1,1])ball(band,0xa839de,-.64,s*.07,0,.264,.079,.087).rotation.z=s*.55
}
function frog(head) {
  ball(head,0x88d72b,0,0,0,.68,.47,.533,20)
  ball(head,0xf7ffae,0,-.215,.257,.58,.253,.289)
  for(const s of [-1,1]){
    ball(head,0x70ce25,s*.36,.32,.127,.29)
    ball(head,white,s*.36,.32,.24,.235)
    eye(head,s*.36-.04,.342,.447,.079,.113)
    ball(head,0xff9169,s*.447,-.046,.401,.108,.07,.056)
  }
  for(let i=0;i<8;i++){
    const pt=j=>[j*.069-.276,-.142+.004*(j-4)**2,.545-.005*(j-4)**2]
    rod(head,ink,pt(i),pt(i+1),.021)
  }
  const hat=group(head,0,.56,-.06)
  cyl(hat,0xff81aa,0,0,0,.256,.287,1.25,12)
  for(const a of [0,1.57])box(hat,white,0,0,.284,.18,.059,.039).rotation.z=a
}
function hog(head,k) {
  const pink=k===6?0xc283ef:0xff9094
  ball(head,pink,0,0,0,.655,.54,.556,16)
  for(const s of [-1,1]){
    cyl(head,pink,s*.478,.362,-.055,.193,.306,.12,6).rotation.z=-s*.56
    eye(head,s*.26,.067,.506)
    box(head,ink,s*.233,.193,.51,.283,.066,.048,.2).rotation.z=s*.37
    cyl(head,cream,s*.38,-.159,.43,.069,.25,.1,9).rotation.z=-s*.48
    if(k===5)rod(head,cream,[s*.464,.286,0],[s*.786,.693,0],.157,.05)
  }
  ball(head,0xf25b7e,0,-.108,.553,.282,.187,.16)
  for(const s of [-1,1])ball(head,0x7d243d,.107*s,-.098,.699,.053,.08,.035)
  cyl(head,k===5?gold:iron,0,.335,0,.556,.166,.79,14)
  if(k===5)for(let i=0;i<6;i++)cyl(head,gold,.38*sin(i*PI/3),.53,.38*cos(i*PI/3),.137,.312,.05,6)
}
function weapon(arm,k) {
  const tool=group(arm,.14,0,.226)
  tool.rotation.z=-.38
  if(k===0){
    rod(tool,wood,[0,-.27,0],[0,.56,0],.055,.07)
    ball(tool,0xf4ad52,0,.696,0,.22,.309,.082)
    ball(tool,0xc56c24,0,.74,.044,.166,.222,.047)
    for(let i=0;i<4;i++)ball(tool,white,.115*sin(i*2),.79+.094*cos(i*2),.088,.058)
  }else if(k===1){
    cyl(tool,wood,0,.212,0,.063,1.1)
    box(tool,oak,0,.691,0,.736,.432,.424,.117)
    for(const s of [-1,1]){
      box(tool,steel,s*.249,.691,0,.098,.451,.45,.087)
      ball(tool,gold,s*.249,.689,.231,.046)
    }
  }else if(k===2){
    cyl(tool,0xc987ef,0,.167,0,.214,.652,1.25)
    cyl(tool,0xfdf8e9,0,.484,0,.306,.10)
    for(let i=0;i<11;i++)ball(tool,ink,.206*sin(i*2.4),-.075+i%3*.077,.206*cos(i*2.4),.057)
    rod(tool,0xff4c8a,[0,.5,0],[.097,.863,.029],.058)
  }else if(k===3){
    cyl(tool,cream,0,.213,0,.069,1.02,1.24)
    for(const s of [-1,0,1])rod(tool,0x16ae46,[0,.454,0],[.153*s,1.06-.101*Math.abs(s),0],.083,.7)
  }else{
    cyl(tool,wood,0,.25,0,.079,1.05,1.7)
    ball(tool,k===6?0x833ec1:steel,0,.66,0,.21,.325,.217)
    cyl(tool,iron,0,.636,0,.219,.098)
  }
}
function fighter(k) {
  const root=group(null),body=group(root,0,0,0,'body')
  const face=group(body,0,1.226,.032,'head')
  face.rotation.x=-.24
  if(k<4)[goose,shiba,panda,frog][k](face)
  else hog(face,k)
  merge(face)
  const skin=[white,0xf98515,ink,0x7dda28,0xf07f8e,0xe87087,0xc283ef][k]
  const cloth=[red,0x1864ac,0xaa49ea,0xff5984,iron,red,iron][k]
  const chest=group(body)
  ball(chest,skin,0,.589,0,.406,.437,.36)
  ball(chest,k===2?white:cream,0,.53,.135,.319,.336,.269)
  cyl(chest,cloth,0,.825,0,.388,.17,.91)
  ball(chest,gold,0,.787,.382,.088,.089,.042)
  for(const s of [-1,1]){
    if(k===0)ball(chest,red,-.377,.832+.093*s,-.275,.43,.078,.085).rotation.z=.27*s
    const foot=group(root,s*.207,.233,0,s===1?'right':'left')
    ball(foot,k===0?orange:skin,0,-.119,.05,.17,.108,.227)
    merge(foot)
    const arm=group(body,s*.365,.678,.031,s===1?'hand':'wing')
    ball(arm,skin,s*.06,-.054,.128,.156,.146,.236)
    if(s===1)weapon(arm,k)
    merge(arm)
  }
  merge(chest)
  return root
}
const mascots=Array.from({length:7},(_,k)=>fighter(k))
function animateToy(obj,t,run,attack=0) {
  const pose=obj.userData.pose??=(['body','head','left','right','hand','wing'].map(n=>obj.getObjectByName(n)))
  const [body,head,left,right,hand,wing]=pose
  const stride=sin(t*13)*run,hit=sin(PI*attack/.32)
  body.position.y=.026*sin(t*3.6)+Math.abs(stride)*.116
  body.rotation.x=run*.085+hit*.23
  body.rotation.z=stride*.067
  head.rotation.z=sin(t*2.2)*.052
  head.rotation.x=-.24+.052*sin(t*3.6)
  left.rotation.x=stride*.83
  right.rotation.x=-stride*.83
  hand.rotation.x=.13*sin(t*4)+hit*1.8-attack*2
  wing.rotation.x=-stride*.8-.32
}
