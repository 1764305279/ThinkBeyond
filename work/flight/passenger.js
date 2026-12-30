// One impatient frequent flyer. Separate pivots keep each part on a
// different beat when the aircraft banks or hits turbulence.
function makePassenger(m, cabin) {
  const {group,box,ball,oval,cyl,tube,round,batch,mug,shade} = m
  const suit='#128884', trim='#55d4b0', skin='#ffa467', nose='#f57448', hair='#57273a'
  const gold='#ffb51f', red='#ed3a27', white='#fffaea', ink='#201937'
  const seat=group(cabin,1.34,0,5.02)
  seat.rotation.y=-2.61
  shade(seat,0,.47,0,1.1,.96)
  const legs=group(seat)
  for (const side of [-1,1]) {
    ball(legs,'#193950',side*.18,.535,.26,.32,.24,.7)
    cyl(legs,'#18364d',side*.18,.34,.535,.1,.38,.127)
    ball(legs,hair,side*.18,.135,.57,.26,.18,.4)
  }
  batch(legs)
  const torso=group(seat,0,.54,0)
  const coat=group(torso)
  ball(coat,suit,0,.275,0,.89,.82,.56)
  ball(coat,white,0,.36,.139,.43,.56,.33)
  for (const side of [-1,1]) {
    box(coat,trim,side*.16,.39,.246,.105,.4,.067).rotation.z=-side*.45
    box(coat,white,side*.111,.534,.272,.145,.153,.045).rotation.z=side*.58
    for (let i=0;i<2;i++) ball(coat,gold,side*.205,.18-i*.095,.236,.047,.047,.035)
  }
  batch(coat)
  const tie=group(torso,0,.47,.324)
  ball(tie,red,0,0,0,.121,.116,.075)
  cyl(tie,red,0,-.175,0,.071,.27,.03,5)
  ball(tie,red,0,-.299,0,.134,.142,.135)
  for (let i=0;i<3;i++) box(tie,gold,0,-.105-.068*i,.054,.066+i*.017,.017,.018).rotation.z=.31
  batch(tie)
  const head=group(torso,0,.64,0)
  const face=group(head)
  ball(face,skin,0,.335,0,.964,.937,.84)
  ball(face,hair,0,.46,-.103,1.02,.85,.81)
  for (const side of [-1,1]) {
    ball(face,skin,side*.463,.295,.01,.215,.261,.174)
    ball(face,nose,side*.49,.293,.084,.102,.138,.04)
    ball(face,hair,side*.413,.466,.117,.174,.387,.184).rotation.z=side*.2
    ball(face,'#ff8057',side*.286,.257,.298,.197,.101,.035).rotation.y=side*.62
    ball(face,hair,side*.129,.182,.449,.331,.127,.116).rotation.z=side*.24
    ball(face,hair,side*.263,.21,.435,.099,.081,.094)
  }
  ball(face,nose,0,.292,.488,.244,.194,.227)
  ball(face,'#ffbc82',-.032,.331,.588,.057,.035,.018)
  batch(face)
  const mouth=oval(head,ink,0,.102,.338,.108,.076,.05)
  const eyes=[], brows=[]
  for (const s of [-1,1]) {
    const eye=group(head,s*.195,.451,.352)
    oval(eye,'#fffef6',0,0,0,.401,.453,.34)
    const pupil=oval(eye,ink,0,0,.164,.068,.085,.034)
    eyes.push({eye,pupil,s})
    const brow=round(head,hair,s*.222,.71,.405,.232,.061,.058,.025)
    brows.push(brow)
  }
  const hat=group(head,0,.726,-.026)
  cyl(hat,gold,0,0,0,.582,.056,.571,16)
  cyl(hat,'#ffbf31',0,.137,0,.417,.253,.334,12)
  cyl(hat,red,0,.083,0,.41,.09,.381,12)
  cyl(hat,'#ef8620',0,.264,0,.318,.01,.31,12)
  ball(hat,'#fff0a0',-.213,.097,.34,.137,.144,.042).rotation.y=-.52
  batch(hat)
  const arm=group(torso,.372,.426,0)
  ball(arm,suit,.151,-.06,.156,.24,.235,.489).rotation.y=.64
  cyl(arm,suit,.291,.092,.343,.11,.368,.127)
  cyl(arm,white,.291,.253,.343,.12,.063)
  ball(arm,skin,.277,.347,.363,.254,.241,.219)
  for (let i=0;i<3;i++)
    oval(arm,skin,.19+i*.064,.347,.449,.084,.133,.072)
  batch(arm)
  const cup=mug(arm,.094,.404,.374,false)
  cup.rotation.z=-.12
  const hand=group(torso,-.333,.427,0)
  ball(hand,suit,-.092,-.172,.128,.249,.492,.256).rotation.x=-.7
  ball(hand,skin,-.112,-.264,.363,.222,.182,.295)
  batch(hand)
  const thanks=mug(hand,-.1,-.145,.418,true)
  // The second request leaves a visible prop even after changing jobs.
  const pastry=group(hand,-.084,-.107,.46)
  for(let i=-3;i<=3;i++) {
    const a=i*.39
    ball(pastry,i%2?'#fa9c39':'#d97029',Math.sin(a)*.161,.03,Math.cos(a)*.131,
      .107,.158-.024*Math.abs(i),.156-.025*Math.abs(i)).rotation.y=a
  }
  batch(pastry)
  const phone=group(arm,.149,.434,.429)
  round(phone,ink,0,0,0,.169,.326,.038,.03)
  round(phone,'!#41e2c2',0,0,.02,.141,.276,.009,.019)
  box(phone,white,0,0,.031,.092,.049,.004)
  box(phone,'!#17b478',0,0,.034,.079,.036,.004)
  box(phone,white,.05,0,.031,.01,.019,.004)
  batch(phone)
  const rug=group(torso,0,.075,.434)
  round(rug,'#c94d5d',0,0,0,.804,.31,.453,.086)
  for(let i=-2;i<=2;i++) {
    round(rug,'#ff9675',i*.149,0,0,.076,.32,.46,.036)
  }
  batch(rug)
  const springs = [0,0,0,0].map(()=>({a:0,v:0}))
  function update(f,t,dt,menu) {
    const jolt=f.bump*Math.sin(t*19), anxious=!f.power || f.wait>11
    const angle=f.bank*.014+jolt*.29+.031*Math.sin(t*2)
    function lag(i,target,rate) {
      const o=springs[i]
      o.v+=(target-o.a)*rate*rate*dt
      o.v*=Math.exp(-rate*1.05*dt)
      o.a+=o.v*dt
      return o.a
    }
    torso.rotation.z=lag(0,angle,12)
    torso.rotation.x=.055-f.pitch*.009+Math.sin(t*2.1)*.025
    head.rotation.z=lag(1,angle*.87,9)-.08
    head.rotation.x=.018+.043*Math.sin(t*2.6)+jolt*.15
    head.rotation.y=.09*Math.sin(t*1.14)+(menu?.11:0)
    hat.rotation.z=lag(2,angle*1.5,7)-.105
    hat.position.y=.754+Math.max(0,jolt)*.144+Math.sin(t*2.4)*.014
    tie.rotation.z=lag(3,angle*1.9,6)
    tie.rotation.x=-.24-Math.abs(f.pitch)*.024-Math.abs(jolt)*.49
    const ask=menu || f.order!==null
    arm.rotation.x=ask ? .13+.12*Math.sin(t*(anxious?6:3)) : -.98
    arm.rotation.z=ask ? -.02+.077*Math.sin(t*4) : -.21
    const complete=!menu && f.served===2
    pastry.visible=complete && f.persona===0
    phone.visible=complete && f.persona===1
    rug.visible=complete && f.persona===2
    cup.visible=!phone.visible && !pastry.visible
    if(phone.visible) arm.rotation.x=.224+.044*Math.sin(3*t)
    thanks.visible=!menu && f.served>0 && !pastry.visible
    hand.rotation.x=thanks.visible || pastry.visible ? .39+.37*Math.sin(2*t) : -.1
    mouth.scale.y=.044+(anxious?.118:.066)*Math.abs(Math.sin(t*(ask?6:1.3)))
    mouth.scale.x=ask?.108:.165
    for (const {eye,pupil,s} of eyes) {
      eye.scale.y=1-.96*Math.pow(Math.max(0,Math.cos(t*1.73+.42)),180)
      pupil.position.x=-.019*s+(Math.sin(t*1.35)>.6?.052:-.009)+angle*.033
      pupil.position.y=-.019+Math.sin(t*2)*.019
    }
    brows.forEach((b,i)=>{
      b.position.y=.704+.031*Math.sin(t*2+i*2)+(anxious?.03:0)
      b.rotation.z=(i?1:-1)*(anxious?-.38:.21)
    })
  }
  return update
}
