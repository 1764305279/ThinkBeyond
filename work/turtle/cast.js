// Original articulated cutouts. Local axes meet at the centre of the shell.
const canvas = document.querySelector('canvas')
const c = canvas.getContext('2d', {alpha:false})
const ink = '#172e36', milk = '#fffdf0', red = '#ff4a3d', yellow = '#ffe34d'
const tau = Math.PI * 2
const sin = Math.sin, cos = Math.cos
const paths = new Map()
function shape(path, color, width=0, border=ink) {
  if (typeof path === 'string') {
    if (!paths.has(path)) paths.set(path,new Path2D(path))
    path = paths.get(path)
  }
  if (color) { c.fillStyle=color; c.fill(path) }
  if (width) { c.lineWidth=width; c.strokeStyle=border; c.stroke(path) }
}
function line(path,width=4,color=ink) { shape(path,null,width,color) }
function oval(x,y,rx,ry,color,width=0,border=ink,angle=0) {
  const path=new Path2D()
  path.ellipse(x,y,rx,ry,angle,0,tau)
  shape(path,color,width,border)
}
function group(x,y,scale,angle,draw) {
  c.save()
  c.translate(x,y)
  c.scale(scale,scale)
  c.rotate(angle)
  draw()
  c.restore()
}
function fade(y1,y2,...colors) {
  const g = c.createLinearGradient(0,y1,0,y2)
  colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color))
  return g
}
const turtles = [
  {name:'王八倍速',skin:'#a9e954',light:'#e4ff86',shade:'#6acc57',shell:'#20b37a',dark:'#08796b',trim:red},
  {name:'蛋定哥',skin:'#ffcb49',light:'#fff790',shade:'#ff9939',shell:'#fa765c',dark:'#bd4560',trim:'#ff6191'},
  {name:'蕉虑青年',skin:'#66e1ba',light:'#c1ffba',shade:'#36bead',shell:'#9078e1',dark:'#5749a0',trim:'#9964eb'}
]

function shell(t) {
  oval(0,0,105,113,'#ffcd4f',9)
  oval(-4,-5,96,102,t.dark,6)
  shape('M-84 -40Q-54 -106 14 -101L35 -68L10 -40L-39 -27Z',t.shell,5)
  shape('M16 -99Q72 -85 82 -36L45 -30L34 -67Z',t.shell,5)
  shape('M-88 -37L-41 -28L-51 21L-88 45Q-107 6 -88 -37Z',t.shell,5)
  shape('M-85 48L-49 24L-18 51L-16 88Q-62 84 -85 48Z',t.dark,4)
  shape('M-42 -24L9 -42L45 -7L31 34L-13 48L-51 21Z',t.shell,6)
  shape('M-38 -18L7 -33L24 -16Q-19 -18 -42 10Z','#71df86')
  line('M-72 -48Q-54 -78 -25 -85M-11 -88L-7 -89',9,'#a4f497')
  line('M-98 -22Q-102 -2 -98 12',5,'#fff3a0')
}
function sneaker(t,near) {
  // Knee-high sports socks, chunky soles and very small wings.
  shape('M-32 -45L-35 7L22 17L19 -43Z',milk,8)
  line('M-31 -34L17 -31M-30 -23L17 -20',5,t.trim)
  shape('M-38 -10Q-26 -18 -4 -10L18 -17Q32 -17 38 -1Q81 0 79 29Q73 44 25 44L-33 36Q-50 30 -38 -10Z',near?t.trim:'#e83b38',8)
  shape('M-42 18Q-3 33 79 20Q87 30 76 39Q38 55 -41 35Q-48 29 -42 18Z',milk,7)
  line('M17 -12L9 3M34 -3L26 9',6,milk)
  line('M51 6L57 8',5,'#ffb396')
  shape('M-15 0L-52 -20L-48 -7L-66 -11Q-51 12 -24 12Z',milk,5)
}
function leg(t,side,swing) {
  const stride = side*swing
  const x = side*101+stride*49, y=140-Math.abs(stride)*28
  const path=new Path2D()
  path.moveTo(-25+side*25,66)
  path.quadraticCurveTo(x*0.8+20,142,x,y)
  line(path,60)
  line(path,43,side>0?t.shade:t.skin)
  group(x,y+16,0.94,side>0?-0.34-stride*0.32:0.55-stride*0.4,()=>sneaker(t,side<0))
}
function fist(t) {
  shape('M-39 1Q-47 -31 -23 -28Q-10 -53 7 -35Q27 -40 31 -21Q52 -11 36 14Q18 44 -12 34Q-26 31 -39 1Z',t.skin,8)
  shape('M-38 5Q-16 20 33 3Q20 40 -10 30Q-28 26 -38 5Z',t.shade)
  line('M-24 -27L-15 -14M7 -34L10 -22M30 -20L27 -11M-37 -10Q-13 -10 -5 6L-15 12',5)
  oval(-8,-31,6,3,t.light)
}
function eye(x,y,r,blink,odd,stun,t) {
  group(x,y,r/53,odd?-0.08:0.08,()=>{
    oval(0,0,52,57,t.shade,8)
    if (stun) { line('M-24 -23L25 22M24 -22L-23 23',12);return }
    if (blink) { line('M-41 6Q0 -20 41 6',9);return }
    oval(1,-4,50,51,'#fff',6)
    shape('M-41 19Q4 49 47 9Q36 45 0 44Q-28 43 -41 19Z','#d7edf2')
    const px = odd?24:9, py=odd?4:-1
    oval(px,py,14,19,ink)
    oval(px-4,py-7,5,6,'white')
    oval(px+4,py+6,2,2,'white')
    line('M-23 58Q-7 67 13 62',4,'#377553')
  })
}
function head(t,s,skin) {
  const hurt = s.stun>0, blink = s.tick%209<5 && s.tick>5
  const band = t.trim
  if (skin!==1) {
    group(-88,-55,1,0.16*s.swing,()=>{
      shape('M0 -13Q-72 0 -111 -38Q-126 -53 -174 -41L-150 -18L-172 -2Q-133 -9 -106 12Q-73 41 -4 13Z',band,8)
      shape('M-5 -4Q-37 7 -78 41L-110 40L-92 51L-106 72Q-42 70 -5 15Z',band,7)
      line('M-121 -26Q-83 9 -65 7',5,'#ffaf8d')
    })
  }
  shape('M-118 -15Q-125 -105 -29 -108Q69 -115 106 -33Q146 -19 147 16Q150 72 69 88Q-3 106 -74 68Q-121 50 -118 -15Z',t.skin,10)
  shape('M-111 5Q-88 52 -9 56Q104 78 139 14Q145 72 53 86Q-102 102 -111 5Z',t.shade)
  shape('M-107 -27Q-94 -84 -24 -93L15 -72Q-60 -52 -107 -27Z',t.light)
  if (skin!==1) {
    shape('M-122 -27Q-136 -61 -91 -91Q-13 -144 84 -82L94 -43Q11 -82 -114 -8Z',band,8)
    line('M-99 -60Q-65 -88 -31 -88',6,'#ffbe93')
    oval(-119,-34,16,20,band,7)
  }
  if (skin===0) {
    shape('M-21 -105Q-67 -151 -53 -156Q-38 -167 -16 -127Q-20 -159 -7 -157Q7 -156 3 -116Q25 -147 33 -137Q44 -128 16 -104Z',ink,3)
  } else if (skin===1) {
    shape('M-148 -69Q-154 -99 -110 -102Q-102 -147 -46 -146Q-2 -171 21 -133Q71 -142 84 -106Q92 -65 24 -74Q-6 -53 -55 -66Q-138 -28 -148 -69Z',milk,8)
    oval(-36,-112,49,38,'#ffab16',6)
    line('M-65 -123Q-57 -138 -30 -137',9,'#fff099')
  } else {
    shape('M-28 -99Q-80 -158 -115 -121Q-105 -174 -40 -144L-42 -180L-18 -183L-18 -152Q51 -197 64 -146Q24 -155 -8 -107Z',yellow,8)
    line('M-36 -179L-22 -180',12)
    line('M-43 -139L-23 -118',5,'#f19027')
  }
  eye(80,-49,49,blink,true,hurt,t)
  eye(-10,-41,61,blink,false,hurt,t)
  if (skin===2 && !hurt) {
    shape('M-80 -48L46 -53L46 -45L58 -47L58 -56L135 -60Q133 2 100 -2Q74 -2 60 -28L43 -27Q27 17 -15 14Q-60 11 -80 -48Z',ink,6)
    line('M-55 -42L-21 0M-31 -42L-6 -12M77 -45L100 -15',7,'#7f96c8')
  }
  oval(-70,18,25,12,'#ff9072',0,ink,0.2)
  oval(131,25,10,8,'#ff947b')
  line('M-84 17L-80 10M-73 21L-68 13M-60 23L-56 16',3,'#e45641')
  oval(81,13,4,6,ink)
  oval(100,9,4,6,ink)
  if (hurt) {
    shape('M2 53Q63 -9 119 47L113 60Q63 32 6 66Z','#9e3141',7)
  } else {
    shape('M-5 28Q35 46 112 26Q121 22 119 32Q102 84 50 78Q8 74 -5 28Z','#582037',7)
    shape('M21 38L24 51Q36 56 47 52L47 40M51 40L53 53Q66 54 74 49L73 37Z',milk,3)
    shape('M34 72Q47 57 71 63Q133 52 129 82Q121 104 78 83Q59 79 34 72Z','#ff6579',6)
    line('M84 73L108 78',4,'#da324a')
    line('M-8 36Q-9 28 3 23',5)
  }
  shape('M-99 -24Q-122 4 -104 10Q-83 15 -99 -24Z','#8decff',5)
  oval(-103,1,3,5,'white')
}

function turtle(s,skin,poster=false) {
  const t = turtles[skin], k=s.swing
  if (s.roll && !poster) {
    group(0,65,1.15,s.distance/36,()=>shell(t))
    group(-110,50,0.64,-0.15,()=>sneaker(t,true))
    return
  }
  group(0,-10*s.bounce,1,s.tilt,()=>{
    leg(t,1,k)
    group(99,32,1,-0.24*k,()=>{
      shape('M-11 9Q23 65 78 39Q103 25 114 -16L69 -36Q45 12 13 -29Z',t.shade,9)
      group(99,-24,1,0.3,()=>fist(t))
    })
    group(-97,7,1.03,-0.33,()=>shell(t))
    shape('M-111 90Q-154 82 -182 108Q-139 116 -98 109Z',t.skin,7)
    leg(t,-1,k)
    shape('M-98 -39Q-21 -82 55 -26Q117 26 78 87Q36 131 -32 104Q-93 87 -98 -39Z',t.skin,9)
    shape('M0 -18Q74 -32 84 45Q89 98 31 105Q-15 93 -32 55Q-51 0 0 -18Z','#ffe17a',7)
    line('M-30 40Q20 55 81 33M-15 77Q35 84 74 69M42 2Q59 53 41 101',4,'#d48830')
    group(-45,6,1,0.29*k,()=>{
      shape('M0 -10Q-67 -58 -124 4L-101 44Q-67 22 -36 41Q8 57 10 19',t.skin,9)
      shape('M-105 19Q-59 0 -25 25L3 16Q-1 48 -37 36Q-79 19 -99 40Z',t.shade)
      group(-132,27,1.15,-0.46,()=>fist(t))
      oval(-47,-7,13,6,t.light)
    })
    group(73,-61-5*s.bounce,1.12,-0.07+0.045*k,()=>head(t,s,skin))
  })
}

function star(x,y,r,a,fill=yellow,edge=ink) {
  group(x,y,r/28,a,()=>{
    shape('M-6 -18Q0 -38 7 -18L10 -10L21 -9Q36 -9 23 3L15 9L18 20Q19 33 6 24L0 20L-11 26Q-23 30 -18 15L-16 8L-25 1Q-37 -10 -18 -10L-10 -11Z',fill,4,edge)
    line('M-18 -4L-6 -5L-1 -17',4,milk)
    oval(-5,4,2.1,3.5,ink)
    oval(5,4,2.1,3.5,ink)
  })
}
function crab(a) {
  for (const sign of [-1,1]) {
    c.save()
    c.scale(sign,1)
    for(let i=0;i<3;i++) group(22,-14,1,a*(i-1)*3,()=>{
      const foot=new Path2D()
      foot.moveTo(0,0);foot.quadraticCurveTo(10+i*5,-8+i*4,8+i*6,12-i*3)
      line(foot,8);line(foot,3,red)
    })
    group(30,-20,1,0.42+a*2,()=>{
      line('M-7 3L6 -12',10)
      shape('M5 -9Q-9 -21 6 -39L12 -25L25 -37Q34 -7 5 -9Z',red,4)
    })
    c.restore()
  }
  group(0,-22,1,a,()=>{
    oval(0,0,32,21,red,4)
    for(const x of [-13,13]) {
      oval(x,-17,10,12,milk,4)
      oval(x-3,-15,4,5,ink)
    }
    line('M-24 -28L-5 -20M24 -28L6 -20M-7 7Q0 -2 7 7',4)
    oval(-21,3,5,3,'#ffa26a')
  })
}
function gull(a) {
  group(0,-22,1,0,()=>{
    shape('M-28 -7Q-7 -21 22 -7L47 -17Q45 1 27 6Q16 25 -22 14Z',milk,4)
    oval(-22,-10,20,19,'white',4)
    shape('M-40 -10L-58 1L-32 1Z','#ffac27',4)
    shape('M-43 -17L-3 -18L-8 -7Q-18 4 -24 -8Q-32 4 -40 -7Z',ink,3)
    line('M-36 -14L-32 -10M-19 -14L-15 -10',2,'#86e0fa')
    group(0,0,1,a*0.85,()=>{
      shape('M-8 2Q13 -53 48 -26Q27 -25 24 0Q9 18 -8 2Z','#d5ecf4',4)
      shape('M19 -24Q31 -39 48 -26Q36 -25 30 -15Z',ink)
    })
    line('M4 18L0 25M14 17L11 24',4,'#e67d1a')
  })
}
function castle() {
  shape('M-40 0L-34 -55L-18 -55L-16 -78L-7 -78L-7 -68L6 -68L6 -78L17 -78L18 -55L34 -55L40 0Z','#ed9444',5)
  shape('M-33 -42H32L34 0H-39Z','#ffc360',4)
  shape('M-39 -39L-39 -56H-26V-48H-12V-56H2V-48H16V-56H36V-39Z','#ffe58b',4)
  shape('M-11 0V-15Q0 -32 11 -15V0Z','#995237',4)
  line('M0 -72V-105',4)
  shape('M0 -105L27 -97L0 -89Z',red,3)
  line('M-27 -25H-21M17 -10H24',4,'#d57b34')
}
function ball(a) {
  group(0,-26,1,a,()=>{
    oval(0,0,26,26,milk,4)
    shape('M-11 1Q-12 -18 6 -24Q17 -22 22 -10Q2 -17 -11 1M-11 1Q-10 17 11 22Q18 19 22 10Q3 12 -11 1',red)
    shape('M-11 1Q1 -7 24 -4L23 6Q6 9 -11 1M-11 1Q-20 -8 -15 -19Q-23 -14 -24 -4Q-17 -1 -11 1','#43b7f5')
    oval(-11,1,5,5,yellow,2)
  })
}
function object(kind,angle) {
  if(kind==='star') star(0,-11,17,angle)
  else if(kind==='crab') crab(angle)
  else if(kind==='gull') gull(angle)
  else if(kind==='castle') castle()
  else ball(angle)
}
