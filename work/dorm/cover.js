// Hand-lettered logo, including the offset orange sides and cream keyline.
const glyphs=[
 'M13 12 H86 V50 H16 M15 34 V76 Q15 89 29 89 H78 Q89 89 90 72',
 'M11 9 L24 19 M5 39 H20 V83 L34 73 M43 18 H86 M65 6 V33 M39 35 H93 L86 48 M42 48 L50 53 M38 58 L45 63 M38 69 H93 M70 47 Q69 81 42 92 M68 71 L89 91',
 'M7 19 L51 8 M30 16 V55 M4 36 H54 M13 92 V56 H48 V86 H14 M67 8 V77 Q67 89 78 89 H86 Q96 89 96 74',
 'M5 88 V15 H28 V84 H6 M6 38 H27 M6 60 H27 M43 16 L87 8 M39 30 H93 M35 50 H97 M39 70 H93 M37 89 H96 M65 16 V89 M46 35 V65 M84 35 V65',
 'M19 10 L15 61 M13 86 L13 87'
]
function titleArt(){
  const chars=[[0,0,1.34,-.05],[145,1,1.32,.05],[-51,142,1.64,-.05],[126,149,1.57,.035],[318,159,1.52,.13]]
  // Layer all glyphs before adding their faces so the outlines join like a sticker.
  g.save();g.transform(1,0,-.115,1,0,0)
  for(const [dy,width,c] of [[20,39,'#120e32'],[11,37,'#fff1b1'],[10,31,ink],[6,29,ink],[9,16,'#c34731'],[4,15,'#ff8e21'],[0,14,null]]){
    chars.forEach(([x,y,s,a],i)=>layer(x,y+dy,s,a,()=>{
      g.lineCap='square';g.lineJoin='round'
      path(glyphs[i],null,c||(i<2?grad(0,100,'#fff','#fffceb','#acdffe'):grad(0,99,'#fff693','#ffe040','#ffb627')),width+(i===4?4:i===3?-2:0))
    }))
  }
  g.restore()
  star(298,4,35,cream,.15);star(-42,49,21,yellow,-.14)
  star(-109,244,27,'white')
  star(335,277,21,'white')
  layer(342,67,1,.18,()=>{
    label('Z',0,0,56,mint,ink,10)
    label('Z',35,-38,38,cream,ink,8)
    label('z',59,-65,26,cream,ink,7)
  })
}
function nightSky(){
  fill(0,0,W,H,grad(0,H,'#221954','#4c368b','#22174d'))
  glow(W*.3,H*.3,520,'#4066ffa6')
  glow(W*.7,H*.6,500,'#ce52dea1')
  for(let i=0;i<29;i++)layer(W*.58,H*.58,1,i*.227,()=>{
    path('M0 0 L-190 -1900 L16 -1900Z',i%2?'#9d85ff12':'#060f4819',null)
  })
  dots(0,0,W,H,17,'#ada2ff13')
  for(let i=0;i<58;i++){
    const x=(i*499.1)%W,y=(i*i*871.36)%H
    star(x,y,3+i%8,i%3?'#fff3b287':'#d9d7ff68',i*.82)
  }
}
function kaBoom(){
  // Backlit dorm entrance and scattered pieces of wood.
  layer(0,0,1,.14,()=>{
    box(-209,-250,438,635,13,'#955444',ink,10)
    box(-180,-219,376,638,8,grad(-184,588,'#f87847','#ffdd71','#e9554d'),ink,9)
    path('M-203 -235 L-276 -116 L-304 226 L-260 207 L-284 381 L-116 277 L-164 45 L-127 66Z','#aa573e',ink,9)
    path('M-193 -123 L-220 -62 L-253 149 L-208 125 L-215 216 M-203 -178 L-246 -100 L-268 97',null,'#f2a454',6)
    for(let i=0;i<12;i++)layer(3,14,1,i*.524,()=>{
      path('M-104 -24 L-33 -148 L-38 -264 L13 -157 L49 -196 L47 -38Z',i%2?'#ffb836':'#ffda48',null)
      path('M-23 -105 L-5 -224 L36 -88Z','#fffbbb',null)
    })
    for(let i=0;i<9;i++)layer(274*cos(i*.72),203*sin(i*.72),.6+(i%3)*.25,i*1.2,()=>{
      path('M-14 -39 L13 -23 L10 54 L-11 26 L-17 36Z','#ffbc63',ink,6)
      line(-6,-16,0,16,'#ba603a',4)
    })
  })
}
function cover(t) {
  const cx=tall?354:877, cy=tall?H*.575:463
  const rx=tall?552:1063, ry=tall?cy-235:207
  backdrop('cover',()=>{
    nightSky()
    layer(rx,ry,tall?.77:1.09,-.13,kaBoom)
    layer(cx+40,cy+57,1.23,.11,pillow)
    layer(cx-44,cy+30,1.28,-.24,pillow)
    if(tall) fill(0,0,W,cy-192,grad(0,cy-192,'#2e2461','#36297800'))
    layer(tall?168:186,tall?122:109,tall?Math.min(.96,H/1370):1.05,-.109,titleArt)
  })
  layer(rx+sin(t*2)*7,ry+cos(t*4)*7,tall?.8:1.15,.14+sin(t*3)*.035,()=>rooster(t,0,.1,.5+.5*sin(t*4)))
  const breath=sin(t*2.6)
  layer(cx,cy+breath*5,tall?1.18:1.38,-.11,()=>capy(t))
  layer(cx-30,cy+42,1.35,.01,quilt)
  layer(cx,cy+breath*4,tall?1.18:1.38,-.11,()=>phone(t))
  layer(cx-238,cy-(tall?164:209)+breath*10,.75,-.72+sin(t)*.16,slipper)
  star(cx-155,cy+77,14+sin(t*3)*5,'#e1ffff')
  star(cx+181,cy-88,17+sin(t*4)*7,'#fff')
  if(tall)fill(0,H-370,W,370,grad(H-370,370,'#17113800','#201844cd','#161133'))
  const bx=tall?360:317, by=tall?H-174:553
  layer(tall?116:155,43,1,0,()=>{
    crescent(-77,0,17);label('思无界  /  宿舍保卫战',22,0,20,cream,ink,4)
  })
  if(!tall) label('宿管在敲门，水豚在装睡。',bx,468,25,cream,ink,5)
  cta('start','开始装睡',bx,by,408,99,'gold',()=>go('select'),true)
  if(tall&&H>1280) label('宿管在敲门，水豚在装睡。',bx,H-264,27,cream,ink,6)
  const best=records.reduce((a,b)=>a+b,0)
  if(best){
    medal(bx-74,by+93,17)
    label('最佳战绩   '+best+' / 9',bx+23,by+93,22,cream,ink,4)
  }else{
    label(tall?'点一下，今晚就睡这儿':'按空格开始  ·  鼠标或触屏操作',bx,by+93,tall?24:20,'#d7d9ff',ink,4)
  }
  circleButton('help','玩法说明',W-126,51,'?',()=>go('help'))
  soundButton(W-49,51)
}
