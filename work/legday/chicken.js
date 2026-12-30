// Each runner uses the same articulated pose. Local coordinates put the
// breast at the origin, with limbs drawn far-to-near around it.
const birds = [
  {name:'白斩鸡哥',perk:'开局多一颗心',feather:'#fffdf0',shade:'#e9c9b2',shoe:'#ff3834',sole:'#b40f30',comb:'#ff3236',shadow:'#b71330'},
  {name:'乌鸡鲅鱼',perk:'自带吸蛋体质',feather:'#514965',shade:'#2f2547',shoe:'#25dac5',sole:'#0d8097',comb:'#42e4ee',shadow:'#0983bb'},
  {name:'脆皮炸鸡',perk:'暴走多跑 1.2 秒',feather:'#ffbe38',shade:'#f0741a',shoe:'#ac5aff',sole:'#6427b3',comb:'#ff512c',shadow:'#c1262e'}
]
function sneaker(x,y,angle,b,s=1) {
  at(x,y,s,angle)
  path('M-33 -39 L9 -36 L18 -14 L3 -3 L-36 -8Z','#fffeeb',5)
  line('M-33 -32 L9 -29',b.shoe,5)
  path('M-46 16 Q-54 -13 -39 -25 L-23 -24 Q-13 -12 -1 -23 L-2 -34 Q10 -39 20 -32 L40 -17 Q69 -14 71 11 L60 25 L-28 26Z',b.shoe,6)
  path('M-43 -7 Q-33 7 0 5 Q22 3 30 -3 L43 12 L-43 20Z',b.sole)
  path('M-41 1 L-18 -9 L10 -3 L-19 -1Z',milk)
  star(-20,-3,10,milk,-.2)
  path('M26 11 Q25 -16 45 -17 Q71 -16 71 11Z','#fff8db',5)
  path('M-47 8 Q5 15 68 5 Q78 3 75 20 Q70 40 -3 34 L-42 31 Q-54 28 -47 8Z','#fffceb',6)
  path('M-47 22 Q34 31 75 14 Q72 40 -2 34 L-42 31Z','#e4a560',3)
  line('M-34 26 L-35 30 M-21 27 L-22 32 M-8 28 L-9 33 M5 29 L4 33 M19 29 L18 33 M32 26 L31 31 M45 23 L45 28 M58 20 L58 25',ink,3)
  line('M2 -16 L17 -25 M12 -9 L26 -17',ink,10)
  line('M2 -16 L17 -25 M12 -9 L26 -17','#fff',5)
  line('M41 -9 Q50 -14 59 -6','#fff',4)
  end()
}
function leg(hipX,kx,ky,ax,ay,shoeAngle,b,s=1) {
  // Shape both thigh and shin along the actual joint vectors.
  function segment(x,y,ex,ey,w,h) {
    const angle=Math.atan2(ey-y,ex-x)
    at(x,y,Math.hypot(ex-x,ey-y)/100,angle,1)
    const shape=new Path2D()
    shape.moveTo(0,-w)
    shape.bezierCurveTo(48,-w*1.6,55,-h,100,-h)
    shape.bezierCurveTo(120,-h,120,h,100,h)
    shape.bezierCurveTo(48,h,36,w*1.8,0,w)
    shape.quadraticCurveTo(-29,0,0,-w)
    paint(shape,'#ffae25',6)
    line('M10 -12 Q35 -17 57 -10','#ffdf54',8)
    end()
  }
  segment(hipX,60,kx,ky,28,19)
  segment(kx,ky,ax,ay,18,13)
  ellipse(kx,ky,17,17,'#ffad24')
  sneaker(ax,ay+17,shoeAngle,b,s)
}
function comb(b,time) {
  at(2,-92,1,.055*sin(time*5))
  path('M-53 17 C-62 -5 -134 -11 -112 -44 Q-101 -60 -66 -42 C-117 -99 -52 -112 -25 -60 C-28 -117 34 -100 21 -47 Q65 -83 65 -46 Q63 -13 33 14Z',b.comb,7)
  path('M-51 7 Q-70 -10 -102 -25 Q-59 -24 -42 -16 L-57 -53 Q-30 -32 -23 -26 L0 -55 L-2 -26 Q27 -28 54 -41 L29 5Z',b.shadow)
  line('M-81 -70 Q-74 -84 -58 -72 M-4 -79 Q7 -81 8 -70 M-99 -39 L-94 -39','#fff0c5',6)
  end()
}
function eye(x,y,rx,ry,rage,time,near) {
  at(x,y,1,-.19)
  ellipse(0,0,rx,ry,'#fff',6)
  const m=near?1:-1
  ellipse(m*rx*.36,3,m===1?6.8:5.6,10,ink)
  ellipse(m*rx*.36+1,-1,2.4,3,'white')
  if (rage) {
    line(near?'M-42 -37 L36 -7':'M-24 -7 L24 -42',ink,12)
  } else {
    at(0,-ry-10+2*sin(time*8))
    line(near?'M-26 2 Q-16 -12 2 -6':'M-1 -8 Q11 -10 20 3',ink,7)
    end()
  }
  end()
}
function beak(time,hit) {
  at(68,-10,1,.07*sin(time*7),hit?.68:1)
  path('M-40 12 C-50 38 -22 78 21 60 Q36 53 28 20Z','#ff9a19',6)
  path('M-35 15 Q-24 70 16 51 L20 14Z','#6c1829',5)
  path('M-18 40 Q-16 28 -4 32 Q14 25 17 48 Q0 58 -18 40Z','#ff6972',3)
  path('M-40 12 Q-19 -22 -1 -19 Q24 -16 61 8 Q74 20 54 22 L-31 19 Q-51 22 -40 12Z','#ffaf16',6)
  path('M-31 7 Q-20 -8 0 -15 Q20 -10 35 0 Q4 -6 -31 7Z','#ffe25b')
  ellipse(2,-3,5,2.8,ink,0,ink,.3)
  end()
}
function birdBody(b,id,time,rage,hit) {
  // Tail fan, windblown tie, wattle and breast.
  path('M-77 45 Q-138 50 -157 22 Q-167 8 -130 11 Q-187 -22 -165 -39 Q-152 -49 -123 -30 Q-149 -89 -112 -72 Q-82 -53 -69 -15Z',b.feather,6)
  line('M-139 -21 Q-108 -11 -91 4 M-122 23 L-89 25',b.shade,7)
  at(18,59,1,.1*sin(time*8))
  path('M3 -15 Q-43 10 -83 2 Q-147 -13 -212 34 L-181 56 Q-139 28 -99 32 Q-44 41 3 9Z',b.comb,6)
  line('M-197 35 L-185 45 M-182 27 L-169 37',milk,5)
  end()
  comb(b,time)
  path('M-104 13 Q-110 -32 -70 -74 C-43 -111 36 -132 80 -93 Q111 -71 108 -16 Q118 28 96 56 C74 93 24 106 -31 90 Q-93 76 -104 13Z',b.feather,7)
  path('M-97 3 Q-72 79 16 77 Q81 74 105 22 Q93 99 1 92 Q-91 86 -97 3Z',b.shade)
  path('M-4 70 L18 50 L47 64 L28 87 L10 86Z',b.comb,5)
  if(id===2) {
    for(const [x,y,r] of [[-54,-67,8],[-65,-47,6],[-13,49,7],[1,34,4],[-84,-18,7]]) {
      ellipse(x,y,r,r*.73,b.shade)
      ellipse(x-1,y-3,r*.8,r*.52,'#ffe378')
    }
  }
  path('M47 20 Q30 45 50 60 Q67 77 84 55 Q96 39 87 21Z',b.comb,5)
  eye(83,-47,32,40,rage,time,false)
  eye(19,-46,45,48,rage,time,true)
  if(id===1 || rage) {
    path('M-43 -58 H122 L112 -22 Q88 -6 67 -23 L59 -43 L49 -43 L37 -17 Q-3 -3 -19 -25 L-30 -46 L-67 -50Z',ink,4)
    path('M-20 -51 H8 L-6 -26Z M73 -51 H89 L80 -33Z',b.comb)
    line('M18 -50 L4 -24 M96 -49 L90 -32','white',5)
    sparkle(-25,-56,17)
  }
  if(hit) {
    for(const x of [18,82]) {
      at(x,-45)
      line('M-15 -15 L15 15 M-15 15 L15 -15',ink,9)
      end()
    }
  }
  ellipse(-6,4,18,8,'#ff9677',0,ink,-.18)
  line('M-14 3 L-17 9 M-4 2 L-7 8 M6 1 L3 7','#bf4f4b',2.6)
  beak(time,hit)
  if(id===1) {
    line('M-40 43 Q2 86 84 49','#fbbe12',11)
    line('M-40 43 Q2 86 84 49',milk,4)
    star(26,74,18,'#ffd043',-.3,4)
  }
}
function wing(b,front) {
  if(front) {
    path('M70 31 Q112 14 123 -12 Q126 -37 144 -31 Q157 -44 168 -29 Q190 -25 182 -6 Q179 16 161 21 Q131 67 83 62Z',b.feather,7)
    line('M140 -26 L138 -12 M158 -27 L155 -13 M174 -20 L171 -9',ink,3.5)
    path('M112 37 Q148 23 154 9 Q181 7 178 -5 Q179 12 160 17 Q145 40 117 49Z',b.shade)
  } else {
    path('M-33 17 C-41 -28 -111 -5 -137 16 Q-165 36 -130 39 Q-143 63 -112 55 Q-106 74 -82 54 Q-35 61 -33 17Z',b.feather,6)
    path('M-41 22 Q-53 46 -94 38 Q-107 55 -115 38 L-130 44 L-128 52 L-108 50 Q-106 68 -83 50 Q-44 58 -41 22Z',b.shade)
    line('M-131 37 L-106 30 M-111 53 L-90 39',ink,4)
  }
}
function rooster(id,t,pose='run',hit=false,flip=0) {
  const b=birds[id], cover=pose==='poster', slide=pose==='slide', fly=pose==='boost'
  const run=pose==='run', air=pose==='jump'
  const phase=t*(cover?5:18)
  const a=run?sin(phase):.93, lift=run?abs(cos(phase)):0
  if(slide) {
    at(-21,122,.98,-.18,.48)
    leg(-32,60,91,136,99,-.53,b)
    leg(12,85,70,164,67,-.73,b)
  } else if(fly) {
    at(-6,0,1,-.1)
    leg(-28,-106,77,-191,53,.78,b)
    leg(18,-57,86,-151,107,.6,b)
  } else {
    at(0,cover?sin(t*5)*4:lift*7,1,flip)
    const stride=cover?142:115
    const step=(v,side)=>{
      const front=v>0, liftFoot=run?max(0,side*cos(phase)):0
      const x=stride*v+side*8, y=run?137-liftFoot*53-abs(v)*26:(front?100:62)
      leg(side*25,x*.46+43,113-abs(v)*29-liftFoot*17,x,y,front?-.6*v:.88*-v,b,cover&&front?1.42:1.03)
    }
    if(air) {
      leg(-27,-49,127,-117,106,.93,b)
      leg(26,123,56,82,106,-.65,b,1.16)
    } else {
      step(-a,-1)
      step(a,1)
    }
  }
  const pump=run?.5*sin(phase):.035*sin(phase)
  at(0,0,1,pump)
  wing(b,true)
  end()
  birdBody(b,id,t,fly,hit)
  at(-32,8,1,pump+(air?.7:0))
  at(32,-8)
  wing(b,false)
  end()
  end()
  if(!fly) {
    for(let i=0;i<3;i++) {
      at(-81-i*32+sin(phase+i)*5,-68-(i%2)*30,1-.16*i,-.75)
      path('M0 18 Q-20 -13 0 -14 Q19 -11 0 18Z','#50d9ff',4)
      ellipse(-3,-6,3,4,'#fff')
      end()
    }
  }
  end()
}
