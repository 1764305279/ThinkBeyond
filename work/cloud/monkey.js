// Local character coordinates are in staff lengths, with the floor at y=0.
// Mirror the whole rig for left-facing poses, including hands and weapon.
function monkeyHead(blink,angry){
  const dark='#381822', auburn='#9c3621', ginger='#eb6520'
  const fur=ramp(0,-36,-10,19,'#ffbf44','#f1781d','#a1301d','#742529')
  // Crown and pointed cheek fur
  path('M-17 20 Q-29 19 -37 10 L-28 10 Q-40 3 -37 -9 L-30 -4 Q-41 -20 -38 -30 Q-33 -25 -25 -26 Q-37 -34 -27 -46 Q-27 -36 -11 -37 Q-14 -42 -10 -50 Q-3 -41 10 -39 Q25 -37 26 -29 L33 -31 L29 -24 L36 -22 Q28 -18 26 -10 L29 1 Q31 8 34 9 L26 13 Q25 20 13 24 L-3 26Z',fur,dark,2.1)
  path('M-34 -25 Q-34 -13 -21 -11 Q-23 -17 -16 -19 Q-14 -27 -7 -28 L-17 -26 Q-14 -30 -8 -32 C-3 -36 5 -31 11 -34 Q4 -34 -6 -42 Q-4 -37 1 -35 Q-20 -38 -26 -33 L-17 -29Z','#ffb726')
  path('M-26 -42 Q-29 -34 -17 -31 L-26 -32 Q-27 -27 -20 -25 Q-34 -30 -26 -42 M-7 -47 Q-3 -41 9 -39 Q17 -38 22 -33 Q2 -37 -7 -47 M-38 -28 Q-37 -21 -31 -16 L-34 -24 L-29 -23Z','#ffe67d')
  path('M-22 -21 L-26 -18 L-13 -20 L-18 -15 L-3 -20 L-8 -22 Q4 -30 18 -26 Q9 -34 -2 -32 Q-10 -30 -22 -21',auburn)
  // Far ear, mask and muzzle
  oval(25,1,7.5,10,'#d8571b',dark,1.6)
  path('M-20 1 Q-22 -14 -8 -13 Q0 -13 8 -6 Q16 -17 23 -13 Q29 -10 25 2 Q25 5 29 8 Q28 20 14 24 Q0 29 -12 19 L-21 17 L-18 14 L-27 9 Q-18 10 -20 1Z',ramp(6,-14,5,24,'#ffbf52','#ffdf8b','#fff2bc','#ffc15e'),dark,1.35)
  path('M-18 -4 Q-15 -10 -6 -9 Q-1 -10 9 0 Q16 -11 23 -11 L25 -7 Q20 -8 13 1 L11 5 L7 4 Q-8 -7 -18 -4 M-18 3 Q-20 10 -12 14 Q-10 17 -2 18 Q6 25 19 21 Q10 29 -11 19 L-19 16 L-17 14 L-24 10Z','#f49b40')
  path('M-14 7 L-11 6 L-10 9 M-9 9 L-6 6 L-6 9 M23 8 L25 6 L25 9','#da5a2c')
  oval(-24,3,11.4,12,ginger,dark,1.6)
  path('M-18 -2 Q-28 -13 -32 2 Q-31 12 -21 11 Q-17 10 -18 6 Q-22 8 -23 3 Q-25 -2 -18 -2Z','#ffad5a')
  path('M-20 0 Q-28 -7 -29 3 Q-28 7 -25 6 Q-22 7 -22 3 L-26 3 Q-26 -1 -20 0',auburn,dark,.8)
  path('M-34 3 Q-35 -7 -25 -8 L-20 -7 Q-30 -7 -34 3','#ffe773')
  // Circlet with carved, cloud-shaped ends and jade stone
  path('M-24 -9 Q-10 -24 17 -22 L29 -20 L28 -15 Q-4 -20 -22 -5Z',ramp(0,-22,0,-8,'#ffeb81','#f7a821','#fff293','#ca5b15'),dark,1.6)
  path('M-22 -9 Q-9 -20 17 -20 L27 -19',null,'#ffffc6',1.15)
  path('M7 -14 Q4 -22 -1 -21 C-11 -19 -6 -9 1 -13 C-4 -11 -5 -19 0 -17 L9 -9 L18 -18 C23 -20 24 -13 20 -14 C28 -12 28 -24 19 -22 Q13 -21 11 -16Z',gold,'#692820',1.2)
  path('M3 -19 L9 -27 L16 -20 L10 -10Z',ramp(6,-27,9,-10,'#fff6ad','#e78313','#ffec63'),dark,1.05)
  path('M6 -19 L9.4 -24 L13 -20 L10 -14Z','#026469',dark,.6)
  path('M6.4 -19 L10 -22.5 L10 -17Z','#4dffe6')
  if(!blink){
    // Forward-facing pupils, tilted lids and expressive brows
    path('M-12 -4 Q-3 -4 6 2 Q6 9 -3 8 Q-11 8 -12 -4 M14 2 L23 -5 Q25 6 19 7 Q15 8 14 2','#fff9de',ink,1.4)
    oval(.4,2.7,4.3,5.3,ink)
    oval(20,2,3.3,5,ink)
    oval(.6,5.6,2.8,1.35,'#ef781a')
    oval(20,5,1.8,.95,'#ef781a')
    oval(-.8,1,1.2,1.25,'white')
    oval(19.5,.6,.99,1,'white')
    path('M-16 -9 Q-10 -10 -6 -8 L7 1 Q0 0 -9 -4 L-14 -6 L-10 -6Z M13 1 L23 -10 L24 -7 L27 -8 Q23 -2 13 1',ink,ink,.7)
  }else path('M-12 2 Q-2 7 5 2 M15 2 Q20 5 24 2',null,ink,2)
  path('M6 8 Q12 6 15 8 Q11 13 6 8',dark)
  path(angry?'M2 17 Q10 11 19 15 L17 18 L5 18Z':'M-1 13 Q9 17 18 13 Q9 21 2 15Z',angry?'#fff9e4':dark,dark,1.05)
  path('M-2 16 Q-4 13 -1 12 M19 13 L20 15',null,auburn,.86)
}
function silk(t,wind,poster){
  at(-12,-56,1,wind?-.04:.23)
  for(let i=0;i<2;i++){
    at(-1,i*5,i?.79:1,(i?-.27:.1)+.09*sin(t*3+i))
    const w=poster?1.46:wind?1.22:1
    c.scale(w,1)
    const y=sin(t*4+i)*5
    const p=new Path2D()
    p.moveTo(0,0)
    p.bezierCurveTo(-34,-6,-36,-35+y,-64,-26+y)
    p.bezierCurveTo(-78,-21+y,-94,-20,-114,-40-y)
    p.lineTo(-103,-20-y)
    p.lineTo(-122,-26-y)
    p.bezierCurveTo(-97,-9,-81,-8,-63,-14+y)
    p.bezierCurveTo(-36,-26+y,-29,10,0,8)
    p.closePath()
    paint(p,ramp(0,-24,0,6,'#ff6630','#e7241e','#8e1025'),ink,1.2)
    c.clip(p)
    c.translate(0,y)
    path('M-20 5 Q-39 -23 -60 -19 Q-37 -26 -20 5 M-63 -23 Q-87 -9 -107 -30 Q-90 -15 -63 -23','#ff9a39')
    end()
  }
  end()
}
function staff(length=160,thick=6){
  const span=length*.5
  rect(-span,-thick*.5,2*span,thick,ink)
  rect(-span,-thick*.3,2*span,thick*.61,ramp(0,-2,0,2,'#e66c31','#ad2120','#5e1a25'))
  rect(-span,-thick*.27,2*span,.56,'#ffbb57')
  for(const d of [-1,1]){
    at(span*d,0,thick/6,0,d)
    const metal=ramp(0,-4,0,4,'#ffe371','#fff9ae','#f29416','#a04514','#ffd84c')
    path('M-25 -4 L1 -4 L2 -3 L2 3 L1 4 L-25 4Z M-31 -4 H-28 V4 H-31Z',metal,ink,1.2)
    path('M-22 0 L-17 -3 L-12 0 L-6 -3 M-22 0 L-17 3 L-12 0 L-6 3 M-3 -4 V4',null,'#8f4719',.8)
    rect(-24,-2.8,24,.9,'#ffffbe')
    end()
  }
}
function boot(x,y,angle,bright){
  at(x,y,1,angle)
  path('M-7 -17 Q-2 -12 6 -16 L6 -6 Q10 -7 16 -9 Q21 -4 14 0 Q9 3 -8 1Z',bright?'#21364a':'#162133',ink,2)
  path('M-7 -17 Q0 -14 7 -17 L7 -12 L-8 -12Z M-8 -2 Q13 1 17 -7 Q17 4 -8 1Z',gold,'#622121',.8)
  path('M-6 -5 L-2 -9 L5 -6',null,'#e64021',1.8)
  end()
}
function leg(x,y,angle,bright){
  const shade=bright?'#fff0b3':'#cb9560'
  poly([-6,-27,x-7,y-14,x+5,y-10,7,-26],shade,ink,2)
  oval((x-3)*.53,(y-43)*.5,11,13,shade,ink,1.8,angle)
  path('M-9 -30 Q-2 -23 7 -28 L1 -25Z','#ba6033')
  boot(x,y,angle,bright)
}
function glove(x,y,angle){
  at(x,y,1,angle)
  path('M-6 1 L-6 -4 L-2 -7 L5 -6 L7 -3 L5 4 L0 6 L-5 4Z','#ffbc60',ink,1.65)
  path('M-4 0 V-4 M-1 0 L0 -5 M2 0 L3 -4 M-6 0 L0 0 L3 4',null,'#853321',.9)
  end()
}
function drawHero(h,t,poster=false){
  const run=h.run,air=h.jumps>0||poster,act=h.action,age=h.age
  const moving=run||h.dash||air, step=sin(t*17),sway=sin(t*3.8)
  const swing=act===1||act===2||act===3
  const lunge=swing?sin(Math.PI*age/(act===3?24:16)):0
  const lean=poster?.19:h.hurt?-.25:h.dash?.55:run?.28:.09+lunge*.3
  const torso=run?Math.abs(step)*3:h.hurt?6:air?1:1.3*sway
  const angle=poster?.44:h.dash?-.15:act===6?-1.52:act===5?.06:act===4?age*.46:
    swing?(act===2?-1:1)*(-1.27+Math.min(1,age/(act===3?10:7))*1.75):run?.51:-.72
  const cx=poster?16:act===4?0:swing?40+9*lunge:act===6?23:18
  const cy=poster?-42:act===6?-67:-40+torso
  at(0,0,1,0,h.dir)
  at(-6,-27+torso,1,.1*sway)
  const tail='M0 0 C-19 1 -48 15 -53 -7 C-58 -30 -25 -27 -34 -13 Q-38 -7 -42 -13'
  path(tail,null,ink,8)
  path(tail,null,'#b44121',5)
  path('M-3 -1 Q-19 3 -35 4 M-52 -12 Q-49 -23 -37 -21',null,'#ffaf32',1.9)
  end()
  if(air||h.dash){
    leg(-31,-10,.87,false);leg(19,-8,-.2,true)
  }else if(run){
    leg(-step*20,-Math.max(step,0)*9,step*.67,false)
    leg(step*20,Math.min(0,step*9),-step*.67,true)
  }else{
    leg(-16-lunge*8,-1,.16,false)
    leg(14+lunge*6,-1,-.13,true)
  }
  at(0,-24+torso,1,lean)
  c.translate(0,24)
  silk(t,moving,poster)
  path('M-16 -48 Q-9 -60 12 -56 L20 -43 L12 -31 L19 -18 L4 -22 L-8 -16 L-27 -17 L-17 -24 L-22 -24 L-12 -34Z',ramp(-18,-39,15,-30,'#082136','#008888','#21c3b0'),ink,2.3)
  path('M-16 -55 L8 -34 M15 -51 L-7 -30 M-23 -20 L-11 -22 L-3 -21 L6 -26 L16 -22',null,'#ffc350',2.6)
  path('M-15 -35 L15 -34 L17 -27 L-18 -28Z','#bc291e',ink,1.2)
  oval(4,-31,5,5,gold,ink,1)
  oval(4,-31,2.1,2.1,'#0f9286')
  path('M-8 -30 L-32 -26 L-20 -24 L-35 -16 L-18 -18 L-3 -28Z','#fa3b1c',ink,1)
  // Face and neck wrap
  at(-1,-75,poster?1.04:.98,-lean*.66+.025*sway)
  monkeyHead(!poster && (h.hurt>0 || t%4.6<.09),h.hurt||act===6||act===3)
  end()
  path('M-20 -58 Q2 -50 21 -57 L17 -50 L19 -48 L3 -42 Q-18 -45 -23 -52Z',ramp(0,-56,0,-43,'#fc4220','#de1922','#831623'),ink,1.9)
  path('M-17 -54 Q-2 -47 15 -53 M-9 -48 L3 -45 L12 -49',null,'#ff9445',1.2)
  end()
  // The hand follows the grip. A bent elbow avoids an arm stretched flat.
  const gx=cx-13*cos(angle),gy=cy-13*sin(angle)
  const ex=(gx-10)*.49-9,ey=(gy-42)*.5+9
  const arm=[-9+lean*15,-42+torso,ex,ey,gx,gy]
  poly(arm,null,ink,14)
  poly(arm,null,'#a63b20',10.5)
  poly([ex,ey,gx,gy],null,gold,10)
  poly([ex,ey-2,gx,gy-2],null,'#fff39a',2)
  at(cx,cy,1,angle)
  staff(poster?182:act===3?210:act===4?199:162,poster?8:6.6)
  end()
  glove(gx,gy,angle)
  if(!swing && act!==4)glove(cx+11*cos(angle),cy+11*sin(angle),angle)
  end()
}
