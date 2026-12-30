// Each structure is built on the same ground anchor. Visual details such as
// roof ridges, hanging lanterns and steps turn with the whole building.
const teal=0x08758c, blue=0x169ecc, ruby=0xb72816, apricot=0xffcd6e
function roof(p,x,y,z,w,d,h,c,edge) {
  // Segmented ceramic tiles following the gently upswept eaves.
  const g=group(p,x,y,z)
  for(const s of [-1,1]){
    const f=(i,t)=>[i*(w-.32*t),h*t+.22*Math.pow(i,4)*(1-.64*t),s*d*(1-t)]
    const count=Math.round(w*6)
    for(let j=0;j<count;j++){
      const u=-1+(2*j+1)/count
      const a=f(u,0),b=f(u,1),len=Math.hypot(d,b[1]-a[1])
      const tile=box(g,j%3===1?edge:c,a[0],(a[1]+b[1])*.5,s*d*.5,w*2/count+.015,.125,len+.119)
      tile.rotation.x=s*Math.atan2(b[1]-a[1],d)
      rod(g,c,[a[0],a[1]+.09,a[2]],[a[0],b[1]+.09,b[2]],.078,1,7)
      ball(g,edge,a[0],a[1]+.05,a[2],.089,.083,.085,7)
      box(g,wood,a[0],a[1]-.11,a[2]*.971,w*2/count+.02,.185,.15)
    }
    for(const side of [-1,1]){
      const a=f(side,0)
      rod(g,edge,a,[a[0],h+.1,0],.12)
      rod(g,gold,a,[a[0]*1.05,a[1]+.25,a[2]*1.06],.084,.72)
    }
  }
  rod(g,edge,[-w-.06,h+.09,0],[w+.06,h+.09,0],.155)
  for(const s of [-1,1])ball(g,gold,s*(w+.087),h+.15,0,.141)
}
function lantern(p,x,y,z) {
  cyl(p,wood,x,y+.14,z,.034,.58)
  ball(p,red,x,y,z,.19,.245,.19)
  for(const s of [-1,1])cyl(p,gold,x,y+.207*s,z,.125,.066)
  cyl(p,red,x,y-.358,z,.031,.237,1.62)
}
function flag(p,x,y,z,c=red,size=1){
  const g=group(p,x,y,z)
  g.scale.setScalar(size)
  cyl(g,wood,0,1.36,0,.056,2.83)
  ball(g,gold,0,2.83,0,.103)
  box(g,c,.366,2.355,0,.74,.656,.082)
  box(g,c,.76,2.276,0,.273,.649,.077).rotation.z=-.19
  box(g,gold,.416,2.356,.048,.27,.27,.032).rotation.z=.785
  box(g,c,.416,2.356,.082,.108,.108,.027)
}
function pad(p,w,d){
  box(p,0x956443,0,.117,0,w,.245,d,.13)
  box(p,0xfac480,0,.273,0,w+.019,.147,d,.1)
  for(const s of [-1,1]){
    box(p,0xab754e,s*(w/2-.15),.25,d/2-.109,.335,.35,.33,.17)
    box(p,cream,s*(w/2-.15),.434,d/2-.109,.343,.113,.34,.12)
  }
}
function hut(p,w,d,h,c,edge) {
  pad(p,w+.38,d+.38)
  box(p,apricot,0,h/2+.27,0,w,h,d)
  for(const s of [-1,1])for(const v of [-1,1]){
    cyl(p,wood,s*w*.49,h/2+.3,v*d/2,.116,h+.1)
    cyl(p,oak,s*w*.49,.46,v*d/2,.138,.217)
  }
  box(p,wood,0,.525,d/2,w,.131,.12)
  box(p,wood,0,h+.2,0,w+.33,.218,d+.25)
  box(p,0x4a201c,0,h*.42+.31,d/2,.782,h*.84,.14)
  for(const s of [-1,1]){
    box(p,wood,s*.17,h*.38+.31,d/2+.076,.305,h*.76,.086)
    ball(p,gold,s*.091,.76,d/2+.135,.039)
    const x=s*w*.34
    if(w>2){
      box(p,wood,x,h*.57+.28,d/2+.03,.55,.625,.142)
      for(const side of [-1,1])box(p,0xffef8e,x+side*.117,h*.57+.28,d/2+.12,.155,.442,.027)
    }
    lantern(p,s*(w*.5-.071),h-.063,d/2+.265)
  }
  for(let i=0;i<2;i++)box(p,0xffdda0,0,.119+i*.115,d/2+.47-i*.188,1.39-i*.112,.17,.412,.08)
  roof(p,0,h+.32,0,w/2+.39,d/2+.372,.76,c,edge)
}
function bowl(p,x,y,z,r) {
  const g=group(p,x,y,z)
  g.scale.setScalar(r)
  cyl(g,teal,0,.192,0,.479,.328,1.38,20)
  cyl(g,blue,0,.497,0,.652,.375,1.53,20)
  cyl(g,white,0,.679,0,1.028,.136,1,20)
  ball(g,white,0,.745,0,.924,.435,.916,18)
  for(let i=0;i<12;i++)ball(g,cream,.565*cos(i),1.014,.529*sin(i),.154,.109,.146,7)
  for(const s of [0,1])rod(g,wood,[.13,.93,-.19],[.568+s*.426,2.07-s*.1,-.39],.047,1.39)
}
function building(k,level) {
  const p=group(null)
  const main=group(p)
  main.rotation.y=[-.13,.32,-.34,.36,-.36,-.23][k]
  if(k===0){
    hut(main,3.32,2.6,1.61,red,ruby)
    box(main,0x852315,0,1.682,1.574,1.49,.49,.126,.09)
    box(main,gold,0,1.665,1.647,1.263,.074,.046)
    box(main,gold,0,1.678,1.691,.357,.357,.051).rotation.z=.78
    box(main,red,0,1.678,1.735,.145,.145,.031)
    box(main,apricot,0,2.907,0,2.02,.951,1.466)
    for(const s of [-1,1]){
      box(main,wood,s*.853,2.973,.747,.145,.711,.117)
      box(main,ruby,s*.423,3.015,.745,.517,.44,.125)
      for(let i=-1;i<2;i++)box(main,gold,s*.423+i*.134,3.017,.831,.057,.374,.076)
    }
    roof(main,0,3.25,0,1.527,1.179,.68,red,ruby)
    const head=group(main,0,4.376,.113)
    head.scale.setScalar(1.11)
    head.rotation.x=-.33
    goose(head)
    for(const s of [-1,1])flag(main,s*1.713,.16,-.95,red,1.29)
  }
  if(k===1){
    hut(main,2.41,1.831,1.225,0x259fc9,0x185597)
    const coin=group(main,0,2.619,.174)
    coin.rotation.x=-.33
    cyl(coin,orange,0,0,0,.631,.248,1,16).rotation.x=PI/2
    cyl(coin,gold,0,0,.128,.577,.059,1,16).rotation.x=PI/2
    ring(coin,0xffeb66,0,0,.161,.505,.041)
    box(coin,wood,0,0,.165,.309,.309,.041).rotation.z=.785
    for(let i=0;i<5;i++){
      const x=-1.184+.297*(i%2),z=1.076+(i>>1)*.201
      for(let j=0;j<5-i;j++)cyl(main,j%2?orange:gold,x,.182+j*.129,z,.227,.126)
    }
  }
  if(k===2){
    hut(main,2.41,1.931,1.19,0xffb316,0xe16a0e)
    bowl(main,0,2.137,0,.791)
    for(const s of [-1,1]){
      box(main,wood,s*1.325,.275,1.018,.664,.439,.821,.086)
      for(let i=0;i<9;i++){
        const x=s*1.325+(i%3-1)*.165,z=1.018+((i/3|0)-1)*.186
        rod(main,0x68ac22,[x,.428,z],[x-.087,.957,z],.037)
        ball(main,0xffdf35,x-.089,.958,z,.078,.207,.074,7).rotation.z=.32
      }
    }
  }
  if(k===3){
    pad(main,2.794,2.389)
    box(main,0x365787,0,.676,0,2.529,.787,1.972)
    roof(main,0,1.027,0,1.504,1.218,1.14,0x0da887,0x057579)
    for(const s of [-1,1]){
      box(main,oak,s*1.113,.776,1,.13,.963,.139)
      box(main,gold,s*.599,.799,1,.649,.113,.119)
      const sword=group(main,0,1.716,1.071)
      sword.rotation.z=s*.816
      box(sword,white,0,.263,0,.185,1.147,.144,.096)
      box(sword,wood,0,-.534,0,.116,.416,.119)
      box(sword,gold,0,-.351,0,.517,.107,.147)
    }
    flag(main,-1.262,.26,-.772,0x239ce6,1.124)
    for(let i=0;i<2;i++){
      const g=group(main,1.166-i*.443,.59,1.318+i*.183)
      cyl(g,0xa44112,0,0,0,.308,.826)
      for(const s of [-1,1])cyl(g,iron,0,s*.25,0,.311,.098)
    }
  }
  if(k===4){
    cyl(main,0x7b6b63,0,.208,0,1.452,.399,.969,10)
    cyl(main,0xc1b3a0,0,.551,0,1.38,.377,.954,10)
    cyl(main,wood,0,.841,0,1.249,.211,1,10)
    cyl(main,oak,0,1.007,0,1.169,.155,1,10)
    for(let i=0;i<10;i++)box(main,0xe9d6bb,1.272*sin(i*PI/5),.604,1.272*cos(i*PI/5),.652,.37,.278,.11).rotation.y=i*PI/5
    const cannon=group(main,0,1.61,0)
    cannon.rotation.x=-.576
    ball(cannon,iron,0,0,-.284,.684,.685,.788)
    cyl(cannon,iron,0,0,.331,.661,1.224,.846,20).rotation.x=PI/2
    for(const z of [-.368,.779])cyl(cannon,z<0?gold:steel,0,0,z,.68,.183,1,20).rotation.x=PI/2
    cyl(cannon,0x160f28,0,0,.952,.421,.037,1,20).rotation.x=PI/2
    for(const s of [-1,1]){
      cyl(main,wood,s*.678,1.347,0,.446,.259).rotation.z=PI/2
      ball(main,gold,s*.784,1.353,0,.129)
    }
  }
  if(k===5){
    pad(main,1.951,1.951)
    for(const s of [-1,1])for(const v of [-1,1]){
      rod(main,wood,[s*.762,.257,v*.762],[s*.562,2.098,v*.562],.128)
      rod(main,oak,[s*.721,.433,v*.703],[-s*.574,1.81,v*.574],.085)
    }
    box(main,wood,0,1.981,0,2.043,.247,2.043)
    for(const s of [-1,1]){
      for(let i=-2;i<=2;i++){
        box(main,i%2?oak:0xee9848,i*.399,2.301,s*.969,.382,.544,.116,.081)
        box(main,oak,s*.963,2.301,i*.392,.116,.539,.389)
      }
      box(main,wood,s*.749,2.798,.738,.128,1.548,.145)
    }
    ball(main,white,0,2.599,.292,.428,.451,.43)
    for(const s of [-1,1])eye(main,s*.16,2.633,.669)
    ball(main,orange,0,2.531,.756,.202,.075,.178)
    roof(main,0,3.363,0,1.238,1.199,.576,blue,teal)
    flag(main,-.353,3.902,0,red,.531)
  }
  if(level>1)for(let i=1;i<level;i++){
    const g=group(main,1.182,.274,-.914+(i-1)*.47)
    cyl(g,wood,0,.22,0,.139,.96)
    cyl(g,gold,0,.686,0,.151,.149,.78)
  }
  return merge(p)
}
function tree(p,x,z,h,k) {
  const g=group(p,x,0,z)
  g.scale.setScalar(h)
  g.rotation.y=x*z
  cyl(g,wood,0,.264,0,.102,.57,.62,7)
  if(k===0){
    for(let i=0;i<3;i++)cyl(g,[0x126951,0x148653,0x42b553][i],0,.433+i*.214,0,.389-i*.067,.494,.039,8)
  }else{
    const colors=[[0x228448,0x42ac36,0x8ecd28],[0xbd3463,0xfa7186,0xffa596],[0x12745b,0x18994d,0x5fc531]][k-1]
    for(let i=0;i<6;i++){
      const a=i*2.399,r=i<4?.19:.088
      const m=part(g,primitive('leaf',()=>new T.DodecahedronGeometry(1,0)),colors[i<2?0:i<5?1:2],r*cos(a),.457+i*.081,r*sin(a),.292,.307,.307)
      m.rotation.x=i*1.982
    }
  }
}
function ground(scene) {
  let seed=79
  const rng=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const c=document.createElement('canvas')
  c.width=c.height=2048
  const ctx=c.getContext('2d')
  ctx.translate(1024,1024)
  ctx.scale(48,48)
  ctx.fillStyle='#9ed644'
  ctx.fillRect(-23,-23,46,46)
  function spot(x,z,rx,rz,c){
    ctx.fillStyle=c
    ctx.beginPath()
    ctx.ellipse(x,z,rx,rz,rng()*.5,0,TAU)
    ctx.fill()
  }
  for(let i=0;i<1600;i++)spot(rng()*40-20,rng()*40-20,rng()*1.59,.19+rng()*.638,i%2?'#66b63f23':'#ceec5429')
  function path(pts,width,color){
    ctx.lineWidth=width
    ctx.strokeStyle=color
    ctx.lineJoin=ctx.lineCap='round'
    ctx.beginPath()
    for(const [x,z] of pts)ctx.lineTo(x,z)
    ctx.stroke()
  }
  for(const pts of [[[-19,8],[-10,6],[-6,5.5],[-4,4.5],[0,3.6],[4,4.5],[8,5.2],[15,3.5]],[[0,-3],[0,4]], [[-7,3],[-5,-2],[0,0],[5,-2],[7,3]], [[-4,-2],[-2,-5],[0,-6],[4,-5],[6,-2]]]){
    path(pts,1.61,'#cebf57')
    path(pts,1.36,'#f2cd79')
    path(pts,.92,'#f7d887')
    for(let i=1;i<pts.length;i++){
      const [x,z]=pts[i],[x0,z0]=pts[i-1]
      for(let j=0;j<48;j++){
        const f=rng(),t=rng()-.5
        spot(x*f+x0*(1-f)+t*1.83,z*f+z0*(1-f)+(rng()-.5)*1.79,.039+rng()*.103,.062,j%2?'#ffeb9b':'#dbac58')
      }
    }
  }
  const creek=[[-11,-20],[-10,-9],[-12,-6],[-11.7,-3.5],[-13.4,1],[-12.7,6],[-9,9],[-7,12],[-7,20]]
  for(const [w,c] of [[3.7,'#649c38'],[3.29,'#ffc872'],[2.89,'#b5723c'],[2.68,'#9bfff0'],[2.395,'#46dbdf'],[1.59,'#32b6d7']])path(creek,w,c)
  const scenery=group(scene)
  for(let i=0;i<5000;i++){
    const x=rng()*35-17.5,z=rng()*35-17.5
    const col=ctx.getImageData(1024+x*48,1024+z*48,1,1).data
    if(col[2]>155){
      if(rng()<.29)spot(x,z,.169,.032,'#ffffff9e')
      continue
    }
    if(col[0]>192)continue
    spot(x,z,.032+rng()*.087,.034,i%3?'#71bc31':'#d3eb59')
    if(i%13)continue
    for(let j=-1;j<=1;j++){
      const y=.119+rng()*.158
      rod(scenery,j===0?0x399332:0x57ad20,[x,0,z],[x+j*.124,y,z+.029],.041,.03,4)
    }
    if(i%39===0)for(let j=0;j<3;j++){
      const xx=x+rng()*.39,zz=z+rng()*.39
      ball(scenery,j===1?gold:white,xx,.143,zz,.093,.064,.09,6)
    }
  }
  for(let i=0;i<340;i++){
    const x=rng()*38-19,z=rng()*33-16.5
    if((Math.abs(x)>12.8||z< -8.4||z>9.5) && !(x< -8&&x> -14.7&&z<9))tree(scenery,x,z,1.7+rng()*3.2,i%19===0?2:i%3===0?3:i%2)
  }
  for(const [x,z] of [[-9,-2],[-10,2],[9.8,1],[10,-3.9],[7.4,-6.2],[-6.7,-6.6],[3,-7.6],[-1.5,-8],[10.8,6.5],[-8.9,7.2],[10.3,-6.7],[-11,-6.9]]){
    tree(scenery,x,z,2.7+rng()*.99,x===9.8||x===-6.7?2:1)
    tree(scenery,x+.948,z+.72,1.85,0)
    for(let i=0;i<5;i++){
      const size=.2+rng()*.41
      part(scenery,parts.get('leaf'),i%2?0x94a48a:0x408231,x+.99*cos(i),.14,z+.985*sin(i),size,.691*size,size)
    }
  }
  for(const [x,z,n,a] of [[-8.7,-4.2,5,-.5],[4.1,-6.1,4,.34],[-6.9,6.7,4,-.28],[5.2,6.8,4,.27],[-3.8,-6.9,4,0],[8.5,-3.7,3,.91]]){
    const g=group(scenery,x,0,z)
    g.rotation.y=a
    for(let i=0;i<n;i++){
      cyl(g,wood,i*.699,.431,0,.095,.862,1,7)
      cyl(g,oak,i*.699,.885,0,.105,.18,.02,7)
    }
    for(let j=0;j<2;j++)box(g,oak,(n-1)*.349,.286+j*.32,0,(n-1)*.71,.143,.131)
  }
  const bridge=group(scenery,-12.676,0,5.98)
  bridge.rotation.y=.346
  for(let i=-5;i<=5;i++){
    box(bridge,i%2?oak:0xf2a646,i*.35,.253-.005*i*i,0,.331,.156,1.7)
    if(i%3===0)for(const s of [-1,1])cyl(bridge,wood,i*.35,.36,s*.783,.113,.77)
  }
  for(const s of [-1,1])box(bridge,wood,0,.646,s*.79,3.12,.098,.115)
  // Extend the tree line into the top and bottom margins of tall screens.
  for(const s of [-1,1])for(let row=0;row<6;row++)for(let col=-7;col<=7;col++){
    const x=col*2.21+rng(),z=s*(15.5+row*2.47+rng())
    tree(scenery,x,z,3.65+rng()*2.41,rng()<.12?2:rng()<.53?3:0)
  }
  merge(scenery)
  const tex=new T.CanvasTexture(c)
  tex.colorSpace=T.SRGBColorSpace
  const floor=new T.Mesh(new T.PlaneGeometry(42.67,42.67),new T.MeshLambertMaterial({map:tex}))
  floor.rotation.x=-PI/2
  floor.receiveShadow=true
  scene.add(floor)
  const border=new T.Mesh(new T.PlaneGeometry(130,130),new T.MeshLambertMaterial({color:0x31843c}))
  border.rotation.x=-PI/2
  border.position.y=-.12
  scene.add(border)
}
