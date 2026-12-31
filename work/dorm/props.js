function slipper(){
  path('M-22 43 Q-48 26 -39 -2 Q-40 -61 0 -64 Q44 -66 43 -12 L34 35 Q32 64 4 64 Q-18 64 -22 43Z','#bf4268',ink,7)
  path('M-29 36 Q-48 15 -36 -21 Q-24 -77 19 -60 Q58 -39 24 35 Q-4 68 -29 36Z','#ff9ac4',ink,5)
  path('M-40 -23 Q-12 -56 42 -29 L39 5 Q0 -15 -41 11Z',grad(-36,42,'#fff2ed','#fa5e94'),ink,5)
  medal(2,-22,14)
  for(const x of [-11,1,13])oval(x,21,3,3,'#e35886',null)
}
function soda(){
  box(-31,-42,62,86,13,grad(-34,80,'#74fbff','#15c6f7','#4962d9'),ink,7)
  path('M-27 -2 L28 -23 L30 10 L-27 30Z','white',null)
  for(const y of [-43,42])box(-28,y-5,56,10,5,cream,ink,4)
  path('M8 -51 L18 -72 L41 -72',null,ink,10)
  path('M8 -51 L18 -72 L41 -72',null,'#ff577c',4)
  for(let i=0;i<3;i++)layer(0,3,1,i*pi/3,()=>line(-15,0,15,0,'#198ae5',5))
  for(const x of [-24,-10,15])oval(x,-20+x*.25,3,3,'#ddffff',null)
}
function battery(){
  box(-20,-61,40,19,7,'#a4aff8',ink,6)
  box(-39,-48,78,98,14,'#21a69e',ink,7)
  box(-39,-48,70,84,12,grad(-48,82,'#e9ff8c','#23efae'),ink,5)
  path('M-2 -37 L17 -37 L6 -11 L21 -11 L-12 28 L-6 0 L-22 0Z',yellow,ink,5)
  line(-29,-34,-29,-22,'white',5)
}
function keys(){
  box(-51,-27,102,71,10,'#8255cd',ink,7)
  box(-51,-36,102,61,10,'#f4ddff',ink,6)
  for(let i=0;i<4;i++)for(let j=0;j<2;j++)
    box(i*22-41,j*16-26,16,12,3,i===3?'#fb6085':'#ba9cf3',ink,3)
  box(-27,8,57,10,4,'#ffda3b',ink,3)
}
function tape(){
  path('M-43 5 L45 5 L65 45 L4 51Z','#ffbd32',ink,6)
  oval(0,-6,47,44,'#f59022',ink,6)
  oval(-7,-9,42,41,'#ffe871',ink,5)
  oval(-7,-9,20,20,'#8367a9',ink,6)
  line(32,28,42,42,'#fff39e',5)
  star(-33,-33,12,'#fffdef')
}
function mask(){
  path('M-51 -29 Q-45 -59 -2 -36 Q39 -58 51 -21 Q64 26 29 31 Q6 36 0 14 Q-26 49 -44 24Z','#9a80f7',ink,6)
  path('M-37 -7 Q-26 7 -14 -8 M9 -8 Q22 7 35 -7',null,ink,7)
  label('Z',37,-37,34,'white',ink,5)
}
const icons=[slipper,soda,battery,keys,tape,mask]
const items=['拖鞋炮','冰可乐','充电宝','键盘炮']
const colors=['#ff8eb3','#66e6ff','#66e5b2','#c691ff']
const usage=['持续输出','减慢攻速','每秒产电','高速连射']
function tower(item,level,kick,t){
  const c=colors[item]
  oval(0,37,59,16,'#21153270',null)
  box(-50,8,100,37,14,'#555387',ink,6)
  box(-48,1,96,28,12,c,ink,5)
  for(let i=0;i<level;i++)oval((i-(level-1)/2)*14,13,4,4,'#fff7a6',ink,2)
  layer(-kick*10,-28+sin(t*4)*2,1,-kick*.24,()=>{
    if(item!==2){
      box(4,-14,56,30,10,'#7171a1',ink,5)
      box(45,-20,15,41,5,c,ink,4)
      if(kick>.4)star(67,0,16)
    }else glow(0,0,70,'#51ffca87')
    layer(-7,0,item===0?.62:.78,item===2?0:.18,icons[item])
  })
}
function bed(t,mood,level){
  oval(0,114,126,24,'#260f3f55',null)
  for(const x of [-110,90])box(x,66,20,62,7,'#bb6b55',ink,5)
  box(-127,-71,254,177,23,'#ad604a',ink,7)
  box(-118,-65,236,143,21,grad(-65,140,'#ffbd69','#e58251'),ink,4)
  for(const x of [-124,124])oval(x,-69,12,13,'#ffbe48',ink,5)
  box(-129,25,258,64,19,'#e8e3ff',ink,5)
  layer(0,-11,.51,-.06,pillow)
  const breath=sin(t*3.1)
  layer(-5,-28+breath*3,.48,-.11,()=>capy(t,mood))
  const blanket=new Path2D()
  blanket.roundRect(-130,5,260,89,19)
  clip(blanket,()=>layer(-12,-20,.37,0,quilt))
  if(mood==='play')layer(-5,-28+breath*3,.48,-.11,()=>phone(t))
  box(-134,72,268,37,11,'#e68b50',ink,6)
  line(-120,80,120,80,'#ffcf79',5)
  for(let i=0;i<level;i++)medal((i-(level-1)/2)*23,91,10)
  for(let i=0;i<2;i++){
    const a=(t*.56+i*.5)%1
    g.save();g.globalAlpha=sin(a*pi);label('Z',80+20*a,-79-51*a,21+a*10,cream,ink,4);g.restore()
  }
}
function door(level,hp,guard){
  const wood=['#eda55e','#eb7f45','#52b9e9','#856ee3','#ffe468','#6effbb'][level-1]
  box(-74,-136,148,282,10,'#493661',ink,7)
  box(-63,-123,126,265,7,grad(-121,260,'#fff0ae',wood,wood),ink,6)
  for(const x of [-33,0,33])line(x,-118,x,134,'#612d584d',3)
  for(const y of [-104,104]){
    box(-67,y-14,134,28,6,'#716686',ink,5)
    for(const x of [-53,53])oval(x,y,5,5,'#fff2d7',ink,3)
  }
  for(const y of [-53,52])layer(0,y,1,.14,()=>{
    box(-58,-14,116,28,6,level<3?'#ffc07d':'#c6dbfa',ink,5)
    for(const x of [-45,45])oval(x,0,4,4,ink,null)
  })
  oval(36,0,14,14,yellow,ink,4)
  path('M-9 -10 A11 11 0 1 0 -23 2 L-26 17 L-5 17 L-10 3 Q-3 -2 -9 -10Z',ink,null)
  if(hp<.65)path('M-60 -86 L-25 -59 L-39 -38 L-6 -20 M-25 -59 L-13 -70',null,ink,6)
  if(hp<.33)path('M58 34 L18 62 L41 79 L16 93 M19 62 L5 51',null,ink,7)
  if(guard){
    glow(0,0,178,'#72f9ffb0')
    path('M0 -79 L75 -56 Q77 46 0 86 Q-77 46 -75 -56Z','#3668efbb','#98ffef',8)
    mask()
  }
}
