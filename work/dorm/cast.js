// Local origins sit at the faces. Each character is assembled from articulated layers.
function orange(x,y,s,t) {
  layer(x,y,s,.07*sin(t*3),()=>{
    path('M-7 -28 Q-40 -37 -42 -7 C-47 39 44 42 40 -7 Q36 -37 6 -28Z',grad(-22,50,'#ffdc39','#ff9123','#ff6332'),ink,6)
    path('M-2 -25 Q-12 -45 -37 -40 Q-29 -14 -2 -25 M-1 -25 L5 -38','#7ad958',ink,5)
    oval(-19,-13,9,5,'#fff3a6',null)
    for(let i=0;i<4;i++)oval(12+i*4,12-(i%2)*6,1.6,2,'#ce591d',null)
  })
}
function capy(t,mood='play') {
  const wide=mood==='caught', shut=mood==='sleep'||t%4.3<.13
  for(const side of [-1,1])layer(105*side,-86,side,.18*side,()=>{
    oval(0,0,31,36,'#bd693b',ink,8);oval(1,2,16,20,'#733c39',null)
  },1)
  const face='M-146 9 Q-144 -95 -58 -109 Q16 -124 84 -93 Q116 -75 128 -27 C141 1 174 32 157 86 Q145 139 44 142 L-71 140 Q-171 139 -160 53Z'
  path(face,grad(-100,235,'#ffdd95','#f5ac63','#d98150'),ink,9)
  clip(face,()=>{
    path('M-155 -50 Q-125 75 -35 89 Q116 116 154 42 L173 148 H-180Z','#ae52583d',null)
    path('M-109 -73 Q-39 -123 57 -91 Q-51 -95 -109 -50Z','#fff6ba',null)
    for(const side of [-1,1])layer(side*93,-7,1,-side*.1,()=>{
      oval(2,34,29,13,'#fc7a64',null)
      for(let j=-1;j<=1;j++)line(j*10-2,37,j*10+4,30,'#b94149',3)
      if(wide) {
        oval(0,0,23,30,'white',ink,5);oval(-6,2,6,9,ink,null)
      } else {
        path('M-25 0 Q0 45 29 0Z','#b56a55',null)
        line(-24,-4,22,-6,ink,8)
        if(!shut)oval(-3,1,7,10,ink,null)
        path('M-14 13 Q0 19 13 12',null,'#8d4942',3)
        line(-12,-26,7,-29,'#7c4231',5)
      }
    })
    path('M-72 52 Q-67 12 -41 10 Q2 5 43 11 Q76 17 76 63 C80 125 -74 127 -72 52Z','#95543b',ink,6)
    path('M-57 46 Q-49 20 -13 22',null,'#bf7d54',6)
    for(const x of [-30,30])oval(x,42,7,10,ink,null)
    if(wide) oval(3,87,13,15,ink,null)
    else path('M1 69 L1 80 Q-11 86 -24 80 M1 80 Q9 85 23 79',null,ink,5)
    if(!shut)glow(0,164,172,'#81faffb8')
  })
  if(!shut)path('M131 -54 Q105 -22 129 -20 Q151 -21 131 -54Z','#8deffe',ink,4)
  orange(5,-131,1,t)
}
function phone(t,shut){
  layer(0,125,1,.035*sin(t*4),()=>{
    if(!shut)glow(0,-20,155,'#67f8ff70')
    box(-104,-37,208,88,21,'#363567',ink,8)
    box(-99,-33,198,74,18,grad(-35,75,'#a09afd','#7055d5'),'#8dfdff',4)
    box(-82,-20,45,22,10,ink,null)
    for(const x of [-70,-49])oval(x,-10,6,6,'#8bb8ff',null)
    medal(8,3,20)
    for(const side of [-1,1])layer(side*103,27,side,-.14*side,()=>{
      path('M-25 -14 Q-6 -38 17 -20 C48 1 31 68 -3 60 Q-21 56 -23 35 Q-45 31 -25 -14Z','#e29a5f',ink,7)
      path('M-31 4 L-18 5 M-31 19 L-19 20',null,'#703833',4)
    },1)
  })
}
function quilt(){
  const d='M-355 86 Q-324 14 -218 54 Q-73 143 108 88 Q224 4 327 62 Q425 93 459 260 L465 453 L-441 428Z'
  path(d,grad(55,265,'#77f7ff','#439df4','#5154bf'),ink,9)
  clip(d,()=>{
    for(let i=-6;i<7;i++)line(i*80,20,i*80-56,410,'#433ca143',35)
    for(let i=0;i<5;i++)layer(0,i*80,1,0,()=>{
      path('M-425 74 Q-249 32 -134 114 Q78 184 216 91 Q318 51 459 120',null,'#38389157',33)
      path('M-425 104 Q-249 62 -134 144 Q78 214 216 121 Q318 81 459 150',null,'#eaffff9c',5)
    })
    path('M-357 116 Q-324 38 -218 68 Q-40 177 132 90 Q265 6 357 105',null,'#caffff',13)
    path('M-324 139 Q-270 102 -218 189 M203 156 Q256 96 318 135',null,'#256ac7',9)
  })
}
function pillow(){
  path('M-231 -111 Q-259 -181 -181 -158 Q-55 -197 167 -143 Q261 -154 216 -86 Q251 35 201 87 Q244 169 119 143 L-193 154 Q-281 178 -244 96 Q-276 0 -231 -111Z',grad(-136,280,'white','#d9dfff','#908cdc'),ink,9)
  path('M-219 -121 L-183 -77 M195 -111 L164 -80 M-222 70 L-184 47',null,'#968ada',7)
}
function horn(){
  path('M-10 0 L10 53 Q19 72 31 54 L22 -1','#aab7e8',ink,6)
  box(10,-25,57,49,15,'#f43b52',ink,6)
  path('M-72 -59 L34 -21 L34 21 L-72 61Z','#fffbde',ink,7)
  path('M-71 2 L32 6 L30 18 L-68 51','#b7b8e8',null)
  oval(-69,0,25,65,'#ff4354',ink,7)
  oval(-72,0,16,48,'#851d45',ink,5)
  oval(-78,1,10,20,'#f9b269',ink,5)
  path('M-114 -43 L-134 -65 M-119 -2 L-154 -5 M-115 36 L-140 53',null,ink,13)
  path('M-114 -43 L-134 -65 M-119 -2 L-154 -5 M-115 36 L-140 53',null,yellow,6)
}
function wing(){
  path('M4 -41 Q39 -50 62 -10 C95 -4 97 77 38 80 Q-15 86 -46 46 Q-68 28 -51 9 Q-44 -19 -16 -6 Q-4 -25 15 -12 L26 -1',grad(-17,102,'#fffdeb','#ffe5b4','#f99e60'),ink,8)
  path('M-45 4 Q-29 11 -31 25 M-25 -5 Q-9 1 -11 16 M16 48 Q58 63 59 20',null,ink,5)
  path('M7 -50 Q47 -60 63 -18 L38 4 L-4 -21Z','#ff4d51',ink,5)
  line(23,-34,35,-21,'#fff296',5)
}
function rooster(t,level=0,strike=0,wind=0,dazed=false){
  const suit=['#6450cf','#298cbb','#cf3e66'][level]
  const bounce=sin(t*5)*3
  for(const side of [-1,1])layer(41*side,102+side*bounce,side,.24*side,()=>{
    box(-5,-20,16,74,7,'#f3a11e',ink,6)
    path('M-7 41 L-32 54 Q-45 70 -18 67 L18 57 L37 62 Q53 56 26 41Z','#ffa734',ink,6)
  },1)
  path('M32 33 Q75 -39 142 -56 Q166 -41 121 -9 Q195 -24 121 37 Q151 43 113 69 L67 100Z','#464088',ink,8)
  layer(-12*strike,bounce,1,-.06+.1*wind-.22*strike,()=>{
    box(-82,-22,173,149,56,suit,ink,9)
    path('M-76 8 L-25 68 L-4 48 L24 66 L65 12 M-3 56 L-4 111',null,ink,6)
    box(-72,88,154,23,8,'#352749',ink,6)
    box(-24,87,39,25,4,'#ffc138',ink,4)
    medal(42,56,17)
    layer(-101,44,.85,-.2-.22*strike,horn)
    oval(-89,71,23,21,cream,ink,5)
    layer(76-98*strike,29-54*wind,1.08,.55-1.1*wind+.7*strike,wing)
    layer(-14,-33,1,wind*.14,()=>{
      path('M-53 -53 C-112 -104 -66 -147 -36 -101 C-46 -181 18 -160 8 -97 Q52 -157 66 -112 Q74 -78 32 -53Z','#ff3b50',ink,8)
      path('M-26 -115 Q-19 -134 -11 -119 M-61 -101 L-55 -94',null,'#ff9b83',6)
      path('M-75 -17 Q-66 -82 -6 -81 Q64 -83 79 -16 L101 8 L83 12 L95 29 L74 30 C55 77 -74 82 -84 31 L-103 29 L-87 11 L-97 3Z',grad(-61,113,'#fffef4','#fff6ce','#ffc488'),ink,8)
      path('M-40 22 Q-82 86 -43 91 Q-28 90 -25 76 Q-1 105 12 75 Q23 56 -8 22Z','#f63a4b',ink,6)
      for(const side of [-1,1])layer(-17+side*36,-6,side,side*-.23,()=>{
        oval(0,0,28,28,'white',ink,5)
        if(dazed)path('M-9 -8 L9 8 M-9 8 L9 -8',null,ink,6)
        else oval(-9,2,7,10,ink,null)
        path('M-29 -22 L34 -37 L25 -18 L37 -14 L-24 -6Z',ink,null)
        line(12,27,20,25,'#f77264',6)
      },1)
      path('M-66 24 Q-23 2 14 24 Q-8 86 -55 47Z','#832740',ink,6)
      path('M-62 34 Q-33 45 2 33 Q-26 80 -62 34','#ff9325',ink,5)
      path('M-75 28 Q-33 -12 8 19 L20 29 Q-8 38 -75 28Z','#ffce32',ink,6)
      line(-41,17,-30,13,'#fff391',4)
      if(level===1){
        box(-92,-64,166,21,7,'#50e1f9',ink,5)
        bolt(-9,-57,21)
      }else if(level===2){
        path('M-63 -54 L-82 -108 L-30 -86 L-10 -128 L16 -86 L64 -110 L48 -53Z','#ffd341',ink,6)
        medal(-8,-81,16)
      }
    })
  })
}
