// The portraits and arena actors share a rig. All paths use local character space.
const screenCanvas = document.querySelector('#scene')
let c = screenCanvas.getContext('2d')
const ink='#15132b', white='#fffdf0', gold='#ffdc42', orange='#ff9126', red='#ff414b'
const sky='#82edff', blue='#52a7ff', shade='#c1d8ef'
const {sin,cos,PI}=Math
function at(x,y,scale,turn,draw) {
  c.save()
  c.translate(x,y)
  c.rotate(turn)
  c.scale(scale,scale)
  draw()
  c.restore()
}
function paint(path,color,width=0,line=ink) {
  if(color) { c.fillStyle=color; c.fill(path) }
  if(width) { c.lineWidth=width; c.strokeStyle=line; c.stroke(path) }
}
function path(d,color,width=0,line=ink) { paint(new Path2D(d),color,width,line) }
function oval(x,y,w,h,color,width=0,line=ink) {
  const p=new Path2D()
  p.ellipse(x,y,w,h,0,0,2*PI)
  paint(p,color,width,line)
}
function box(x,y,w,h,color,r=0,width=0,line=ink) {
  const p=new Path2D()
  p.roundRect(x,y,w,h,r)
  paint(p,color,width,line)
}
function label(str,x,y,size,color=white,align='center',border=0,font='Arial') {
  c.font='1000 '+size+'px '+font+', "Microsoft YaHei", sans-serif'
  c.textAlign=align
  c.textBaseline='middle'
  if(border) { c.lineWidth=border; c.strokeStyle=ink; c.strokeText(str,x,y) }
  c.fillStyle=color
  c.fillText(str,x,y)
}
function burst(x,y,w,h,n,fill,stroke=0,inner=.55) {
  const p=new Path2D()
  for(let i=0;i<n*2;i++){
    const t=i*PI/n, r=i%2?inner:1-.11*sin(i*72)
    p.lineTo(x+cos(t)*w*r,y+sin(t)*h*r)
  }
  p.closePath()
  paint(p,fill,stroke)
}
function shoe(x,y,turn) {
  at(x,y,1,turn,()=>{
    path('M-3 -20L10 -18L13 5Q22 29 -30 16Q-47 11 -35 0Q-28 -6 -5 -4Z',orange,6)
    path('M-34 1Q-14 9 9 2Q20 22 -29 14Z','#ed512c')
    path('M-28 -1L-15 -2',null,4,'#ffef6e')
  })
}
function goose(blink) {
  const head='M-72 -49C-78 -94 -33 -123 6 -117L-1 -133Q17 -132 27 -117L38 -129L39 -111Q75 -100 78 -55L90 -49L77 -43L89 -31L71 -30Q60 3 21 9Q-61 17 -72 -49Z'
  path(head,white,8)
  path('M-47 -13Q48 12 67 -53L73 -76L74 -53L82 -49L70 -44L80 -34L68 -34Q58 -2 15 5Q-23 8 -47 -13',shade)
  path('M-55 -84Q-29 -112 1 -107',null,5,'#fff')
  // Sunken eyes and the two asymmetric, drooping lids.
  for(const [x,y,s] of [[-54,-62,.77],[1,-56,1]]) at(x,y,s,0,()=>{
    oval(1,5,23,20,'#9a83a5')
    if(!blink) {
      path('M-20 -5Q-16 26 2 21Q21 18 21 -8Z',white,4)
      oval(-6,2,6,10,ink)
    }
    path('M-24 -6L25 -9',null,7)
    path('M7 26L16 22',null,3)
  })
  path('M-67 -42Q-51 -48 -33 -37Q-29 -20 -6 -18Q-27 3 -73 -5Q-113 -10 -103 -28Q-99 -33 -79 -33Z',orange,6)
  path('M-99 -26Q-67 -28 -61 -39L-45 -38Q-57 -23 -99 -22','#ffdf51')
  path('M-100 -17Q-55 -6 -11 -18',null,4)
  oval(-56,-31,4,2.5,ink)
  for(let i=0;i<3;i++) path('M'+(30+i*8)+' -34l-4 10',null,4,'#ff7370')
  path('M48 -87Q39 -70 46 -66Q61 -58 48 -87Z',sky,3)
}
function fries(blink) {
  for(let j=0;j<7;j++) at(-57+j*19,-62,1,(j-3)*.12,()=>{
    const h=53+sin(j*4)*14
    box(-12,-h,27,108,gold,4,5)
    box(-7,5-h,6,50,white,2)
    box(5,4-h,7,60,orange,1)
  })
  path('M-80 -83Q-3 -43 80 -83L60 17Q-3 41 -64 17Z',red,8)
  path('M60 -72L45 11L-59 16Q-3 36 56 14L75 -76Z','#ba254b')
  for(const x of [-35,18]) {
    oval(x,-31,21,23,white,5)
    oval(x+(x<0?7:-8),-31,7,blink?2:12,ink)
    oval(x-4,-38,3,4,white)
  }
  path('M-59 -63L-13 -48M-2 -48L40 -68',null,8)
  path('M-17 -8Q-4 4 6 -10Q20 3 26 -11',null,5)
  path('M37 -24L50 -15M47 -27L56 -21',null,4,'#ffbaa0')
}
function banana() {
  path('M-39 12Q-94 -61 11 -114L16 -134L41 -130L34 -108Q20 -19 84 -41Q62 25 17 19Z',gold,8)
  path('M-47 -17Q-57 -76 10 -102Q-36 -63 -31 -26Z','#fff893')
  path('M22 -85Q-2 -7 62 -25Q29 24 0 3Z',orange)
  path('M11 -121L14 -141L48 -136L43 -114Z','#a06439',6)
  path('M-70 -61L-13 -56L-13 -42Q-27 -4 -63 -34ZM-7 -56L53 -63L46 -33Q4 -6 -8 -41Z',ink,5)
  path('M-52 -53L-61 -43M-39 -51L-55 -33M19 -49L5 -34M29 -48L16 -34',null,5,sky)
  path('M-23 -15Q-7 3 12 -16Z',white,4)
  path('M39 -17Q60 -42 87 -60L77 -19L51 8Z','#fff692',5)
}
// Red stapler, fries launcher and banana slingshot, all pointing left.
function weapon(id) {
  if(id===0) {
    path('M-67 -2L15 -20L38 -12L29 17L-63 25Z','#7388ad',6)
    path('M-61 4L20 -12L16 -4L-61 13Z',white)
    path('M-69 -27Q-64 -34 -52 -34L26 -31Q48 -29 45 12L32 21L-67 28L-70 15L25 8L23 -2L-69 -4Z',red,6)
    path('M-65 -8L-65 -17L29 -15L41 -21L42 9L32 17L-64 24L-64 20L29 13L26 -6Z','#b11e47')
    path('M-60 -23L-54 -28L15 -26',null,4,'#ffb484')
    box(-74,-24,13,27,'#46436a',2,4)
    oval(30,1,7,7,ink)
    oval(30,0,3,3,white)
    path('M-21 -26L-37 -14L-23 -14L-31 -4L-9 -18L-23 -18Z',gold)
  } else if(id===1) {
    box(-48,-22,86,43,'#564a73',6,6)
    for(let i=-1;i<=1;i++){
      box(-74,i*16-9,64,17,orange,3,5)
      box(-68,i*16-5,45,4,gold)
    }
    box(-41,-27,28,55,red,4,5)
    box(3,-16,29,32,'#bb6a36',4,4)
    path('M10 -9L24 8M23 -9L12 8',null,4,gold)
  } else {
    path('M-45 -36L-22 -31L-4 -10L35 -10L35 10L-4 10L-22 31L-45 36L-52 19L-30 0L-52 -19Z',gold,6)
    path('M-41 -24L6 0L-41 24',null,6,red)
    oval(-5,1,13,13,sky,5)
  }
}
function actor(id,t,stride,aim=0,recoil=0,cover=false,armed=true) {
  const bob=sin(t*4), run=stride*sin(t*15)
  shoe(-29-15*run,77-10*run,run*.63+.35)
  shoe(32+15*run,78+10*run,-run*.95-.45)
  at(0,3*bob-Math.abs(run)*6,1,-.07*stride,()=>{
    path('M-46 -16Q-82 14 -52 55Q-20 83 31 64L55 50L77 25L58 25Q58 -17 26 -22Z',white,8)
    path('M-46 53Q21 71 46 14L55 30L67 30L29 61Q-14 73 -46 53',shade)
    path('M-7 18Q95 36 97 5L116 21L112 44Q46 45 -7 18',red,6)
    path('M-61 -7L-32 28L-12 13L9 32L34 0',white,5)
    path('M-28 11L-11 4L2 15L-13 30L-27 22Z',red,5)
    at(28,34,.9,.18,()=>{
      box(-11,-15,29,31,blue,2,4)
      box(-7,-6,20,15,white)
      box(-2,-19,9,9,ink)
      oval(-1,0,4,4,ink)
      box(6,-1,5,3,blue)
    })
    at(0,-2+bob*2,1,cover?-.085:.02*run,()=>{
      const blink=t%4>3.88
      ;[goose,fries,banana][id](blink)
    })
    if(armed) at(-22+recoil*7,27,cover?1.32:.96,aim+recoil*.1,()=>{
      weapon(id)
      path('M27 4Q57 -19 62 -2Q83 -5 71 9Q79 20 58 28Q19 33 27 4Z',white,6)
      path('M36 22Q63 20 69 9Q65 27 36 22',shade)
    })
  })
}
function enemy(kind,t,windup=false) {
  const bob=sin(t*6), foot=sin(t*13)
  at(0,3*bob,1,windup?sin(52*t)*.05:.06*foot,()=>{
    for(const s of [-1,1]) {
      oval(s*24,36+s*foot*6,16,11,'#453356',6)
      oval(s*50,10+s*foot*7,13,15,white,6)
    }
    if(kind===0) {
      box(-53,-42,106,76,'#ffd678',6,7)
      path('M-48 27L0 -4L48 27','#f49a43',4)
      path('M-50 -36L-1 2L50 -35','#fff0aa',6)
      path('M-31 -10L-9 -1M9 -1L32 -10',null,9)
      path('M-20 7L19 6L10 23L2 14L-9 23Z',white,4)
      oval(43,-40,19,19,red,5)
      label('!',43,-38,29)
    } else if(kind===1) {
      path('M-11 -55L-25 -83M13 -55L24 -74',null,7)
      box(-54,-53,108,86,'#b185ff',13,8)
      box(-43,-43,86,55,ink,9)
      path('M-31 -31L-9 -20L-31 -12M29 -31L9 -20L29 -12',null,8,'#ff6279')
      box(-39,20,21,6,ink,2)
      oval(29,22,6,6,sky)
    } else if(kind===2) {
      oval(36,-6,27,23,white,6)
      oval(36,-6,16,12,ink)
      path('M-53 -47L-40 27Q-9 47 29 28L40 -47Z',white,7)
      oval(-6,-46,46,13,'#8d4331',7)
      path('M-56 -32L40 -34L36 -14L-54 -9ZM33 -25L65 -42L56 -22L70 -11L35 -12Z',red,5)
      path('M-34 -11L-16 1M19 -12L2 0',null,8)
      oval(-6,14,10,8,ink)
      path('M-20 -67Q-33 -76 -20 -86M8 -63Q-3 -73 9 -80',null,6,white)
    } else {
      box(-51,-13,102,58,'#44376c',12,7)
      path('M-26 2L0 40L28 0Z',white,5)
      path('M-8 4L11 3L7 25L0 33L-8 22Z',red,3)
      for(let j=0;j<3;j++){
        oval(0,-17-j*15,63,24,'#e08432',6)
        oval(0,-26-j*15,62,20,'#ffd661',5)
      }
      path('M-23 -57L-19 -87L-4 -76L8 -94L17 -75L38 -88L32 -55Z',gold,6)
      path('M-54 -44L-4 -40L-6 -20Q-24 -5 -50 -24ZM4 -40L54 -44L48 -23Q22 -6 6 -21Z',ink,6)
      path('M-36 -38L-45 -25M22 -36L12 -24',null,5,sky)
      path('M-22 -7L20 -7Q8 16 -22 -7',white,4)
    }
  })
}
