function ease(t) {
  const x=clamp(t,0,1)
  return x*x*(3-2*x)
}

// The stride follows metres travelled. A short settling time at each joint
// keeps discrete commands from snapping the body between unrelated poses.
function runnerMotion() {
  let phase=0, slide=0, air=0, jet=0, lean=0, landing=1, follow=0
  return (state,prev,dt,menu)=>{
    const pace=menu ? 0 : clamp((state.speed-12)/10,0,1)
    const dist=prev && !menu ? max(0,state.distance-prev.distance) : 0
    if(!prev) {
      phase=slide=air=jet=lean=0
      landing=1
      follow=state.x
    }
    const smooth=(from,to,rate)=>from+(to-from)*(1-Math.exp(-rate*dt))
    const gliding=state.slide>0 && state.y<.15
    slide=smooth(slide,gliding?1:0,gliding?25:18)
    jet=smooth(jet,state.flight>0?1:0,18)
    air=smooth(air,ease(state.y/.76),32)
    lean=smooth(lean,menu?0:clamp(state.lane-state.x,-1,1),16)
    follow=smooth(follow,state.x,20)
    if(prev && prev.y>0 && state.y===0 && !gliding) landing=0
    landing=min(1,landing+dt/.19)
    const land=sin(PI*landing)*(1-slide)
    // Shorter ground contact and longer strides at speed, never a faster
    // collision clock. Preserve the leg phase across jumps and slides.
    const advance=menu ? dt*8.9 : dist*TAU/(5.05+1.68*pace)
    phase=(phase+advance*(1-.84*air)*(1-.93*slide))%TAU
    return {phase,slide,jet,air,lean,follow,land,pace,dt,menu}
  }
}

function createView(canvas) {
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'high-performance'})
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(52,1,.09,150)
  const hemi=new T.HemisphereLight(0xfffcf6,0xffd1e6,1.75)
  const sun=new T.DirectionalLight(0xfff1cd,2.03)
  sun.position.set(-5,9,6)
  const rim=new T.DirectionalLight(0xd8f6ff,1.64)
  rim.position.set(3,5,-6)
  scene.add(hemi,sun,rim)
  scene.fog=new T.Fog(0xfff8d6,13,77)
  const road=makeRoad(scene)
  const sea=box(scene,new T.MeshBasicMaterial({color:0x22c6e6}),0,-5.34,-44,220,.12,148)
  const blocks=[]
  for(let i=0;i<10;i++) {
    const pair=part(scene)
    pair.add(block(i,1),block((i+4)%10,-1))
    blocks.push(pair)
  }
  const clouds=[]
  for(let i=0;i<13;i++) {
    const cloud=part(scene)
    for(let j=-2;j<=2;j++) {
      bead(cloud,0xffffff,j*2.7,1.7-.65*abs(j),0,3,3.1-abs(j)*.84,1.93)
    }
    pack(cloud)
    clouds.push(cloud)
  }
  const shadowBody=shadow(scene,0,0,3.86,1.85)
  const cows=looks.map((_,id)=>makeCow(id))
  for (const cow of cows) scene.add(cow.root)
  const bubble=mesh(scene,eggGeo,new T.MeshPhongMaterial({color:0x27dfff,opacity:.23,
    transparent:true,depthWrite:false,shininess:40}),0,0,0)
  const ring=mesh(scene,new T.TorusGeometry(1.6,.045,6,32),
    new T.MeshBasicMaterial({color:0x7effff}),0,0,0)
  ring.rotation.x=1.25

  // Reuse meshes across frames. The runway only extends to the fog line.
  const stock={}, counts={}
  for (const name of ['coin','magnet','shield','fence','gate','van','gap']) {
    stock[name]=[(['coin','magnet','shield'].includes(name) ? token : obstacle)(name)]
    scene.add(stock[name][0])
  }
  function take(name) {
    const pool=stock[name], i=counts[name]++
    if (pool.length<=i) {
      const copy=pool[0].clone()
      scene.add(copy)
      pool.push(copy)
    }
    pool[i].visible=true
    return pool[i]
  }
  const flyers=[]
  for(let i=0;i<8;i++) {
    const page=part(scene)
    box(page,milk,0,0,0,.69,.87,.012)
    box(page,pop,-.089,.268,.013,.393,.084,.012)
    for(let k=-1;k<3;k++) box(page,0x6884b6,0,k*.098-.115,.013,.51,.036,.012)
    flyers.push(pack(page))
  }
  const flecks=[]
  for (let i=0;i<32;i++) {
    const dot=box(scene,new T.MeshBasicMaterial(),0,0,0,.1,.1,.1)
    dot.visible=false
    flecks.push({dot,t:0})
  }
  let nextFleck=0
  function burst(x,y,color,total) {
    for(let i=0;i<total;i++) {
      const f=flecks[nextFleck++%flecks.length]
      f.t=.22+Math.random()*.23
      f.vel=vec((Math.random()-.5)*7,Math.random()*6,Math.random()*5)
      f.dot.material.color.set(i%3===0 ? 0xfffcde : color)
      f.dot.position.set(x,y,0)
    }
  }

  const motionFor=runnerMotion()
  // Peripheral streaks move away from the vanishing point. Keep the centre
  // and the lower corners clear so inputs and the next obstacle stay visible.
  const wind=texture(256,8,ctx=>{
    const light=ctx.createLinearGradient(0,0,256,0)
    light.addColorStop(0,'rgba(255,255,255,0)')
    light.addColorStop(.82,'rgba(255,255,255,.9)')
    light.addColorStop(1,'rgba(255,255,255,0)')
    ctx.fillStyle=light
    ctx.fillRect(0,0,256,8)
  })
  const slipstream=part(camera)
  scene.add(camera)
  const streaks=Array.from({length:32},()=>sticker(slipstream,wind,0,0,-1,1,1,true))
  for(const o of streaks) {
    o.material.depthTest=false
    o.material.fog=false
    o.renderOrder=10
  }
  let width=0,height=0,last=0,seconds=0,lastMenu=true,lastState=null
  let roll=0, shake=0, zoom=0
  function draw(now,st,menu,style) {
    const dt=menu ? clamp((now-last)/1000,0,.1)
      : lastState && !lastMenu && st.ticks>lastState.ticks
        ? min(.1,(st.ticks-lastState.ticks)/120) : 1/120
    last=now
    seconds+=dt
    const portrait=innerHeight>innerWidth*1.12
    const aspect=innerWidth/innerHeight
    if(width!==innerWidth || height!==innerHeight) {
      width=innerWidth
      height=innerHeight
      renderer.setPixelRatio(min(devicePixelRatio,2,Math.sqrt(2050000/(width*height))))
      renderer.setSize(width,height,false)
    }
    const state=menu ? {x:0,y:0,jumps:0,slide:0,flight:0,rows:[],items:[],speed:10} : st
    const s=menu ? 225+seconds*4.33 : st.distance
    const flying=state.flight>0, x=state.x*laneWidth
    const zone=menu ? 0 : Math.floor(s/400)%3
    document.body.dataset.zone=zone
    scene.fog.color.set([0xb9f6ff,0xffddb2,0x8e85cb][zone])
    scene.fog.near=menu ? 6 : 16
    scene.fog.far=menu ? 49 : 78
    hemi.color.set([0xfffcf6,0xffdabd,0xcac9ff][zone])
    sea.material.color.set([0x14c5eb,0xf48265,0x4b47a0][zone])
    for(let i=0;i<blocks.length;i++) {
      const d=((i*12-s+13)%120+120)%120-13
      along(blocks[i],s,d,0)
      blocks[i].visible=d<78 && d> -4
    }
    for(let i=0;i<clouds.length;i++) {
      const d=34+i%4*7
      clouds[i].position.set((i*31+seconds*.65)%110-55,6+i*7%17,-d)
      clouds[i].visible=zone!==2
    }
    road(s,state.rows,zone)
    for(const name in stock) counts[name]=0
    for(const row of state.rows) {
      const d=row.s-s
      if(row.broken || d>71 || d< -6) continue
      row.lanes.forEach((name,i)=>{
        if(name==='clear' || (name==='gap' && i!==1)) return
        const o=take(name)
        along(o,s,d,(i-1)*laneWidth)
      })
    }
    for(const p of state.items) {
      const d=p.s-s
      if(d>62) continue
      const coin=take(p.kind)
      along(coin,s,d,p.lane*laneWidth,p.height+.075*sin(seconds*6+p.s*.35))
      coin.rotation.y=.67*sin(seconds*3+p.s*.21)
      coin.rotation.z=.19*sin(seconds*5+p.s)
      coin.scale.setScalar(1)
    }
    // Larger coins and flying paperwork frame the title character.
    flyers.forEach((p,i)=>{
      p.visible=menu
      if(!menu) return
      const t=(i/8+seconds*.135)%1
      p.position.set((i%2 ? 1 : -1)*(2.1+t*3.7),.65+((i*23)%7)*.68+t*1.2,-4.1+t*5.9)
      p.rotation.set(.52*sin(t*8),.64*sin(t*11),t*3+i)
      p.scale.setScalar(.43+t*.76)
    })
    if(menu) {
      const poses=[[-2,3.45,-.8,.79],[2.19,2.86,-.18,.99],[-2.05,.65,.91,.82],[1.79,.54,.7,.59]]
      poses.forEach(([x,y,z,scale],i)=>{
        const o=take('coin')
        o.position.set(x,y+.15*sin(seconds*3+i),z)
        o.scale.setScalar(scale)
        o.rotation.set(.16,.55*sin(seconds*2+i)+.34,i*.56+seconds*.35)
      })
    }
    for(const k in stock) for(let i=counts[k];i<stock[k].length;i++) stock[k][i].visible=false

    if(lastMenu!==menu || lastState && state.ticks<lastState.ticks) {
      lastState=null
      shake=roll=zoom=0
      for (const f of flecks) f.t=0
    }
    const motion=motionFor(state,lastState,dt,menu)
    const {phase,pace,jet,slide,land,lean,follow}=motion
    lastMenu=menu
    if(lastState && !menu) {
      if(state.coins>lastState.coins) burst(x,state.y+1,gold,6)
      if(state.hearts<lastState.hearts) {
        burst(x,state.y+1.5,pop,24)
        shake=.34
      }
      if(state.passed>lastState.passed && flying) burst(x,state.y,gold,16)
      if(lastState.y && !state.y) burst(x,.03,0xc3d2ff,7)
      if(flying) burst(x,state.y+.5,0xff8c19,2)
    }
    lastState=state
    for(const f of flecks) {
      f.t-=dt
      f.dot.visible=f.t>0
      if(f.t<=0) continue
      f.dot.position.addScaledVector(f.vel,dt)
      f.vel.y-=dt*18
      f.dot.rotation.set(f.t*11,f.t*22,f.t*8)
      f.dot.scale.set(.4*f.t,.69*f.t,.32*f.t)
    }
    shake=max(0,shake-dt)
    const cow=cows[style]
    for(const item of cows) item.root.visible=item===cow
    cow.pose(phase,state,motion)
    cow.root.position.set(x,state.y+(menu ? .092 : 0),0)
    cow.root.rotation.set(0,menu ? -.255+.12*sin(seconds*1.3) : PI-lean*.39,menu ? -.085 : lean*.32)
    cow.root.scale.setScalar(menu ? 1 : .586)
    if(!menu && !flying && state.safe>0 && state.safe%20<6) cow.root.visible=false
    shadowBody.position.x=x
    shadowBody.scale.set(menu ? 4.33 : 2.32,menu ? 1.87 : 1.35,1)
    shadowBody.material.opacity=1-state.y*.14
    shadowBody.visible=!state.rows.some(r=>r.lanes[0]==='gap' && !r.broken && abs(r.s-s)<2.6)
    bubble.visible=ring.visible=!!state.shield
    bubble.position.set(x,state.y+1.25,0)
    ring.position.copy(bubble.position)
    ring.rotation.y=seconds*2
    bubble.scale.setScalar(1.59)
    camera.clearViewOffset()
    camera.aspect=aspect
    if (menu) {
      const vh=portrait ? max(10.55,4.3/aspect) : max(6.09,8.15/aspect)
      camera.fov=2*Math.atan(vh/14)*180/PI
      camera.position.set(0,2.05,7)
      camera.rotation.set(portrait ? 0 : -.01,0,-.036)
      camera.setViewOffset(width,height,portrait ? 0 : -width*.193,portrait ? -height*.063 : 0,width,height)
    } else {
      zoom+=(pace*4.2+jet*6+slide*2.1-zoom)*(1-Math.exp(-6*dt))
      const h=(portrait ? 5.98 : 4.61)-.38*slide-.079*land+state.y*.44
      const back=(portrait ? max(9.8,5.5/aspect) : 7.27)-.24*pace
      const amp=shake*.36
      camera.fov=(portrait ? 67 : 62)+zoom
      camera.position.set(follow*laneWidth*(portrait ? .69 : .46)+sin(seconds*72)*amp,
        h+cos(seconds*53)*amp+.026*sin(phase*2-.72)*(1-motion.air)*(1-slide),back)
      const target=-.036*cos(s/47)-.023*sin(s/34)-lean*.089
      roll+=(target-roll)*(1-Math.exp(-7*dt))
      const pitch=Math.atan((portrait ? .54 : .56)*Math.tan(camera.fov*PI/360))
      camera.rotation.set(-Math.atan(h/back)+pitch,0,roll)
      const sy=Math.tan(camera.fov*PI/360), sx=sy*aspect
      const intensity=.15+.16*pace+.23*jet+.13*slide
      streaks.forEach((o,i)=>{
        const t=(s*.066+i*.618034)%1
        const nx=(i%2 ? 1 : -1)*(.605+.61*t)
        const ny=.36+(((i*17)%31)/31-.57)*1.43*(.58+t)
        o.position.set(nx*sx,ny*sy,-1)
        o.rotation.z=Math.atan2((ny-.36)*sy,nx*sx)
        o.scale.set((.12+t*.33+.22*jet)*sx,(.003+.005*t)*sy,1)
        o.material.opacity=intensity*sin(PI*t)
      })
    }
    slipstream.visible=!menu
    camera.updateProjectionMatrix()
    renderer.render(scene,camera)
  }
  return draw
}
