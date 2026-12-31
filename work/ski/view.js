function createMountain(canvas,fx) {
  const renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'})
  renderer.autoClear=false
  const c=fx.getContext('2d'), scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(72,1,.05,230)
  const gear=skiGear(), skies=[],layers=new Map(), gates=[]
  let width=0,height=0,aspect=1,course,tilt=0,jolt=0,burst=-1,coins=0,density=1,frameCost=0,samples=0
  const flakes=[],random=skiRandom(879)
  for(let i=0;i<165;i++) flakes.push([random(),random(),random(),random()])
  function resize() {
    width=innerWidth;height=innerHeight;aspect=width/height
    const ratio=Math.min(devicePixelRatio,1.75,Math.sqrt(2050000/(width*height)))*density
    renderer.setPixelRatio(ratio)
    renderer.setSize(width,height,false)
    camera.aspect=aspect
    fx.width=Math.round(width*Math.min(devicePixelRatio,1.5))
    fx.height=Math.round(height*Math.min(devicePixelRatio,1.5))
    c.setTransform(fx.width/width,0,0,fx.height/height,0,0)
  }

  function dispose(obj) {
    scene.remove(obj)
    obj.geometry.dispose()
    obj.material.dispose()
  }
  function load(data) {
    course=data
    for(const obj of layers.values()) dispose(obj)
    layers.clear()
    for(const obj of gates) dispose(obj)
    gates.length=0
    const p=palettes[course.level-1]
    scene.fog=new THREE.Fog(p.fog,26,142)
    scene.background=skies[course.level] ||= skiSky(course.level)
    for (const f of course.features) {
      const obj=obstacle(f,p)
      gates.push(obj);scene.add(obj)
    }
    const arch=finishArch(course.length,p)
    gates.push(arch);scene.add(arch)
    tilt=0;jolt=0;burst=-1;coins=0
  }

  function landscape(d) {
    const first=Math.floor((d-10)/48)*48
    for(const [key,obj] of layers) {
      if(key<first || key>=first+240) {dispose(obj);layers.delete(key)}
    }
    for(let start=first;start<=first+192;start+=48) {
      if(!layers.has(start)) {
        const obj=section(start,course)
        layers.set(start,obj);scene.add(obj)
        if (start%192===0) {
          const lift=cableway(start+40,palettes[course.level-1])
          layers.set(start+.1,lift);scene.add(lift)
        }
      }
    }
    gates.forEach((obj,i)=>{
      const f=course.features[i]
      const gap=(f?.at??course.length)-d
      obj.visible=gap>-(f?.length||0)-3 && gap<144
    })
  }

  // Project the in-progress bridge ahead using the player's current carve.
  // Geometry is reused. Each strip resolves to snow as the charge runs out.
  const bridgeGeo=new THREE.BufferGeometry(),grid=[],indices=[],colors=[]
  const strips=[[-1.84,-1.72,0xffffff],[-1.72,-1.5,0x1cfbfa],[-1.5,1.5,0x79dafa],[1.5,1.72,0x1cfbfa],[1.72,1.84,0xffffff]]
  for(let i=0;i<34;i++) for(const [left,right,t] of strips) {
    const n=grid.length
    grid.push([i,left],[i,right],[i+1,right],[i+1,left])
    indices.push(n,n+1,n+2,n,n+2,n+3)
    for(let j=0;j<4;j++) colors.push(...paint(t===0x79dafa && i%4===0 ? 0xccffff:t))
  }
  const position=new THREE.BufferAttribute(new Float32Array(grid.length*3),3)
  bridgeGeo.setAttribute('position',position)
  bridgeGeo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
  bridgeGeo.setIndex(indices)
  const road=new THREE.Mesh(bridgeGeo,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,transparent:true,opacity:.84}))
  road.frustumCulled=false
  scene.add(road)
  function bridge(s) {
    road.visible=s.bridge>0
    if (!road.visible) return
    grid.forEach(([i,offset],n)=>{
      const ahead=i-2,d=s.distance+ahead
      const center=THREE.MathUtils.clamp(s.x+s.vx*(1-Math.exp(-ahead/20))*.7,-8.8,8.8)
      const y=Math.min(4.6,s.height+ahead*.33)
      position.setXYZ(n,ridge(d)+center+offset,grade(d)+y+.1,-d)
    })
    position.needsUpdate=true
    road.material.opacity=Math.min(.88,s.bridge*3)
  }

  function powder(s,time,menu,slow) {
    c.clearRect(0,0,width,height)
    c.lineCap='round'
    for(const [x,y,z,r] of flakes) {
      const n=(z+time*(menu?.049:.05+s.speed*.009))%1
      const a=menu?x*width+Math.cos(time+y*100)*10:width*(.5+(x-.5)*n*1.8)
      const b=menu?((y*height+time*(18+z*15))%height):height*(.47+(y-.47)*n*1.7)
      const tail=menu||slow?0.001:Math.max(0,s.speed-12)*.001*n*n
      c.strokeStyle='rgba(255,255,255,'+((.15+r*.67)*Math.min(1,n*5,(1-n)*8))+')'
      c.lineWidth=.7+r*(menu?3:1.9)
      c.beginPath();c.moveTo(a,b);c.lineTo(a+(a-width*.5)*tail,b+(b-height*.47)*tail);c.stroke()
    }
    if (!menu && !slow) {
      // The outside edge throws a wider plume as the ski bites into a turn.
      const carve=Math.min(1,Math.abs(s.vx)/10)
      if(s.height<.15 && carve>.04) {
        const side=-Math.sign(s.vx)
        for(const [x,y,z,r] of flakes) {
          const age=(z+time*1.9)%1
          const u=width*.5+side*height*(.14+age*(.07+.34*x))*Math.min(aspect,1)
          const v=height*(.96-age*(.23+r*.24)*carve+age*age*.26)
          c.fillStyle='rgba(255,255,255,'+((1-age)*carve)+')'
          c.beginPath();c.arc(u,v,(1+y*4)*age+.5,0,TAU);c.fill()
        }
      }
      if(s.rings+s.sky>coins) {burst=time; coins=s.rings+s.sky}
      const age=(time-burst)*1.8
      if(age<1) {
        c.strokeStyle='rgba(255,255,255,'+(1-age)+')'
        for (let i=0;i<36;i++) {
          const theta=i*TAU/36, r=(.09+.4*age)*height*(.7+flakes[i][0])
          const x=Math.cos(theta)*r,y=Math.sin(theta)*r
          c.lineWidth=1+flakes[i][1]*4
          c.beginPath();c.moveTo(width*.5+x,height*.44+y)
          c.lineTo(width*.5+x*1.09,height*.44+y*1.09);c.stroke()
        }
      }
    }
    if (jolt>0) {
      const g=c.createRadialGradient(width/2,height/2,height*.24,width/2,height/2,Math.max(width,height)*.61)
      g.addColorStop(0,'#ff4d2c00');g.addColorStop(1,'rgba(255,65,36,'+jolt+')')
      c.fillStyle=g;c.fillRect(0,0,width,height)
    }
  }

  function draw(s,time,dt,menu,slow) {
    if(width!==innerWidth||height!==innerHeight) resize()
    if(!menu && dt>0 && samples<36) {
      frameCost+=dt; samples++
      if(samples===36 && frameCost>1.18 && density===1) {density=.72;resize()}
    }
    const wide=aspect>1.1
    const d=menu?20:s.distance, x=menu?(wide?-2.2:0):s.x
    const turn=menu?0:s.vx/13
    tilt+=(turn-tilt)*Math.min(1,dt*9)
    jolt=menu?0:Math.max(0,s.stun-.22)
    landscape(d)
    bridge(s)
    const motion=slow?0:1
    const bob=motion*(menu?.024*Math.sin(time):Math.sin(d*1.3)*.012+Math.sin(time*59)*jolt*.085)
    const yaw=-Math.atan2(ridge(d+22)-ridge(d),22)-tilt*.123+(menu&&wide?.23:0)
    const roll=motion*(tilt*.09+jolt*.075*Math.cos(time*37))
    const pitch=-.245-(menu?-.042:Math.min(.16,s.height*.036))
    camera.position.set(ridge(d)+x,grade(d)+1.74+s.height+bob,-d)
    camera.rotation.set(pitch,yaw,roll,'YXZ')
    camera.fov=(wide?71:78)+(menu?0:motion*Math.max(0,s.speed-19)*.51)
    camera.updateProjectionMatrix()
    const sky=scene.background
    const u=Math.min(1,aspect*.383)
    sky.repeat.set(u,.87)
    sky.offset.set(THREE.MathUtils.clamp((1-u)/2-yaw*.21,0,1-u),.105+(pitch+.20)*.45)
    renderer.clear()
    renderer.render(scene,camera)
    gear(renderer,s,aspect,time*motion,tilt)
    powder(s,time,menu,slow)
  }
  return {load,draw,resize}
}
