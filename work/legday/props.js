// Gameplay props have solid dark silhouettes over the faded shopfronts.
function flame(x,y,s,t) {
  at(x,y,s,0,s*(.93+sin(14*t+x)*.15))
  path('M-12 0 Q-25 -15 -15 -36 L-8 -29 Q-2 -39 -5 -56 Q10 -47 9 -25 L16 -33 Q27 -8 13 0Z','#ff4620',2.8,'#8a2032')
  path('M-7 0 Q-14 -10 -3 -29 L2 -16 L9 -23 Q15 -8 9 0Z','#ffe32a')
  end()
}
function grill(t) {
  ellipse(0,0,44,6,'#55233765')
  line('M-22 -22 L-26 -4 M22 -22 L26 -4',ink,8)
  for(let i=0;i<3;i++)flame(i*19-19,-32,.53,t+i)
  line('M-31 -62 L15 -28 M31 -62 L-15 -28',ink,5)
  for(const dir of [-1,1]){
    at(0,-41,1,dir*.68)
    box(-7,-19,14,15,4,'#e97825',3)
    box(-7,-6,14,14,3,'#ffb622',3)
    end()
  }
  path('M-35 -33 H35 Q33 -10 19 -10 H-19 Q-34 -10 -35 -33Z','#de3635',4)
  box(-39,-39,78,10,4,'#827987',4)
  for(let i=-2;i<=2;i++)ellipse(i*10,-20,3,4,'#ffe55a')
}
function steamer(t) {
  ellipse(0,0,43,6,'#55233765')
  for(let i=0;i<3;i++){
    const m=(t*.96+i/3)%1
    c.globalAlpha=1-m
    ellipse(sin(i*13+t)*23,-145-m*45,6+m*12,9+m*14,'white')
  }
  c.globalAlpha=1
  box(-10,-144,20,10,5,'#f89d29',3)
  for(let i=0;i<4;i++){
    at(sin(i*5)*3,-i*33,1,.04*cos(i*12))
    box(-35,-33,70,32,6,'#eb7822',4)
    rect(-31,-27,62,17,'#ffbc47')
    line('M-31 -12 H31 M-18 -25 V-18 M-12 -25 V-18 M24 -24 V-14','#b65923',2)
    box(-39,-36,78,8,3,'#ffe077',3)
    end()
  }
  at(0,-68)
  ellipse(0,0,23,23,red,4)
  line('M-11 0 L0 -10 L11 0 M-11 10 L0 0 L11 10','#fff',5)
  end()
}
function billboard(t) {
  // The open bottom edge is exactly 43 px above the ground.
  for(const x of [-45,45]){
    box(x-5,-344,10,188,4,'#db5342',4)
    for(let i=0;i<10;i++)rect(x-4,-334+i*18,8,6,'#ffe169')
  }
  box(-64,-182,128,136,9,'#aa1632',5)
  box(-58,-175,116,120,4,red,3,'#ffe695')
  label('烤 鸡',0,-135,33,'#fff6ad',4,'#8f1931')
  for(const y of [-165,-66])for(let x=-45;x<48;x+=18)ellipse(x,y,3,3,'#fff9bd')
  at(0,-106+sin(t*5)*3)
  line('M-22 -3 L0 12 L22 -3 M-22 10 L0 25 L22 10','#fff6b0',8)
  end()
  box(-68,-54,136,11,4,'#ffe435',4)
  for(let i=-57;i<64;i+=25)line('M'+i+' -52 l-6 7',ink,7)
}
function powerup(x,y,shield,t) {
  const color=shield?'#04c9fc':'#ab49ff'
  at(x,y+sin(t*5)*3,1,.14*sin(t*6))
  ellipse(0,0,22,22,color,3.6)
  ellipse(0,0,18.5,18.5,null,2.5,milk)
  if(shield) {
    path('M0 -14 L13 -8 Q11 10 0 14 Q-11 10 -13 -8Z','#f7fcff',3)
    path('M0 -9 L8 -5 Q7 3 0 9Z','#22b7e5')
  } else {
    line('M-8 -10 V3 A8 8 0 0 0 8 3 V-10',ink,12)
    line('M-8 -10 V3 A8 8 0 0 0 8 3 V-10',red,7)
    line('M-8 -10 V-6 M8 -10 V-6',milk,7)
  }
  sparkle(14,-16,9)
  end()
}
function road(s,t) {
  const {w,h,hero,ground}=layout
  let left=0
  for(const o of s.objects){
    if(o.kind!=='gap')continue
    const x=hero+o.x
    if(x-o.half>w || x+o.half<0)continue
    pavement(left,x-o.half,ground,h,s.distance)
    left=x+o.half
    for(let j=14;j<o.half*2-8;j+=25)flame(x-o.half+j,ground+56,.65,t+j)
    for(const side of [-1,1]){
      at(x+side*o.half,ground,side,0,1)
      box(0,0,22,68,1,'#ffcf26',3)
      line('M3 23 L17 9 M3 43 L17 29 M3 63 L17 49',ink,8)
      end()
    }
  }
  pavement(left,w,ground,h,s.distance)
  for(const o of s.objects) {
    if(!o.half||o.kind==='gap'||o.x+hero < -80||o.x+hero>w+90)continue
    if(o.passed&&o.x>-o.half-14)continue
    at(hero+o.x,ground)
    if(o.kind==='grill')grill(t)
    else if(o.kind==='stack')steamer(t)
    else billboard(t)
    end()
  }
  for(const o of s.objects) {
    if(o.half||o.x+hero < -28||o.x+hero>w+28)continue
    const x=o.x+hero,y=ground-o.y
    if(o.kind==='egg') {
      const a=t*5+o.id
      egg(x,y+2*sin(a),.84+.045*cos(a),sin(a)*.15)
      if(sin(a)>.76)sparkle(x-9,y-10,(sin(a)-.76)*34)
    } else powerup(x,y,o.kind==='shield',t)
  }
}
