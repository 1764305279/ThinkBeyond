// Each portrait shares a 100-unit coordinate system with its in-game sprite.
const names = ['打工蛋','葱明绝顶','辣么离谱','咕咕精','鸭力山大','锅盖侠','猪突猛进','饭桶陛下']
const colors = ['#ffbd26','#69e296','#ff594c','#8abde9','#ffdc40','#de9965','#fa8ab2','#ffad36']
function fist(x,y,s,a,fill=white) {
  at(x,y,s,a,()=>{
    path('M-11 7 Q-19 1 -14 -7 Q-14 -14 -6 -13 Q-2 -18 4 -14 Q13 -15 13 -8 Q19 -4 13 3 Q13 12 3 13 Q-6 15 -11 7Z',fill)
    path('M-13 4 Q-6 11 5 6 L12 2 Q11 12 2 12 Q-7 14 -13 4','#bf536a44',null)
    path('M-13 -6 Q-1 -8 1 -3 Q3 2 -6 2 M-6 -13 L-6 -8 M4 -13 L4 -7 M13 -8 L8 -4',null,ink,2)
  })
}
function eye(x,y,r,dx,dy,big=false) {
  oval(x,y,r,r*1.1,white,ink,2.5)
  dot(x+dx,y+dy,r*(big?.53:.29),ink)
  if(big) dot(x+dx-r*.14,y+dy-r*.26,r*.14,white)
}
function cheek(x,y,w=7) {
  oval(x,y,w,3.3,'#ff7067aa',null)
  for(const i of [-2,1,4])line(x+i-1,y+1,x+i,y-1,'#b53b48',.85)
}
function dizzy(x,y,r,hit) {
  if(!hit)return false
  for(const k of [-1,1]) at(x+k*r,y,r*.08,0,()=>{
    path('M-8 -8 L8 8 M-8 8 L8 -8',null,ink,5)
  })
  return true
}
function egg(t,hit) {
  const wave=sin(t*7)
  at(27,-19,1,wave*.12,()=>{
    path('M-4 -2 Q17 -33 41 -18 Q56 -11 64 -19 Q57 1 34 -4 Q12 -11 4 6Z','#fa393b')
    path('M5 -3 Q21 -11 38 3 L55 7 L43 11 L48 21 Q23 17 21 11 Q14 5 0 7Z','#e92c42')
    path('M8 -9 Q25 -23 39 -15',null,'#ff8865',3)
  })
  path('M-39 24 Q-57 21 -48 5 Q-60 -13 -40 -24 Q-36 -45 -16 -42 Q-1 -54 15 -41 Q37 -44 40 -25 Q57 -18 48 1 Q61 21 37 25 Q33 42 11 38 Q0 50 -17 39 Q-38 45 -39 24Z','#ffb346',ink,4)
  path('M-39 20 Q-54 19 -46 4 Q-57 -13 -38 -23 Q-35 -43 -15 -39 Q0 -51 14 -39 Q35 -42 38 -23 Q54 -16 45 1 Q58 17 35 21 Q32 37 10 34 Q-2 46 -16 34 Q-36 41 -39 20Z','#fffcf0',null)
  path('M-44 14 Q-34 19 -33 13 Q-1 32 34 7 Q42 12 47 8 Q47 18 34 19 Q30 36 10 32 Q-6 43 -16 32 Q-35 38 -37 18Z','#ffe4ad',null)
  for(const [x,y] of [[-39,-11],[36,4],[20,30],[-23,29],[-43,9],[3,35]]){
    dot(x,y,1.6,'#ffa34e'); dot(x+3,y-3,.9,'#ffbc58')
  }
  oval(-3,-1,32,30,color('#fff760','#ff9712',-25,45),ink,3.2)
  path('M-31 6 Q-17 28 7 21 Q20 18 27 5 Q22 28 -3 28 Q-25 27 -31 6','#f57519',null)
  path('M-35 -15 Q-32 -34 -7 -34 Q14 -36 31 -25 L33 -13 Q2 -23 -35 -9Z','#fa3940')
  path('M-30 -22 Q-14 -36 17 -28 Q-10 -29 -30 -17Z','#ff9974',null)
  star(0,-26,5.3,cream,null)
  if(!dizzy(-6,-5,13,hit)){
    eye(-19,-3,9,2,0);eye(7,-5,10,-3,2)
    path('M-31 -15 L-9 -7 M-4 -7 L18 -18',null,ink,5)
  }
  cheek(-27,7,5);cheek(18,5)
  path('M-19 15 Q-15 3 2 7 Q13 8 9 18 Q3 23 -6 20 Q-18 24 -19 15Z',white,ink,2.5)
  path('M-18 15 L9 13 M-10 12 L-9 17 M1 10 L2 16',null,ink,1.5)
  path('M19 -11 Q27 -6 23 -2 Q18 1 19 -11Z','#98ebff',ink,1.3)
  fist(39,19+wave*2,.82,.45)
  fist(-43,13-wave*3,1.06,-.43)
}
function onion(t,hit) {
  at(0,-23,1,sin(t*5)*.065,()=>{
    path('M-23 6 L-36 -18 Q-34 -25 -22 -24 L-12 -11 L-15 -32 Q-7 -37 2 -33 L5 -12 L14 -32 Q24 -32 29 -23 L17 -4 L33 -13 Q42 -10 41 -2 L19 14Z',color('#acfa38','#0cab5a',-28,35),ink,3.5)
    path('M-10 -30 L-7 -18 M16 -26 L11 -14 M-29 -18 L-25 -12',null,'#e0ff79',3)
  })
  path('M-23 -24 Q-18 -18 0 -26 Q16 -31 23 -19 C20 1 46 8 31 31 C20 46 -24 46 -33 27 Q-41 12 -23 -24Z',color('#a7ed67',white,-22,36),ink,4)
  path('M-30 19 Q-9 43 31 18 Q31 39 -1 39 Q-27 39 -30 19','#a4e5c9',null)
  path('M-10 39 L-13 46 M-3 40 L-2 49 M5 40 L10 45',null,ink,3)
  at(0,-1,1,-.08,()=>{
    if(!dizzy(0,-2,14,hit)){
      path('M-36 -11 H35 V-5 H31 L25 8 H7 L3 -4 H-3 L-8 8 H-26 L-32 -5 H-36Z',ink)
      path('M-24 -7 L-17 1 M-16 -7 L-13 -3 M10 -7 L17 1 M18 -7 L21 -3',null,'#92efff',3)
      shine(26,-9,10)
    }
    path('M-9 15 Q2 21 16 10 Q7 31 -9 15Z',white,ink,2.5)
  })
  cheek(-22,13);cheek(24,11)
  for(const side of [-1,1]) at(side*31,21+sin(t*6)*2,side,-side*.18,()=>{
    path('M-2 4 Q-10 -5 0 -6 L0 -15 Q5 -21 8 -7 L20 -11 Q28 -10 21 -4 L13 0 Q18 15 3 11Z',white)
    line(8,4,13,1)
  },1)
}
function chili(t,hit) {
  for(const k of [-1,1])at(26*k,12,k,0,()=>{
    path('M-5 -5 Q0 -26 14 -11 L19 -19 L26 -15 Q34 12 16 16 Q3 21 -5 12Z','#ff923e')
    path('M5 0 Q9 -8 16 -6',null,ink,2)
    fist(21,-21+sin(t*7)*2,.78,.32,'#ffae59')
  },1)
  path('M-16 -34 C23 -48 39 -14 29 13 Q22 38 -25 43 Q-38 41 -24 30 C-6 20 -48 -10 -16 -34Z',color('#ff7643','#eb1840',-24,57),ink,4)
  path('M-23 39 Q26 31 28 1 Q32 35 -23 39','#aa1648',null)
  path('M-5 -36 Q1 -40 -4 -50 Q4 -56 10 -45 L10 -36 Q21 -37 26 -24 L10 -27 L6 -20 L-5 -27 L-21 -25 Q-18 -35 -5 -36Z','#71d23e')
  path('M-19 -17 L-7 -12 M6 -14 L17 -19',null,ink,4)
  if(!dizzy(0,-3,13,hit)){eye(-11,-3,8,2,0);eye(11,-4,8,-2,2)}
  path('M-15 16 Q-15 2 0 10 Q17 2 15 16 Q14 28 0 22 Q-15 27 -15 16Z','#ff91ad')
  oval(0,16,8,3,ink,null);oval(-7,12,3,1.4,white,null)
  path('M-24 -13 Q-36 0 -26 2 Q-20 3 -24 -13','#90efff',ink,2)
  path('M21 -7 Q29 2 22 4 Q17 3 21 -7',white,ink,1.5)
}
function feet(t,fill) {
  for(const k of [-1,1]) at(k*16,31+7*k*sin(t*12),k,k*.32*cos(t*12),()=>{
    path('M-5 -9 L4 -7 L5 1 Q20 -1 17 9 Q15 14 -5 11Z',fill)
  },1)
}
function bird(t,hit,duck) {
  const base=duck?'#ffdf3c':'#8baee5'
  feet(t,'#ff9637')
  for(const k of [-1,1]) at(25*k,11,k,-k*.04-.52*sin(t*12),()=>{
    path('M-9 7 Q-3 -10 20 -16 Q34 -17 24 -5 Q33 1 19 6 Q22 14 -9 12Z',base)
  },1)
  oval(0,9,34,29,duck?'#ffb323':'#617dc7')
  oval(-1,13,26,22,duck?'#ffec79':'#e4f1ff',null)
  if(!duck)path('M-26 0 Q0 35 26 0Z','#4fc7bc')
  oval(0,-12,31,25,base)
  if(duck){
    path('M-31 -17 Q-30 -48 2 -45 Q28 -44 32 -19Z','#36bcf7')
    path('M-19 -32 Q-12 -39 2 -39',null,white,3)
    box(-36,-24,72,11,5,'#2462a1')
  }else path('M-13 -33 Q-32 -56 -4 -39 Q-13 -61 10 -35',base)
  if(!dizzy(0,-12,15,hit)){
    eye(-14,-13,duck?12:14,3,-1); eye(14,-14,14,-4,3)
    if(duck) {
      for(const k of [-1,1])dot(k*14,-14,14,'#62dfff55',ink,3)
    }
  }
  path('M-16 2 Q-1 -4 16 0 Q7 27 -2 22 Q-13 19 -16 2Z','#761d45')
  path('M-10 13 Q-6 8 4 15 Q-3 25 -10 13','#fd6d8b',null)
  path(duck?'M-9 -5 Q1 -10 10 -5 Q29 -5 21 6 Q11 11 -19 7 Q-28 -4 -9 -5Z':'M-17 0 Q-1 -18 17 1 L0 8Z','#ffa323')
  dot(-3,-3,1.3,ink);dot(4,-3,1.3,ink)
  path('M9 11 Q14 20 11 24 Q5 27 6 20Z','#80edff',ink,1.4)
}
function hamster(t,hit) {
  feet(t,'#fa997b')
  oval(0,4,39,36,'#ec9750')
  oval(0,19,35,19,'#ffe9b9',null)
  for(const k of [-1,1]){
    oval(k*24,9,16,13,'#ffdfb7',null)
    cheek(k*25,10,8)
  }
  if(!dizzy(0,-2,16,hit)){
    dot(-15,-1,4,ink);dot(15,-1,4,ink)
    path('M-22 -10 L-10 -6 M22 -10 L10 -6',null,ink,3.5)
  }
  box(-7,12,14,11,2,white);line(0,13,0,22,ink,2)
  path('M-10 10 Q-5 17 0 8 Q5 17 10 10',null,ink,2)
  oval(0,6,5,3.5,ink,null)
  at(-2,-17,1,-.08+sin(t*11)*.04,()=>{
    box(-49,-14,98,9,4,'#96bed1')
    box(-33,-27,66,27,7,color('#eefbff','#789abc',-27,27))
    box(-37,-7,74,9,4,'#cee4f4')
    path('M-22 -19 H-10 M-3 -19 H0',null,white,4)
    dot(19,-15,3,'#566882')
  })
  at(37,16,1,.45+.2*sin(8*t),()=>{
    line(0,9,0,-24,ink,8);line(0,9,0,-24,'#b5cadb',3)
    oval(0,-25,9,13,'#c2efff')
    fist(-4,4,.6,0,'#ffc48e')
  })
}
function pig(t,hit) {
  feet(t,'#a15475')
  path('M-33 -6 Q-56 -49 -34 -41 L-10 -32 M33 -6 Q56 -49 34 -41 L10 -32','#ff8096')
  oval(0,0,42,37,color('#ffbbc7','#fa6485',-28,62))
  path('M-39 -15 Q0 -33 39 -15 L33 -27 Q0 -45 -33 -27Z','#9bff4f')
  if(!dizzy(0,-5,18,hit)){
    eye(-17,-4,10,2,1);eye(17,-4,10,-2,1)
    path('M-29 -14 L-7 -8 M29 -14 L7 -8',null,ink,5)
  }
  path('M-18 17 Q-27 22 -31 10 Q-33 33 -16 27 M18 17 Q27 22 31 10 Q33 33 16 27',white)
  oval(0,14,22,15,'#ff839f')
  for(const k of [-1,1])oval(k*9,14,4.8,7,ink,null)
}
function cat(t,hit) {
  path('M-40 -15 Q-52 7 -53 34 Q0 49 53 34 Q53 -12 29 -21Z','#953ace')
  path('M-36 -17 L-33 -42 L-11 -31 H11 L33 -42 L36 -17 C61 33 24 37 0 37 C-25 37 -61 33 -36 -17Z','#ffab39')
  path('M-36 -3 Q-1 13 36 -3 Q49 32 0 35 Q-49 32 -36 -3','#fff3d5',null)
  for(const k of [-1,1]){
    poly([k*31,-34,k*31,-19,k*20,-26],'#ff7981',null)
    line(35*k,1,48*k,-5);line(35*k,6,48*k,8)
    at(46*k,4,1,k*(.35+.28*sin(t*6)),()=>{
      line(0,19,0,-15,ink,7);line(0,19,0,-15,'#dacff3',3)
      path(k===1?'M-5 -14 Q-5 -31 6 -36 L6 -12 H-4Z':'M-8 -31 V-17 Q0 -5 8 -17 V-31 M0 -31 V-14','#c1f0ff',ink,3)
      fist(0,11,.63,0,'#fff7de')
    })
  }
  if(!dizzy(0,-10,17,hit)){
    eye(-17,-9,9,2,1,true);eye(17,-9,9,-2,1,true)
    path('M-28 -21 L-10 -16 M28 -21 L10 -16',null,ink,4)
  }
  path('M-23 5 Q-12 10 0 2 Q11 10 23 5 Q17 34 -1 29 Q-19 29 -23 5Z','#641339')
  path('M-20 6 L-15 14 L-10 7 M20 6 L15 14 L10 7',white,ink,1.6)
  path('M-13 21 Q-1 12 12 21 Q-1 34 -13 21','#ff6b81',null)
  oval(0,-1,5,3,'#d15762',ink,2)
  at(0,-33,1,sin(t*4)*.1,()=>{
    path('M-17 4 L-24 -17 L-10 -10 L0 -24 L10 -10 L24 -17 L17 4Z',gold)
    box(-19,0,38,6,3,'#ffea64',ink,2)
    star(0,-5,6,'#fc3451',ink,1.5,4,.58)
  })
}
const cast=[egg,onion,chili,(t,h)=>bird(t,h,false),(t,h)=>bird(t,h,true),hamster,pig,cat]
function actor(kind,x,y,scale,angle=0,t=clock,hit=false) {
  at(x,y,scale,angle,()=>cast[kind](t,hit))
}
