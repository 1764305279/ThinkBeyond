// Cache the many tiny windows and roof tiles. The playfield stays high contrast.
function lantern(x,y,s) {
  group(x,y,0,s)
  glow(0,0,73,'#ff95428a')
  rect(-12,-33,24,10,3,'#46233b',ink,3)
  rect(-11,25,22,8,3,'#ed8b34',ink,3)
  line(0,32,0,50,'#ff8b31',4)
  line(-4,37,-5,48,'#ed4139',3);line(4,37,5,48,'#ed4139',3)
  oval(0,0,28,27,grad(-27,54,'#f9413a','#ff922b','#e22a38'),ink,3)
  for(const n of [-1,1]) oval(0,0,n===1?18:9,26,null,'#bd232977',1.5)
  line(-12,-24,12,-24,'#ffca45',3);line(-12,24,12,24,'#ffca45',3)
  oval(-15,-11,4,7,'#ffe87f',null,0,.5)
  end()
}
function house(x,y,w,n,c,roof,lights,seed) {
  group(x,y)
  const rows=Math.ceil(560/w*3)
  rect(-w/2,0,w,540,0,c)
  for(let k=0;k<Math.min(rows,n);k++){
    const v=k*w*.38
    for(let j=-3;j<=3;j++){
      const bright=sin(seed+j*3.9+k*9.7)
      rect(w*j/8-w*.044,v+w*.075,w*.088,w*.16,1,bright>.1?lights:roof)
      if(bright>.1) rect(w*j/8-w*.044,v+w*.155,w*.088,w*.014,0,c)
    }
    if(!k||n>2){
      group(0,v,0,w/100)
      path('M-68 -17 Q-49 -8 -28 -28 L28 -28 Q50 -8 68 -17 L56 -3 Q36 3 -56 -3Z',roof)
      stroke('M-68 -17 Q-48 -7 -28 -28 H28 Q48 -7 68 -17',c,4)
      stroke('M-62 -9 Q-30 -5 62 -9',lights,1.5)
      if(!k) {
        rect(-3,-43,6,16,2,roof)
        dot(0,-44,4,lights)
      }
      end()
    }
  }
  end()
}
function town(level) {
  const cover=!level
  const seed=level||3
  const palettes=[
    ['#25215b','#416bd0','#f5848a','#ffc25b'],
    ['#1c174f','#4551a5','#bc6da6','#f89c70'],
    ['#181946','#125999','#3197af','#e2ae88'],
    ['#210e45','#67276e','#cd4a71','#ffae4c']
  ]
  const sky=palettes[cover?0:1+(seed-1)%3]
  rect(0,0,960,540,0,grad(0,435,...sky))
  const mx=cover?480:[742,293,480,224,754,464][level-1], my=cover?189:192
  glow(mx,my,265,'#fff58751')
  if(cover) {
    group(mx,my)
    for(let i=0;i<27;i++) {
      ctx.rotate(tau/27)
      path('M0 0 L-30 -462 L32 -520Z','#ffdfa11a')
    }
    end()
  }
  for(let i=0;i<93;i++) {
    const x=(i*313)%960,y=(i*i*19+127*i)%270
    if(i%8) dot(x,y,.45+i%3*.4,'#fff6e3bb')
    else sparkle(x,y,4,6,'#ffeb95')
  }
  const r=cover?148:68
  dot(mx,my,r,grad(my-r,r*2,'#fffbd3','#ffbf64'))
  dot(mx,my,r+6,null,'#fffbd355',2)
  for (let i=0;i<10;i++) {
    const x=(i*373+seed*68)%1124-80, y=80+(i*29)%185
    group(x,y,0,.52+i%4*.23)
    path('M-95 0 Q-95 -6 -77 -6 H-42 Q-28 -43 3 -15 Q31 -26 41 -8 H69 Q87 -7 87 0Z',cover?'#ffdec283':'#fee9eb41')
    rect(16,5,97,4,2,'#fff0d56e')
    end()
  }
  for(let i=0;i<16;i++){
    const x=i*71, y=314+36*sin(i*2.5+seed)
    path('M'+(x-189)+' 441 Q'+x+' '+(y-159)+' '+(x+172)+' 441Z',i%2?'#63478096':'#4b448688')
  }
  for(let j=0;j<2;j++) {
    let x=-20
    for(let i=0;i<25 && x<1060;i++){
      const w=48+(i*29+j*13)%63
      const y=298+74*j+sin(i*2+seed)*36-Math.abs(x-480)*.085
      house(x,y,w,1+i%4,j?'#4b305b':'#664378',j?'#292455':'#3e336b',j?'#ff9361':'#ffb169',i)
      x+=w-7
    }
  }
  for(const side of [1,-1]){
    group(side===1?0:960,0,0,side,1)
    house(26,240,110,5,'#442048','#231a3f','#ff873f',side)
    house(125,376,133,4,'#3a2143','#201936','#ffc061',side+4)
    house(17,390,148,3,'#642535','#251631','#ff9347',side+1)
    stroke('M-20 112 Q124 198 412 -38',ink,3)
    for(const [x,y,s] of [[48,132,1],[127,116,.69],[203,84,.51],[266,45,.4],[312,14,.3]]){
      line(x,y-6,x,y+19,ink,2)
      lantern(x,y+24*s+14,s)
    }
    end()
  }
  if(!cover) rect(0,0,960,540,0,grad(0,540,'#120e3c88','#25184452','#24173fab'))
}
let backdrop, backgroundKey
function background(level) {
  if (backgroundKey!==level || backdrop.width!==canvas.width) {
    backdrop=document.createElement('canvas')
    backdrop.width=canvas.width;backdrop.height=canvas.height
    ctx=backdrop.getContext('2d')
    ctx.scale(canvas.width/960,canvas.height/540)
    ctx.lineCap=ctx.lineJoin='round'
    town(level)
    if (!level) pot()
    backgroundKey=level
    ctx=screen
  }
  ctx.drawImage(backdrop,0,0,960,540)
}
function mushroom(x,y,s,r) {
  group(x,y,r,s)
  path('M-8 0 L-9 22 Q1 27 10 20 L6 1Z',paper,ink,3)
  path('M-25 1 C-23 -36 23 -34 25 1 Q22 13 -25 1Z','#b65739',ink,3.5)
  path('M-10 -19 L0 -15 L13 -18 L5 -11 L15 -5 L0 -8 L-15 -4 L-6 -11Z','#ffdea1')
  end()
}
function scallion(x,y,r,s=1) {
  group(x,y,r,s)
  rect(-10,-5,20,14,5,'#339e50',ink,2.7)
  oval(0,-5,10,6,'#b2ed4c',ink,2.3)
  oval(0,-5,5,2.6,'#398744')
  end()
}
function splash(side) {
  group(side?960:0,0,0,side?-1:1,1)
  const soup=side?'#26c9ff':'#ff5126', foam=side?'#b8fffc':'#ffb11e'
  path('M105 389 Q132 308 57 274 C25 260 69 232 100 281 Q140 342 151 257 C158 217 193 234 185 279 Q177 360 230 310 C307 235 262 379 378 286 Q417 263 389 321 L336 418Z',soup,ink,5)
  path('M132 363 Q161 351 102 287 Q163 339 163 266 Q181 330 174 340 Q225 347 251 320 Q232 375 338 335 Q287 382 315 416 L153 391Z',foam)
  for(const [x,y,r] of [[49,231,9],[111,252,6],[331,231,7],[81,321,13],[344,295,11]]){
    oval(x,y,r*.8,r*1.3,soup,ink,3,-.5)
    dot(x-2,y-4,r*.3,paper)
  }
  end()
}
function pot() {
  for(const side of [1,-1]){
    group(side===1?0:960,0,0,side,1)
    for(let i=0;i<2;i++){
      group(-40,141+i*42,-.15+i*.12)
      path('M0 -12 L252 147 L251 154 L0 7Z','#ffbe64',ink,4)
      stroke('M6 -2 L244 147','#fff9b6',2.5)
      end()
    }
    rect(19,405,115,52,20,'#928bb3',ink,7)
    rect(35,422,78,19,9,ink)
    end()
  }
  path('M76 400 Q92 521 225 570 H735 Q868 521 884 400Z',grad(412,125,'#7d80a5','#463968','#221931'),ink,8)
  for(const side of [1,-1]){
    group(side===1?0:960,0,0,side,1)
    path('M126 429 L173 448 Q186 504 256 540 Q158 522 126 429Z','#9689ad')
    path('M191 447 L216 456 Q244 516 303 532 Q222 523 191 447Z','#71658b')
    end()
  }
  oval(480,404,408,87,'#dce4fc',ink,8)
  oval(480,408,404,74,'#87819f')
  oval(480,394,388,72,'#423450',ink,5)
  splash(0);splash(1)
  group()
  oval(480,394,385,71,'#ff5931')
  ctx.clip()
  const divide='M493 317 C187 391 773 399 460 471'
  path(divide+' H950 V310Z','#32caf5')
  for (let i=0;i<55;i++) {
    const x=117+(i*143)%722,y=345+(i*23)%113
    oval(x,y,6+i%6*4,4+i%4,x<460?'#ffac22':'#95fff3')
    if(i%4===1) scallion(x,y,i,.81)
  }
  stroke(divide,ink,19);stroke(divide,'#ffedcd',11)
  end()
  stroke('M107 385 Q144 362 219 355 M755 357 Q827 365 850 386','#fff5d6',4)
  mushroom(87,368,1.18,-.65)
  mushroom(849,420,1,.54)
  scallion(304,438,.45,1.4); scallion(662,393,-.3,1.2)
  // A pair of ridged fish cakes with a spiral of pink paste.
  for(const [x,y] of [[182,411],[875,333]]){
    group(x,y,-.5)
    dot(0,0,21,paper,ink,3.5)
    stroke('M-10 11 C-25 -9 5 -23 12 -5 S-9 13 -5 0 Q-4 -5 3 -3','#ff6881',4)
    end()
  }
}
