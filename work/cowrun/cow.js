const looks = [
  {name:'牛不加班', accent:0xff233e, sole:0xff9b13, shirt:0xfffdf7, pants:0x293254},
  {name:'摸鱼大仙', accent:0x008ffd, sole:0xff692c, shirt:0x5deadd, pants:0x252e68},
  {name:'蕉绿打工牛', accent:0x65be13, sole:0x60cf28, shirt:0xffd341, pants:0x523173}
]

function makeCow(id) {
  const {accent,sole,shirt,pants}=looks[id]
  const root=new T.Group(), pivot=part(root,0,1.68,0), torso=part(pivot)
  const head=part(torso,0,1.05,.1), skull=part(head)
  const black=0x261f36, pink=0xff8b99
  egg(skull,milk,0,0,0,1.27,1.06,1)
  // Irregular piebald patches wrap around the back of the head.
  egg(skull,black,-.64,.23,.39,.62,.66,.52)
  egg(skull,black,.64,.29,-.45,.61,.69,.47).rotation.z=-.36
  egg(skull,black,-.48,-.32,-.74,.45,.37,.24)
  egg(skull,black,-.85,-.14,-.6,.29,.34,.23)
  egg(skull,black,.27,-.04,-.96,.15,.19,.06)
  for(const s of [-1,1]) {
    const ear=part(skull,s*1.12,.19,0)
    ear.rotation.z=s*.31
    egg(ear,black,s*.19,0,0,.52,.25,.21)
    egg(ear,pink,s*.23,-.015,.081,.36,.165,.15)
    // Cream horns curve up and out from amber bases.
    span(skull,0xffac33,[s*.8,.62,-.04],[s*1.05,1,-.08],.25,.175)
    egg(skull,0xffcb51,s*1.03,.985,-.08,.185,.18,.18)
    span(skull,0xffde80,[s*1.04,.98,-.08],[s*1.12,1.34,-.12],.18,.035)
    egg(skull,0xffedb0,s*1.12,1.34,-.12,.036,.037,.036)

    const eye=part(skull,s*.465,.25,.814)
    eye.rotation.z=-s*.12
    const size=s===-1 ? 1 : .92
    eye.scale.setScalar(size)
    egg(eye,ink,0,.005,0,.431,.477,.365)
    egg(eye,0xffffff,0,.014,.029,.399,.443,.37)
    egg(eye,0x190e24,-s*.045,.012,.389,.139,.187,.059)
    egg(eye,0xffffff,-s*.045-.037,.087,.446,.045,.052,.016)
    egg(eye,ink,-s*.026,.537,-.025,.265,.069,.092).rotation.z=-s*.33
    egg(skull,0xfb6372,s*.948,-.215,.64,.169,.077,.1).rotation.z=s*.17
    for(let i=-1;i<=1;i++) {
      bead(skull,0xffb1a1,s*.95+i*.07,-.217,.733,.013,.045,.024).rotation.z=-.45
    }
  }
  egg(skull,ink,0,-.703,.766,.515,.43,.345)
  egg(skull,0x930f39,0,-.762,.817,.451,.337,.331)
  const tongue=part(head,.1,-.906,1.053)
  egg(tongue,0xff4356,.03,-.121,.171,.274,.143,.36).rotation.x=.42
  egg(tongue,0xff7783,.01,-.08,.299,.205,.087,.2).rotation.x=.45
  egg(skull,pink,0,-.346,1.017,.865,.44,.481)
  egg(skull,0xffb1af,0,-.29,1.051,.811,.382,.454)
  for(const s of [-1,1]) {
    const nose=part(skull,s*.354,-.26,1.455)
    nose.rotation.y=s*.26
    egg(nose,0xef7481,0,0,-.022,.133,.151,.049)
    egg(nose,0x642137,0,.015,-.013,.1,.123,.05)
    egg(skull,0xffddd2,s*.55,-.117,1.348,.085,.035,.029)
  }
  // Sweatband follows the skull, with two streaming ends tied at the back.
  rod(skull,accent,0,.674,-.014,.84,1.09,.233,40).scale.z=.83
  rod(skull,milk,0,.677,-.014,.997,1.033,.04,40).scale.z=.83
  egg(skull,accent,-.6,.65,-.65,.21,.18,.21)
  const ends=[]
  for(const s of [-1,1]) {
    const knot=part(head,-.6,.65,-.65)
    soft(knot,accent,-.32,s*.09,-.45,.26,.09,1.16,.044).rotation.y=.61
    knot.rotation.z=s*.25
    pack(knot)
    ends.push(knot)
  }
  if(id===0) {
    for(let i=-1;i<=1;i++) {
      egg(skull,black,i*.218,1.01,.004,.175,.305-.049*abs(i),.186).rotation.z=.44-i*.24
    }
  } else if(id===1) {
    const fish=part(skull,0,1.2,0)
    fish.rotation.z=.14
    egg(fish,0xff640b,0,0,0,.66,.306,.29)
    egg(fish,0xffcf61,0,-.12,0,.58,.205,.25)
    for(const s of [-1,1]) {
      egg(fish,0xff4329,.68,s*.132,0,.208,.111,.087).rotation.z=s*.66
      egg(fish,0xffffff,-.35,.033,s*.218,.12,.128,.069)
      egg(fish,ink,-.36,.033,s*.275,.058,.068,.036)
      egg(fish,0xff4c07,.13,0,s*.266,.14,.073,.044).rotation.z=.4
    }
  } else {
    hose(skull,0xffc013,[[-.65,1.38,0],[-.4,1.17,0],[0,1.12,0],[.4,1.17,0],[.6,1.46,0]],.178)
    span(skull,0x75c215,[.61,1.4,0],[.76,1.64,0],.141,.068)
    bead(skull,black,-.673,1.403,0,.09,.117,.09)
  }
  pack(skull)

  const suit=part(torso)
  egg(suit,pants,0,-.554,-.05,.632,.398,.53)
  egg(suit,shirt,0,-.233,.021,.65,.64,.531)
  for(const s of [-1,1]) {
    box(suit,milk,s*.19,.125,.432,.312,.254,.084).rotation.z=s*.74
  }
  soft(suit,accent,0,.072,.54,.191,.18,.13,.05).rotation.z=.74
  const tie=part(torso,0,.01,.56)
  soft(tie,accent,0,-.28,0,.2,.62,.084,.039)
  box(tie,accent,0,-.6,0,.185,.185,.067).rotation.z=PI/4
  // Backpack, with a stamped return ticket and a tiny cow tail.
  soft(suit,0x833528,0,-.21,-.51,1.02,.88,.42,.125)
  soft(suit,0xff9527,0,-.19,-.575,.95,.81,.396,.125)
  soft(suit,0xffcf37,0,-.046,-.651,1,.46,.303,.11)
  soft(suit,ink,0,-.242,-.811,.184,.218,.039,.018)
  box(suit,0xfff06e,0,-.259,-.838,.115,.105,.019)
  pack(suit)
  const tail=part(torso,0,-.648,-.45)
  hose(tail,milk,[[0,0,0],[.35,-.19,-.44],[.68,-.11,-.62],[.81,.12,-.72]],.051)
  egg(tail,black,.83,.18,-.737,.117,.19,.109).rotation.z=-.66
  pack(tail)
  const limbs=[]
  for(const s of [-1,1]) {
    const arm=part(torso,s*.528,-.084,0)
    egg(arm,shirt,s*.077,-.06,0,.225,.244,.227)
    span(arm,milk,[s*.12,-.131,0],[s*.24,-.466,0],.139,.133)
    egg(arm,milk,s*.24,-.452,.035,.14,.152,.144)
    span(arm,milk,[s*.24,-.466,0],[s*.284,-.443,.34],.13,.164)
    egg(arm,black,s*.287,-.423,.378,.202,.22,.213)
    egg(arm,black,s*.17,-.395,.475,.11,.11,.12)
    pack(arm)
    const leg=part(pivot,s*.292,-.652,0)
    rod(leg,pants,0,-.175,0,.226,.211,.41)
    egg(leg,pants,0,-.361,0,.212,.194,.208)
    pack(leg)
    const shin=part(leg,0,-.37,0)
    rod(shin,milk,0,-.182,0,.136,.119,.4)
    for (const y of [-.15,-.226]) rod(shin,accent,0,y,0,.146,.143,.046)
    soft(shin,sole,0,-.435,.107,.477,.351,.816,.165)
    soft(shin,accent,0,-.463,-.142,.487,.235,.363,.105)
    soft(shin,milk,0,-.563,.122,.52,.176,.865,.086)
    for (const z of [-.126,.076,.278,.446]) {
      soft(shin,0x623145,0,-.65,z,.41,.04,.118,.016)
    }
    for (const z of [.076,.208]) box(shin,milk,0,-.264,z,.332,.048,.064)
    pack(shin)
    limbs.push({arm,leg,shin,s})
  }
  const rocket=part(pivot,0,-.9,-.16)
  for (const s of [-1,1]) {
    const motor=part(rocket,.55*s,0,0)
    rod(motor,0xff4043,0,0,0,.31,.31,1.85).rotation.x=PI/2
    rod(motor,0xffb521,0,0,1.2,.03,.324,.553).rotation.x=PI/2
    rod(motor,ink,0,0,-.95,.272,.348,.31).rotation.x=PI/2
    rod(motor,milk,0,0,.56,.324,.324,.246).rotation.x=PI/2
    egg(motor,0xff8622,0,0,-1.56,.25,.25,.79)
    egg(motor,0xffed44,0,0,-1.68,.17,.17,.99)
  }
  pack(rocket)

  const targetTilt=new T.Quaternion(), tiltAngles=new T.Euler()
  function pose(phase,state,motion) {
    const {slide,air,jet,land,lean,pace,dt,menu}=motion
    const run=sin(phase), stride=(1-air)*(1-slide)
    const blend=(ground,jump,glide)=>ground*stride+(jump*air)*(1-slide)+glide*slide
    // Follow the second jump through a full turn. Slerp also handles a dive
    // interrupting the flip, when vertical velocity changes abruptly.
    const flip=state.jumps===2 && !state.flight ? ease((10.7-state.vy)/17) : 0
    const bounce=(.172+.055*pace)*run*run
    pivot.position.y=blend(1.665+bounce-.19*land,1.69,.69)
    tiltAngles.set(TAU*flip-1.19*slide,0,.076*run*stride-.19*slide)
    targetTilt.setFromEuler(tiltAngles)
    pivot.quaternion.slerp(targetTilt,1-Math.exp(-45*dt))
    const scale=1-.16*slide
    pivot.scale.set(scale+.045*land,scale-.075*land,scale+.045*land)
    torso.rotation.x=blend(.205+.115*pace+.092*land,.17+.21*jet,.32)
    torso.rotation.y=.205*run*stride
    head.rotation.x=-.17-.073*pace+.058*sin(phase*2+.4)*stride+.15*slide
    head.rotation.y=-.135*run*stride-.22*lean+(menu ? -.07 : 0)
    head.rotation.z=-.105*sin(phase-.28)*stride+.1*lean
    tongue.rotation.x=.27*sin(phase*2-.44)
    tongue.rotation.z=.31*cos(phase)
    tail.rotation.x=.48*cos(phase-.36)
    tail.rotation.y=.34*sin(phase-.65)-.44*lean
    tie.rotation.set(-.72+.31*cos(phase*2-.64)-.26*pace,0,.54*sin(phase-.36))
    ends.forEach((e,i)=>{e.rotation.x=.24*sin(phase+i)+.29*i-.18*pace})
    rocket.visible=jet>.01
    rocket.scale.setScalar(jet)
    for (const {s,arm,leg,shin} of limbs) {
      const step=run*s, recover=max(0,cos(phase-.34)*s)
      // Tuck the heel on the forward swing, extend on the planted stroke.
      arm.rotation.x=blend(sin(phase-.13)*s*1.36-.32,-1.42+.47*jet,.22)
      arm.rotation.z=s*blend(.38+.16*step,1.03+.19*jet,.28)
      leg.rotation.x=blend(-step*1.23-.25-.42*recover-.39*land,s*.84-.52,-.19)
      leg.rotation.z=s*blend(.14,.19,.26)
      shin.rotation.x=blend(.25+recover*1.28+.79*land,.57,.06)
    }
  }
  return {root,pose}
}
