function flightRenderer(canvas) {
  const T=THREE, m=createModels(T)
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'})
  renderer.autoClear=false
  const scene=new T.Scene()
  const skyLight=new T.HemisphereLight(0xfff8e8,0xd4e6ff,1.81)
  const sun=new T.DirectionalLight(0xffefd4,2.07)
  sun.position.set(6,8,-4)
  const fill=new T.DirectionalLight(0xfff1ec,.84)
  fill.position.set(-2,1,-4)
  const rim=new T.DirectionalLight(0xb5faff,1.04)
  rim.position.set(-5,3,4)
  const alarm=new T.PointLight(0xff3109,0,9)
  alarm.position.set(0,2.1,.5)
  scene.add(skyLight,sun,rim,alarm,fill)
  const sky=makeSky(m,scene), cockpit=makeCockpit(m,scene), cabin=makeCabin(m,scene)
  const cameras=Array.from({length:4},()=>new T.PerspectiveCamera(60,1,.035,490))
  const size=new T.Vector2()
  const crew=['pilot','cart','service','repair'].map((role,i)=>{
    const g=m.group(scene)
    const color=['#173660','#0b9987','#c9382a','#3164b4'][i]
    m.ball(g,color,0,-.453,0,.477,.611,.383)
    const head=m.group(g), hat=m.group(head), tie=m.group(g,0,-.272,-.177)
    m.ball(head,'#ffae70',0,0,0,.495,.503,.478)
    m.ball(head,'#50283d',0,.058,.086,.506,.45,.373)
    m.cyl(hat,color,0,.206,0,.273,.152,.221)
    m.box(hat,'#ffbd3a',0,.175,-.178,.389,.029,.177)
    m.cyl(tie,'#ff8831',0,-.121,0,.045,.235,.018,5)
    for(const s of [-1,1]){
      m.ball(head,'#fffce7',s*.097,.019,-.192,.208,.247,.159)
      m.ball(head,'#241934',s*.089,.024,-.269,.041,.047,.024)
      m.ball(g,color,s*.253,-.391,-.141,.157,.166,.446).rotation.x=.79
    }
    return {role,g,head,hat,tie}
  })
  const eye={
    pilot:[0,1.628,-.887,0,1.28,-2.45,63],
    cart:[0,1.651,0,0,1.118,-1.55,67],
    service:[.749,1.511,3.212,1.315,1.403,5.006,67],
    repair:[-1.416,1.479,1.537,-1.53,1.435,.281,61],
    menu:[-.091,1.433,2.689,1.321,1.32,5.035,49]
  }
  function draw(f,t,dt,panes,looks) {
    const menu=!panes
    const w=canvas.clientWidth,h=canvas.clientHeight
    const ratio=Math.min(1.65,devicePixelRatio,Math.sqrt(2180000/(w*h)))
    renderer.getSize(size)
    if(size.x!==w || size.y!==h || renderer.getPixelRatio()!==ratio) {
      renderer.setPixelRatio(ratio)
      renderer.setSize(w,h,false)
    }
    const shake=f.bump*Math.sin(24*t)
    skyLight.intensity=f.power?1.79:.65
    fill.intensity=f.power?.84:.28
    sun.intensity=f.power?2.04:.356
    rim.intensity=f.power?1.03:.464
    alarm.intensity=f.power?0:4+2*Math.sin(t*8)
    sky(f,t,menu)
    cabin.update(f,t,dt,menu)
    cockpit(f)
    renderer.setScissorTest(false)
    renderer.clear()
    renderer.setScissorTest(true)
    for(const {g,head,hat,tie,role} of crew){
      if(menu || !f.roles.includes(role)) continue
      const [x,y,z,ax,,az]=eye[role]
      const force=shake*.35+f.bank*.015
      g.position.set(x,y,z+(role==='cart'?cabin.trolley.position.z+1.255:0))
      g.rotation.y=Math.atan2(x-ax,z-az)
      g.rotation.z=T.MathUtils.damp(g.rotation.z,force,12,dt)
      head.rotation.z=T.MathUtils.damp(head.rotation.z,g.rotation.z*.73,9,dt)
      hat.rotation.z=T.MathUtils.damp(hat.rotation.z,head.rotation.z*1.33,6,dt)
      tie.rotation.z=T.MathUtils.damp(tie.rotation.z,force*1.59,5,dt)
      tie.rotation.x=.17+Math.abs(f.pitch)*.028
    }
    for(let i=0;i<(panes?.length??1);i++){
      const rect=panes?panes[i].getBoundingClientRect():{x:0,y:0,width:w,height:h}
      const {width:vw,height:vh}=rect
      const aspect=vw/vh, portrait=aspect<.93
      const role=menu?'menu':f.roles[i]
      const cam=cameras[i]
      const [x,y,z,tx,ty,tz,fov]=eye[role]
      const dz=role==='cart'?cabin.trolley.position.z+1.255:0
      cam.clearViewOffset()
      cam.aspect=aspect
      cam.fov=menu ? (portrait?61:49) : Math.min(93,fov+(aspect<1.25? (1.25-aspect)*42 : 0))
      if (menu) cam.setViewOffset(vw,vh,-vw*(portrait?.046:.205),vh*(portrait?-.046:0),vw,vh)
      cam.updateProjectionMatrix()
      cam.position.set(x+f.bank*.002,y+shake*.037,z+dz)
      cam.lookAt(tx,ty+shake*.054,tz+dz)
      const look=looks?.[i]
      cam.rotateY(look?.x??0)
      cam.rotateX(look?.y??0)
      cam.rotateZ((menu?-.053:0)+shake*.028+f.bank*.0014)
      for(const {role:job,g} of crew){
        g.visible=!menu && role!==job && f.roles.includes(job)
      }
      const bottom=h-rect.y-vh
      renderer.setViewport(rect.x,bottom,vw,vh)
      renderer.setScissor(rect.x,bottom,vw,vh)
      renderer.render(scene,cam)
    }
  }
  return draw
}
