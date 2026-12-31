// The centre line is expressed relative to the runner's instantaneous tangent.
// Road, pickups, gaps and buildings all sample this one curve.
const laneWidth=3.25
function bend(s,d) {
  return 18*(sin((s+d)/47)-sin(s/47)-cos(s/47)*d/47) +
    6*(cos((s+d)/34)-cos(s/34)+sin(s/34)*d/34)
}
function rise(s,d) {
  return 1.65*(sin((s+d)/31)-sin(s/31)-cos(s/31)*d/31)
}
function along(o,s,d,x,y=0) {
  o.position.set(bend(s,d)+x,rise(s,d)+y,-d)
  o.rotation.y=Math.atan(bend(s,d)-bend(s,d+1))
}

function makeRoad(scene) {
  const geo=new T.BufferGeometry()
  const coords=new T.BufferAttribute(new Float32Array(9*5000),3).setUsage(T.DynamicDrawUsage)
  const colors=new T.BufferAttribute(new Float32Array(9*5000),3).setUsage(T.DynamicDrawUsage)
  geo.setAttribute('position',coords)
  geo.setAttribute('color',colors)
  const road=new T.Mesh(geo,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}))
  road.frustumCulled=false
  scene.add(road)
  let count=0
  const color=new T.Color()
  function strip(c,x1,x2,y1,y2,dx,dy,z,ex,ey,q) {
    color.setHex(c)
    coords.setXYZ(count++,dx+x1,dy+y1,-z)
    coords.setXYZ(count++,dx+x2,dy+y2,-z)
    coords.setXYZ(count++,ex+x2,ey+y2,-q)
    coords.setXYZ(count++,dx+x1,dy+y1,-z)
    coords.setXYZ(count++,ex+x2,ey+y2,-q)
    coords.setXYZ(count++,ex+x1,ey+y1,-q)
    for(let j=count-6;j<count;j++) colors.setXYZ(j,color.r,color.g,color.b)
  }
  return (s,rows,zone)=>{
    count=0
    const gaps=rows.filter(r=>r.lanes[0]==='gap' && !r.broken)
    const sections=[]
    for(let k=Math.floor(s/2)-7;k<Math.floor(s/2)+60;k++) sections.push(k*2)
    for(const gap of gaps) sections.push(gap.s-2.6,gap.s+2.6)
    sections.sort((a,b)=>a-b)
    for(let i=1;i<sections.length;i++) {
      const a=sections[i-1], b=sections[i], z=a-s, q=b-s
      const dx=bend(s,z), ex=bend(s,q), dy=rise(s,z), ey=rise(s,q)
      const k=Math.floor(a/2), alt=!!(k&1)
      const band=(c,x1,x2,y1=0,y2=y1)=>strip(c,x1,x2,y1,y2,dx,dy,z,ex,ey,q)
      if (!gaps.some(g=>abs((a+b)*.5-g.s)<2.6)) {
        band([0x687bab,0x816589,0x434372][zone],-5.05,5.05)
        for (const side of [-1,1]) {
          if(alt) band(0xfff4cc,side*1.56,side*1.69,.008)
          band(0x506199,side*4.56,side*5.05,.009)
          // Near-field pavement seams and edge marks make passing speed readable.
          if(alt) band(0xb1c6e0,side*4.29,side*4.42,.011)
          if(k%3===0) band(0xf6ba92,side*5.35,side*7.24,.184)
          band(0xffdb69,side*4.69,side*4.81,.015)
          band(alt ? 0xff5f53 : 0xfff6d6,side*5,side*5,0,.19)
          band(alt ? 0xff6c55 : 0xffffed,side*5,side*5.35,.19)
          band(0xffdbb2,side*5.35,side*7.55,.18)
          band(0x51c4cb,side*7.24,side*7.48,.2)
          band(0x2f5577,side*7.5,side*7.5,-2,.24)
          band(0x257c9a,side*7.28,side*7.28,.22,.59)
          band(0xade8e6,side*7.28,side*7.51,.59)
        }
      }
    }
    geo.setDrawRange(0,count)
    coords.needsUpdate=true
    colors.needsUpdate=true
  }
}

function palm(g,x,z,h) {
  const tree=part(g,x,.18,z)
  tree.rotation.z=-Math.sign(x)*.083
  rod(tree,0xb96941,0,h/2,0,.119,.215,h,8)
  for(let i=0;i<5;i++) rod(tree,0xffad61,0,.64+i*.57,0,.21-i*.011,.23-i*.013,.128,8)
  for(let i=0;i<8;i++) {
    const leaf=part(tree,0,h,0)
    leaf.rotation.y=i*TAU/8
    const a=i%2===0 ? .45 : .87
    const c=[0x00bd89,0x32d461,0x7ad823,0x00c586][i%4]
    span(leaf,c,[0,0,0],[1.31,a,0],.09,.361).scale.z=1.48
    span(leaf,c,[1.28,a,0],[2.25,-.75+a,0],.354,.01).scale.z=1.47
  }
  for(const s of [-1,1]) bead(tree,0xf58b18,s*.17,h-.06,.16,.202,.238,.21)
}
function shopMap(text,bg,fg) {
  return texture(512,128,(ctx,w,h)=>{
    ctx.fillStyle=bg
    ctx.fillRect(0,0,w,h)
    ctx.fillStyle=fg
    ctx.font='1000 76px "Microsoft YaHei",sans-serif'
    ctx.textAlign='center'
    ctx.textBaseline='middle'
    ctx.fillText(text,w/2,h*.525,w-28)
  })
}
function block(i,side) {
  const base=new T.Group(), g=part(base)
  const light=[0xffcc75,0xff9884,0x79d9ff,0xb1a5ff,0x70e8cb,0xffbdcd][i%6]
  const accent=[0xff6846,0xff535a,0x009dbc,0x7464d8,0x07bc98,0xff5578][i%6]
  const height=7+((i*11+side*7+91)%5)*2.25
  const x=side*(12.1+1.85*(i%3))
  const backX=x*1.82
  box(g,0x79b8ed,backX,6,0,10,20+(i%4)*4,14)
  box(g,0xb8dafa,backX+side*3,12,3,7,19+(i%3)*7,8)
  for(let n=0;n<7;n++) box(g,0x91c7ff,backX-side*5.08,7+n*2,0,.29,.88,12)
  if(i%5!==3) {
    const b=part(g,x,-1,-1)
    box(b,light,0,height*.5,0,8,height,10)
    box(b,milk,0,height+.08,0,8.3,.46,10.31)
    box(b,accent,0,height+.62,0,5.6,.64,6)
    if(i%2===0) {
      rod(b,0xfff1db,0,height+1.8,0,1.26,1.26,1.88)
      rod(b,accent,0,height+2.82,0,1.36,1.36,.29)
    }
    for(let y=5.4;y<height-.61;y+=2.22) {
      for(let k=-1;k<=1;k++) {
        box(b,0x357ab6,-4.01*side,y,k*3,.16,1.46,2.13)
        box(b,0x87def3,-4.12*side,y-.19,k*3,.11,.95,2.13)
        box(b,0x4297c6,k*2.36,y,5.01,1.85,1.29,.17)
      }
      box(b,milk,-4.11*side,y-.79,0,.45,.134,9.61)
    }
    box(b,0x175881,-4*side,2.31,0,.34,2.67,9.34)
    for(let k=-4;k<=4;k++) {
      box(b,k%2===0 ? milk : accent,-4.35*side,3.997,k,1.49,.27,1).rotation.z=side*.32
      box(b,k%2===0 ? milk : accent,-4.99*side,3.55,k,.29,.62,1)
    }
    const labels=['下班万岁','牛气汽水','准点银行','薪水便利','摸鱼百货','加薪大厦']
    const plate=sticker(base,shopMap(labels[i%6],['#fc5632','#ff3462','#197ed4','#7a4bd6','#0ca883','#ff4485'][i%6],'#fff8bc'),x,3.72,4.14,7.21,1.71)
    plate.rotation.y=-side*.025
  } else {
    box(g,0xffd991,x,-.7,-1,8,1.4,10)
    rod(g,milk,x,1.45,1,.093,.093,3)
    rod(g,0xff6953,x,3.15,1,.15,2.1,.88,10)
  }
  if(i%3!==2) palm(g,side*6.58,-3.9,3.65+(i%4)*.412)
  else {
    const lamp=part(g,side*6.71,.15,-3)
    rod(lamp,0x24568b,0,2.42,0,.094,.13,4.84,8)
    box(lamp,0x33609b,-side*.64,4.8,0,1.55,.21,.21)
    box(lamp,0xffed93,-side*1.49,4.7,0,1.03,.23,.53)
    box(lamp,0xff6b48,0,3,0,1.21,1.81,.14)
    box(lamp,0xffe349,0,3,.08,.62,.62,.04).rotation.z=PI/4
  }
  const garden=part(g,6.38*side,.19,2.3)
  box(garden,0xfffbdd,0,.295,0,1.4,.59,3.74)
  for(let k=-1;k<=1;k++) {
    bead(garden,k ? 0x00bd7d : 0x87d937,0,.72,k*1.17,.771,.69,.921)
    bead(garden,k ? 0xff6681 : gold,-side*.58,1.04,k*1.17,.176,.172,.182)
  }
  pack(g)
  return base
}

function arrow(g,x,y,z,dir,c=milk) {
  for(const side of [-1,1]) {
    box(g,c,x+side*.237,y,z,.72,.21,.043).rotation.z=-side*dir*.622
  }
}
function obstacle(kind) {
  const wrap=new T.Group(), g=part(wrap)
  if(kind==='fence') {
    for(const side of [-1,1]) {
      box(g,ink,side*1.11,.394,0,.179,.78,.28)
      box(g,0xff9714,side*1.11,.112,0,.53,.22,.71)
      rod(g,0xff3536,side*1.11,1.19,0,.083,.136,.227,8)
    }
    box(g,0xba2538,0,.792,0,2.95,.766,.31)
    box(g,0xff5c32,0,.796,.107,2.91,.664,.141)
    for(let k=-2;k<=2;k++) box(g,milk,k*.555,.792,.189,.264,.681,.04).rotation.z=-.41
    box(g,ink,0,.835,.234,1.42,.988,.15)
    arrow(g,0,.85,.33,1,0xffeb36)
  } else if(kind==='gate') {
    for(const side of [-1,1]) {
      box(g,0x1163a2,side*1.533,1.95,0,.148,3.9,.33)
      for(let k=0;k<4;k++) box(g,0x81f9ff,side*1.534,.26+k*.535,0,.15,.241,.34)
    }
    box(g,0x203479,0,2.763,0,3.185,2.46,.557)
    box(g,0x1689f7,0,2.79,.17,3.02,2.23,.32)
    for(const y of [2.45,3.07]) arrow(g,0,y,.345,-1)
    for(let k=-2;k<=2;k++) box(g,0xffd832,k*.607,1.66,.339,.319,.193,.051)
  } else if(kind==='van') {
    soft(g,0xf33845,0,1.644,0,2.98,2.586,3.21,.22)
    soft(g,0xff8851,0,2.881,0,2.67,.22,2.92,.095)
    soft(g,ink,0,1.952,1.591,2.603,1.274,.15,.07)
    box(g,0x3c5883,0,1.931,1.684,2.42,1.075,.069)
    box(g,ink,0,.449,1.565,2.89,.28,.312)
    box(g,gold,0,.847,1.61,.92,.309,.148)
    for(const side of [-1,1]) {
      box(g,ink,side*1.113,.355,0,.375,.685,2.864)
      box(g,milk,side*1.145,.875,1.59,.326,.539,.199)
      box(g,0xffcc44,side*1.145,.969,1.699,.298,.238,.063)
      rod(g,0xffca15,side*.992,3.081,0,.149,.232,.294)
    }
    sticker(wrap,shopMap('加班专车','#253255','#fff096'),0,1.936,1.727,2.33,.64)
  } else if(kind==='gap') {
    for(const side of [-1,1]) {
      box(g,0x302555,0,-1.56,side*2.65,15,3.11,.129)
      for(let k=-10;k<=10;k++) {
        box(g,k%2===0 ? gold : ink,k*.697,.042,side*2.79,.698,.084,.422)
      }
    }
    for(let i=-1;i<=1;i++) {
      const a=part(g,i*laneWidth,.036,3.68)
      a.rotation.x=-PI/2
      arrow(a,0,0,0,1,0xffed54)
    }
  }
  pack(g)
  if(kind!=='gap') shadow(wrap,0,0,4,kind==='van' ? 4.73 : 1.77)
  return wrap
}
function token(kind) {
  const g=new T.Group()
  if(kind==='coin') {
    rod(g,0xff9410,0,0,0,.438,.438,.145,24).rotation.x=PI/2
    rod(g,0xffe52d,0,0,0,.399,.399,.172,24).rotation.x=PI/2
    rod(g,0xffb516,0,0,0,.309,.309,.187,24).rotation.x=PI/2
    const star=new T.Shape()
    for(let i=0;i<10;i++) {
      const r=i%2===0 ? .272 : .146
      star[i ? 'lineTo' : 'moveTo'](sin(i*PI/5)*r,cos(i*PI/5)*r)
    }
    star.closePath()
    mesh(g,new T.ExtrudeGeometry(star,{depth:.213,bevelEnabled:false}),0xfff991,0,0,-.106)
  } else if(kind==='magnet') {
    const ring=new T.TorusGeometry(.365,.168,8,19,PI)
    mesh(g,ring,pop,0,0,0).rotation.z=PI
    for(const s of [-1,1]) {
      rod(g,pop,s*.365,.13,0,.168,.168,.29)
      rod(g,milk,s*.365,.4,0,.168,.168,.263)
    }
  } else {
    const diamond=new T.OctahedronGeometry(.772)
    mesh(g,diamond,0x03e1ff,0,0,0,1,1.13,.8)
    for(const s of [-1,1]) box(g,milk,0,0,.58,s===1 ? .54 : .16,s===1 ? .16 : .54,.06)
  }
  return pack(g)
}
