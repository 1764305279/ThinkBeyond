// Original cut-paper characters. Their poses are independent of the collision shapes.
function orange() {
  oval(0,0,13,11,'#ff951b',ink,3)
  path('M-11 2 Q0 10 12 -1 Q9 11 1 10Q-8 11 -11 2','#f56a19')
  oval(-5,-4,4,2,'#ffec85',null,0,-0.4)
  stroke('M1 -10L-1 -14',ink,2.3)
  path('M1 -10 Q8 -22 18 -15Q15 -7 1 -10','#8edd40',ink,2.5)
}
function scarf(t) {
  at(-30,12,Math.sin(t*8)*0.16,1,()=>{
    path('M4 -4Q-16 -19 -38 -12 L-29 -5L-37 3Q-18 -1 -7 8Z','#fc4239',ink,3)
    path('M-5 0 Q-20 -3 -24 16L-12 12L-8 21L3 3Z','#e92d38',ink,3)
    stroke('M-6 0Q-15 -8 -26 -8','#ff9461',2)
  })
}
function capy(t,fly,blink) {
  scarf(t)
  for(const x of [-19,18]) oval(x,28,10,6,'#8b4c32',ink,3)
  path('M-34 -1C-44 10 -37 28 -22 30Q6 36 24 29Q37 25 30 6Z','#c6753c',ink,3.6)
  oval(0,19,22,11,'#ffd995')
  path('M-36 -2Q-6 8 32 1V15Q4 24 -33 12Z','#fa4936',ink,3)
  stroke('M-24 8Q-4 16 24 11','#ff9a5d',2)
  for(const x of [-24,14]){
    at(x,-29,x<0?-0.58:0.45,1,()=>{
      oval(0,-2,8,9,'#ad602d',ink,3.2)
      oval(0,-2,4,5,'#654032')
    })
  }
  path('M-36 -12Q-34 -35 -9 -35Q18 -36 27 -24Q32 -18 36 -5C47 15 18 17 -2 15C-27 15 -42 9 -36 -12Z','#e5a155',ink,3.6)
  path('M-35 -11Q-27 10 7 10L27 8Q17 16 -10 13Q-39 12 -35 -11','#c47a42')
  stroke('M-28 -18Q-23 -28 -12 -28','#ffd285',4)
  oval(24,-3,19,15,'#9a583a',ink,3)
  oval(22,1,15,10,'#bd7548')
  oval(31,-10,10,6,'#362731',ink,1.6,0.13)
  oval(29,-12,4,1.8,'#88544a')
  if(fly){
    oval(21,5,7,8,'#54233a',ink,2.4)
    oval(21,8,4,3,'#ff7e70')
    box(18,-1,6,5,1,white,ink,1.5)
  }else{
    box(20,4,8,6,1,white,ink,1.9)
    stroke('M14 2Q19 6 24 3Q28 6 34 3',ink,2.6)
  }
  if(fly&&!blink){
    oval(-4,-11,8,9,white,ink,2.5)
    oval(-1,-10,2.7,3.6,ink)
  }else{
    stroke('M-13 -10L1 -10',ink,3.8)
    if(!blink)oval(-4,-8,3.2,2.8,ink)
  }
  stroke('M-13 -20L-6 -18',ink,2.8)
  oval(-16,-2,7,3,'#ff8460')
  stroke('M-27 -5L-25 -8 M-22 -5L-20 -8','#b3693d',1.8)
  oval(-24,20,8,6,'#dc8948',ink,2.9,fly?-0.9:0.3)
  oval(26,20,7,6,'#dc8948',ink,2.7)
  at(-5,-43,Math.sin(3*t)*0.09,1,orange)
}
function frog(t,fly,blink) {
  for(const x of [-21,20]) oval(x,26,14,8,'#60b83f',ink,3.6)
  path('M-34 -9C-38 22 -31 30 3 31Q37 33 33 -5Z','#74d64b',ink,3.4)
  oval(1,19,21,11,'#ffef9c')
  path('M-34 -13Q-25 -39 6 -33 Q33 -32 35 -10L39 2 Q36 18 4 17C-26 17 -46 10 -34 -13Z','#9be650',ink,3.6)
  oval(3,6,27,9,'#fff5b0')
  for(const x of [-15,18]) {
    oval(x,-22,17,18,'#8adb47',ink,3.2)
    oval(x,-22,13,13,white,ink,2.4)
    if(blink) stroke('M'+(x-9)+' -22h17',ink,3)
    else oval(x+(x<0?7:1),-22+(x>0?3:-3),3.6,4.4,ink)
    oval(x*1.62,-2,6,3.4,'#ff997c')
  }
  if(fly)path('M-22 2Q3 8 23 0Q2 27 -22 2','#ef6256',ink,2.8)
  else stroke('M-20 3L-6 5L2 2L10 5L23 3',ink,3)
  stroke('M10 4Q12 14 20 10','#fd7073',5)
  at(-13,-38,Math.sin(t*5)*0.12-0.3,1,()=>{
    path('M-21 1 Q-17 -9 -7 -8Q-4 -15 6 -7L20 -10L16 -4L21 0Q10 4 -1 1Q-9 -3 -21 1Z','#ffe521',ink,2.8)
    stroke('M-2 -8L-3 -14',ink,3)
  })
  for(const x of [-23,24]) oval(x,22,6.8,7,'#98e25b',ink,2.8)
}
function puff(t,fly,blink) {
  at(-33,2,0.18*Math.sin(t*9),1,()=>{
    path('M7 1Q-23 -20 -17 0Q-24 23 7 4Z','#fa6458',ink,3.5)
    stroke('M0 1L-12 -4M0 2L-10 7','#ffb867',3)
  })
  for(let i=0;i<9;i++)at(0,0,i*TAU/9,1,()=>path('M-9 -31L-1 -43Q2 -44 9 -29','#ffbe52',ink,3.2))
  oval(0,0,35,34,'#ff8184',ink,3.6)
  oval(2,11,29,21,'#ffecbd')
  oval(-16,-22,9,4,'#ffb7ad',null,0,-0.35)
  for(const x of [-10,18]){
    oval(x,-7,10,12,white,ink,2.6)
    if(blink)stroke('M'+(x-6)+' -5h12',ink,3)
    else oval(x+3,-5,3.2,5,ink)
    stroke('M'+(x-10)+' '+(x<0?-23:-16)+'l19 '+(x<0?7:-7),ink,3.5)
    oval(x<0?-20:27,7,6,4,'#ff7d75')
  }
  oval(7,8,11,fly?10:7,'#fc5756',ink,2.5)
  oval(7,8,5,fly?6:2,'#682336')
  oval(-28,15,10,6,'#ff9b53',ink,2.5,-0.4)
  for(const x of [-8,1,10])oval(x,23-Math.abs(x)*0.3,1.8,2.6,'#e79e65')
}
function shades() {
  path('M-23 -8L21 -8L20 -4L18 -4Q16 10 3 2L-1 -4L-4 -4Q-10 11 -21 1L-22 -4Z',ink,ink,2.5)
  stroke('M-17 -1L-12 -5 M-11 -1L-7 -5 M5 -1L10 -5','#7799ba',2)
}
function chip(x,y,r) {
  at(x,y,r,1,()=>{
    box(-3,-13,6,26,1,'#ffb319','#703817',1.7)
    stroke('M-1 -10V10','#fff26d',2)
  })
}
function gull(t,variant,blink,panic) {
  for (const x of [-13,9]) oval(x,23,8,4,'#ff8c29',ink,2.8)
  path('M10 3Q22 11 34 6Q30 22 10 22Z','#becfea',ink,3)
  path('M-25 -6 C-25 -32 11 -32 18 -16Q21 -12 24 -2C35 30 -22 34 -25 11Z',white,ink,3.2)
  path('M-18 15Q5 23 22 7Q22 19 10 21Q-10 26 -18 15','#c8dcec')
  at(15,6,Math.cos(t*5)*0.22-(panic?1.4:0.05),1,()=>{
    path('M-6 0Q1 -11 11 -1L19 5Q7 17 -3 11Z','#c5d5e5',ink,2.5)
    path('M6 9L16 5L11 1Q9 4 4 5',ink)
  })
  path('M-19 -19Q-27 -30 -11 -24Q-18 -34 -5 -28Q1 -26 6 -20',white,ink,2.6)
  if(variant===0 && !panic){
    at(1,-24,0.24,0.86,()=>{
      path('M-15 4L-21 -16L-6 -9 L-1 -22L7 -10L18 -17L13 4Z','#ffcb22',ink,3.4)
      stroke('M-12 -1H9','#fff58b',2.5)
      oval(-1,-6,3,4,'#fe4f32',ink,1.5)
    })
  }else if(variant===2 && !panic){
    path('M-23 -14L-39 -18L-25 -23Q-23 -32 -5 -31Q10 -31 15 -17L-1 -18Z','#ff4a44',ink,2.5)
    stroke('M-18 -22L-12 -26','#ffb08c',2.5)
  }
  if (!panic && variant!==2) at(-4,-2,-0.07,1,shades)
  else {
    for(const x of [-17,0]){
      if(blink)stroke('M'+(x-4)+' -7h10',ink,3)
      else {
        oval(x,-8,6.5,8,white,ink,2.3)
        oval(x+(x> -1?1:-2),-7,2.1,3.2,ink)
      }
    }
  }
  oval(3,3,5,2.8,'#ffada0')
  path('M-11 3Q-13 19 -27 10L-32 5Z','#ff801e',ink,2.3)
  if(!panic){chip(-31,12,0.92);chip(-29,14,0.35)}
  path('M-14 0Q-24 -6 -37 6Q-18 11 -11 3Z','#ffbf22',ink,2.5)
  stroke('M-27 3L-23 2','#fff784',2)
}
function actor(kind,x,y,s,t,rot=0,flying=false,variant=0) {
  at(x,y,rot,s,()=>{
    const blink=(t+variant*0.67)%3.9<0.12
    if(!flying)c.scale(1,1+0.026*Math.sin(t*4+x))
    if(kind==='gull')gull(t,variant,blink,flying)
    if(kind==='capy')capy(t,flying,blink)
    if(kind==='frog')frog(t,flying,blink)
    if(kind==='puff')puff(t,flying,blink)
  })
}

function plank(w,h,crate) {
  const dark='#592d22',mid='#ab5123',light='#ffc458'
  const x=-w/2, y=-h/2
  box(x,y,w,h,4,gradient(y,h,'#ffd575','#e98d32','#bb5923'),dark,3.5)
  box(x+3,y+2,w-6,4,2,'#ffdf95')
  box(x+3,-y-6,w-6,4,2,'#a7502699')
  if(crate){
    box(x+9,y+9,w-18,h-18,1,'#bd662d',dark,2)
    for(let i=0;i<3;i++){
      const u=x+10+i*18
      box(u,y+11,17,h-23,1,i%2?'#d77929':'#e89031',mid,1)
      stroke('M'+(u+4)+' -21v29m8 -13v24','#b65629',2)
    }
    for(const sign of [-1,1])at(0,0,sign*0.785,1,()=>{
      box(-42,-6,84,12,2,light,'#773816',2.2)
      stroke('M-39 -3H39','#ffe597',2)
      stroke('M-38 3H9M24 3H38','#db822b',1.8)
    })
  }else{
    stroke('M'+(x+22)+' -4q38 6 75 0t55 1M'+(-x-52)+' 5h37M'+(x+57)+' 5h-39','#ba6026',2)
    oval(6,1,11,4,'#c06323')
    oval(6,1,7,2,'#ffb958')
  }
  for(const side of [-1,1])for(const v of crate?[-1,1]:[0]){
    const a=side*(w/2-7),b=v*(h/2-7)
    oval(a,b,3.2,3.2,'#697183',dark,1.6)
    oval(a-1,b-1,1.45,1.25,'#fff6cc')
  }
}
function obstacle(b) {
  const w=b.w,h=b.h,x=-w/2,y=-h/2
  at(b.p.x,b.p.y,b.angle,1,()=>{
    if(b.kind==='wood'){
      if(w<h)at(0,0,Math.PI/2,1,()=>plank(h,w,false))
      else plank(w,h,w===h)
    }else if(b.kind==='stone'){
      box(x,y,w,h,5,gradient(y,h,'#8fa5b7','#576479'),'#313047',3.6)
      const rows=Math.ceil(h/51),cols=Math.ceil(w/92)
      for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
        const u=x+i*w/cols,l=y+j*h/rows
        box(u+1,l+1,w/cols-2,h/rows-2,5,'#788aa1','#404658',2)
        box(u+4,l+3,w/cols-8,6,3,'#b8cdd1')
        stroke('M'+(u+9)+' '+(l+9)+'l7 9l-3 4l7 6','#52657d',2)
        oval(u+w/cols-12,l+h/rows-12,5,3,'#576782')
      }
      stroke('M-15 -11L0 -16L15 -11L13 4L0 15L-13 4Z','#c3d4e2',3)
    }else if(b.kind==='ice'){
      box(x,y,w,h,7,'#15c0e8','#234264',3.5)
      box(x+5,y+4,w-10,h-11,6,gradient(y,h,'#99ffff','#4daee2'),'#d6fffc',2)
      path('M-31 0L0 -31H11L-31 11Z M-28 28L29 -29L31 -15L-12 29Z','#ffffffaa')
      sparkle(-19,-18,8,white)
    }else if(b.kind==='boom'){
      box(x,y,w,h,6,'#bc2633',ink,3.5)
      box(-34,-33,68,58,3,gradient(-32,55,'#ff9567','#ff4a2c','#ec3035'))
      for(const k of [-26,26]){
        box(-38,k-5,76,10,3,'#803b3c',ink,2.4)
        box(-35,k-3,70,3,1,'#dc9463')
        for(const z of [-29,29])oval(z,k,2.3,2.3,white)
      }
      at(0,0,-0.11,1,()=>{
        path('M-30 3L-22 -3L-27 -18L-11 -14L0 -21L9 -11L27 -17L23 -4L32 5L19 8L18 19L1 14L-14 20L-19 10Z','#ffe546',ink,2.5)
        label('爆',0,-1,24,ink)
      })
    }
  })
}

function sling(near, t) {
  at(236,423,0,1,()=>{
    if(!near){
      path('M-23 166L-15 78L-54 2Q-56 -12 -30 -12Q-25 -11 -24 -5L-1 42Q7 52 21 57L18 167Z','#aa502b',ink,5)
      path('M-14 162L-8 74L-49 4L-29 -5L-4 55L9 63L5 162Z','#e88a3a')
      stroke('M-13 152L-7 77M-41 10L-14 61','#ffc15a',5)
      stroke('M-6 114L-2 99L-1 135L4 145M-22 33L-11 58','#a14d25',2.6)
      oval(-40,-6,14,7,'#ffcb69',ink,3,-0.34)
      for(let i=0;i<3;i++)box(-20,111+i*9,42,9,4,'#ffcb5c','#6a3722',2)
    }else{
      path('M-15 80Q-10 47 10 36L24 -6Q25 -14 46 -7Q54 -4 51 3L35 52Q27 65 18 83','#b75b2f',ink,4.5)
      path('M-9 76Q-6 55 15 39L29 -2L43 5L26 49L7 72Z','#f0963b')
      stroke('M-6 67L15 43L26 13','#ffce67',4)
      oval(38,-4,14,7,'#ffd575',ink,3,0.32)
      at(2,79,Math.sin(t*6)*0.06,1,()=>{
        path('M13 0Q30 12 60 7L53 18L66 26Q34 32 1 11Z','#e74336',ink,3)
        stroke('M19 9Q37 19 49 16','#ff9358',3)
        box(-21,-3,44,17,5,'#ff643e',ink,3)
        stroke('M-14 1H14','#ffb37b',3)
      })
    }
  })
}
function band(near,x,y) {
  const u=near?273:198
  const line='M'+u+' 429L'+x+' '+(y+6)
  stroke(line,ink,13)
  stroke(line,'#67364a',8)
  stroke(line,'#ad6370',2)
  at(u,430,near?0.39:-0.39,1,()=>{
    for(let i=0;i<3;i++)box(-16,i*5-5,32,6,3,'#ffd468','#522d29',1.8)
  })
}
