// Canonical pose faces right, local origin is the midpoint between the feet.
function shoe(x,y,angle,fill){
  start(x,y,1,1,angle)
  p('M-6 -10 Q-3 -15 3 -10 L4 -7 Q16 -7 16 -2 Q14 2 -6 0 Z',fill)
  end()
}
function mouse(x,y,scale,dir,t,pose='idle',loot=0) {
  const stride=pose==='walk'||pose==='climb' ? sin(t*15) : 0
  const sneaking=pose==='sneak', caught=pose==='caught'
  start(x,y,scale*dir,scale)
  start(-20,-23,1,1,sin(t*4)*.12)
  for(const [color,w] of [[ink,8],['#f5888f',4.5]]){
    p('M0 0 C-25 6 -36 -3 -49 -5 C-90 -14 -71 -50 -56 -36 Q-49 -28 -59 -26',null,color,w)
  }
  end()
  shoe(-13+stride*13,-Math.max(0,stride*9)-1,stride*.42,pink)
  shoe(10-stride*13,-Math.max(0,-stride*9)-1,-stride*.42,pink)
  start(0,sin(t*4)*1.2-Math.abs(stride)*4,1,1,sneaking?-.07:stride*.052)
  const body='M-18 -52 C-36 -41 -42 -7 -13 -9 Q0 -12 9 -9 C40 -5 24 -46 17 -52Z'
  p(body,grad(-47,38,'#fff8da','#dfbbc0'))
  c.save(); c.clip(paths.get(body))
  for(let i=0;i<3;i++) {
    start(-2,-44+i*13)
    p('M-40 -5 Q-2 8 30 -4',null,'#302441',7)
    end()
  }
  c.restore()
  p(body,null)
  // Two loose, independently hinged scarf tails.
  start(-14,-46,1,1,.13*sin(t*5))
  p('M1 -4 Q-24 6 -47 -17 L-42 -2 L-52 2 Q-22 19 1 1Z','#ec343e')
  p('M-8 2 Q-24 4 -29 24 L-17 19 L-12 24 Q-9 10 4 4Z','#b72746')
  p('M-35 -4 L-31 5 M-40 -6 L-36 3',null,'#ff9868',2)
  end()
  p('M-24 -53 Q-2 -46 20 -54 L22 -41 Q1 -32 -25 -42Z','#ff483d')
  p('M-12 -43 Q3 -40 16 -46',null,'#ff9462',2)
  oval(-23,-46,8,7,'#fe493d',ink)
  start(0,-69+sin(t*3)*1.35,1,1,sneaking?-.07:caught?-.18:0)
  function ear(a,b,r){
    oval(a,b,r,r*.98,'#a395cb',ink,3.5)
    oval(a,b+1,r*.7,r*.69,'#f28aa0','#62436d',2.2)
    oval(a-3,b+5,r*.47,r*.39,'#ffb1ad')
  }
  ear(17,-17,19)
  p('M-32 1 Q-32 -25 -13 -27 L-15 -34 L-6 -31 L-5 -36 L6 -28 Q27 -25 30 -4 C57 7 31 27 6 26 Q-31 30 -32 1Z',grad(-31,57,'#c5bdec','#978cc6','#73629c'),ink,3.6)
  ear(-27,-10+sin(t*4)*1.4,23)
  p('M-17 10 Q-12 3 8 6 Q40 -2 40 9 Q39 23 9 25 Q-16 26 -17 10Z','#fff0d3',null)
  p('M-12 -14 Q3 -9 18 -16 Q33 -22 36 -3 L30 6 Q20 1 15 5 Q7 14 -9 8 L-15 -3Z','#29203a',ink,2)
  const blink=(t%3.9)>3.76
  for(const [a,b] of [[1,-3],[23,-6]]) {
    start(a,b,1,blink?.1:1)
    oval(0,0,8.2,10.3,'#fff9de',ink,1.6)
    const glance=caught?-2:sneaking?2+sin(t*1.8)*2:4
    oval(glance,caught?-4:1,3.4,5.6,ink)
    oval(glance+1,-1,1,1.3,'white')
    if(!caught && !blink){
      p('M-9 -4 L8 -1 Q8 -13 -1 -11 Q-8 -11 -9 -4Z','#766497',ink,1.4)
    }
    end()
  }
  p('M-6 -17 L6 -15 M18 -19 L26 -22',null,ink,3)
  oval(35,2,9,7,'#ff6987',ink,2.6,-.22)
  oval(38,-.7,3,1.8,'#ffe1c7')
  if(caught)oval(14,15,5,7,ink)
  else{
    p('M0 11 Q10 20 27 10 Q18 26 5 17 Z','#ab384a',ink,1.7)
    p('M13 15 L23 12 L24 20 L15 22Z','#fffff1',ink,1.6)
    line(18,15,19,20,ink,1)
  }
  oval(-7,11,6,3,'#ff9c91')
  p('M-10 9 L-22 6 M-10 12 L-23 14 M-8 14 L-17 20',null,ink,1.4)
  if(caught || pose==='walk'){
    p('M-37 -26 Q-51 -20 -45 -14 Q-36 -10 -37 -26Z','#82eeff',ink,1.6)
  }
  end()
  if(loot){
    dish(loot,29,-28,.71)
    oval(10,-24,9,7,pink,ink,2.5,-.45)
    oval(52,-25,5,7,pink,ink,2.5,.2)
    line(14,-26,18,-27,'#bf596d',1.5)
  }else{
    for(const side of [-1,1]){
      const arm=pose==='climb'?1.9:caught?2.45:.54
      start(side*18,-38,1,1,side*arm+stride*.7)
      box(-5,-2,11,19,6,'#9984bd',ink,2.6)
      oval(0,15,7,6,pink,ink,2.5)
      end()
    }
  }
  end(); end()
}

function cat(x,y,scale,dir,t,pose='patrol'){
  const annoyed=pose==='caught', busy=pose==='busy', sleepy=pose==='sleep'
  const step=pose==='patrol'?sin(t*10):0
  start(x,y,scale*dir,scale)
  start(-22,-18,1,1,.18*sin(t*3))
  p('M0 0 C-35 4 -49 -9 -47 -29',null,ink,17)
  p('M0 0 C-35 4 -49 -9 -47 -29',null,'#ff9945',11)
  p('M-32 -5 L-30 -13 M-43 -14 L-35 -18',null,'#bd5139',5)
  end()
  shoe(-15+step*10,-2-Math.max(0,step*7),step*.32,'#47304d')
  shoe(11-step*10,-2-Math.max(0,-step*7),-step*.32,'#47304d')
  start(0,sin(t*3.4)*1.4-Math.abs(step)*2.5)
  oval(0,-36,34,28,grad(-57,47,'#60779a','#33426a'),ink,3.5)
  p('M-33 -24 Q-2 -15 32 -24',null,ink,9)
  box(6,-25,15,10,2,gold,ink,2)
  p('M-6 -55 L3 -38 L15 -53Z',milk,ink,2)
  p('M1 -48 L6 -46 L10 -34 L5 -30 L0 -33Z','#eb4144',ink,2)
  oval(-22,-32,9,9,'#ffa243',ink)
  start(0,-75,1,1,sleepy?.11:sin(t*2)*.04)
  p('M-34 -2 Q-41 -29 -35 -38 Q-31 -41 -12 -28 L15 -26 Q34 -43 37 -37 Q41 -24 35 -7 C60 28 -3 36 -31 19 Q-45 12 -34 -2Z',grad(-30,58,'#ffbb50','#ff9a43','#df6936'),ink,3.7)
  p('M-32 -29 L-30 -13 L-19 -21Z M31 -29 L31 -12 L22 -21Z','#f07568',ink,2)
  p('M-36 0 L-24 5 L-37 7 M-35 12 L-21 12 L-31 17 M34 -1 L26 3 L37 5','#c14e38',null)
  oval(7,13,25,13,'#ffe6ac')
  for(const a of [-8,21]){
    if(busy||sleepy) {
      start(a,-3)
      p('M-7 0 Q1 6 8 -2',null,ink,3)
      end()
    }else{
      oval(a,-2,9,9,'#fff2ca',ink,2)
      oval(a+3,-1,3,5,ink)
      start(a,-3,a<0?1:-1,1)
      p('M-11 -8 L10 -1 Q7 -13 -11 -8Z','#de743a',ink,2.5)
      end()
    }
  }
  p('M1 5 Q7 2 13 5 L7 10Z','#6e3740',ink,2)
  p('M7 10 Q-7 5 -20 17 Q-2 20 7 14 Q18 21 34 14 Q20 7 7 10Z','#543149',ink,1.6)
  if(busy||sleepy)oval(8,20,4,5,'#8f3642',ink,1.8)
  else line(4,20,12,19,ink,2)
  start(-2,-21,1,1,-.08)
  p('M-23 3 L-29 -13 Q-4 -32 29 -15 L25 0Z','#354772',ink,3.5)
  p('M-24 -3 L26 -7 L26 1 L-24 5Z','#ef9c3a',ink,2)
  p('M-18 4 L34 -1 Q30 11 -18 4Z','#293049')
  star(2,-9,12)
  end()
  end()
  start(26,-33,1,1,sleepy?-.38:busy?.5:annoyed?-.2:.05)
  box(-7,-7,29,14,5,'#32293f',ink)
  p('M17 -7 L33 -13 L35 12 L17 7Z','#937556')
  oval(34,0,5,12,busy?'#c7a870':'#fff9b8',ink,2)
  oval(1,3,9,8,'#ffa749',ink)
  end()
  end();end()
}
