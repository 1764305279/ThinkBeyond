// Parallax sky. Cloud contours and islands are drawn at their final resolution.
function bank(c,x,y,size) {
  c.save()
  c.translate(x,y)
  c.scale(size,size)
  c.fillStyle='#cbefff'
  c.beginPath()
  c.moveTo(-230,110)
  c.bezierCurveTo(-243,55,-190,27,-153,40)
  c.bezierCurveTo(-150,-6,-114,-27,-77,-18)
  c.bezierCurveTo(-56,-135,99,-139,104,-34)
  c.bezierCurveTo(153,-49,180,-14,178,16)
  c.bezierCurveTo(245,11,272,54,252,98)
  c.lineTo(254,170)
  c.lineTo(-230,170)
  c.closePath()
  c.fill()
  c.fillStyle='#fffef9'
  c.fill(new Path2D('M-230 102Q-232 27-149 42Q-137-31-73-12C-53-137 104-124 102-27Q165-44 176 21Q254 18 255 85Q219 44 160 71Q148 10 98 26Q75-10 47 7Q4 8-14 34Q-52 25-70 55Q-122 31-141 74Q-199 60-230 102Z'))
  c.fillStyle='#e2f7ff'
  c.fill(new Path2D('M-149 44Q-124-24-71-9Q-122-8-133 46ZM-65-33Q-8-103 56-69Q-10-91-65-33ZM-59 85Q-22 34 13 63Q-27 54-59 85Z'))
  c.restore()
}

function island(c,x,y,r) {
  c.save()
  c.translate(x,y)
  c.scale(r,r)
  const path=(d,color)=>{c.fillStyle=color;c.fill(new Path2D(d))}
  path('M-148 13Q-83-8 151 13Q52 36-148 13','#affdfe')
  path('M-100 2 110 0 121 13Q9 25-120 12','#ffdf87')
  path('M-111 8 -88-30 -63-36 -55-75 -20-87 15-77 40-34 81-28 102 9Z','#538bc2')
  path('M-93 10 -75-21 -59-17 -47-60 -29-76 -33-15 -8-19 7 10Z','#80c4c8')
  path('M-98-17Q-89-52-65-43Q-68-71-48-79Q-12-107 21-81Q43-67 33-43Q83-55 90-17L50-22 19-33 5-56 -24-42 -43-53 -51-23Z','#42b89a')
  path('M-68-52Q-50-118 27-77Q-7-83-12-68L-37-72Z','#bbec61')
  path('M19-19 27-94 46-95 57-19Z','#fff8da')
  path('M23-46 26-64 50-64 53-47ZM19-89H54V-95L36-109 19-95','#f86146')
  path('M33-72V-83H40V-72Z','#385388')
  for (const [a,b] of [[-52,2],[-16,0],[10,3],[58,4]]) {
    c.save(); c.translate(a,b)
    path('M-13 2V-16H14V2','#fff7de')
    path('M-18-14 0-26 18-14','#f97c4c')
    path('M-5 1V-9H1V1','#42649a')
    c.restore()
  }
  c.restore()
}

function drawSky(canvas) {
  const w=innerWidth,h=innerHeight,r=Math.min(2,devicePixelRatio)
  canvas.width=w*r;canvas.height=h*r
  const c=canvas.getContext('2d')
  c.scale(r,r)
  const s=Math.min(w/1160,h/700),wide=w/h>1.1
  const g=c.createLinearGradient(0,0,0,h)
  for(const [at,color] of [[0,'#2685f1'],[0.38,'#39baff'],[0.72,'#87e5ff'],[0.92,'#ffeec1']])g.addColorStop(at,color)
  c.fillStyle=g;c.fillRect(0,0,w,h)
  c.save()
  c.translate(w*.69,h*.43)
  c.fillStyle='rgba(239,255,255,.105)'
  for(let i=0;i<28;i++){
    c.rotate(Math.PI/14)
    c.beginPath()
    c.moveTo(0,0);c.lineTo(w+h,-50);c.lineTo(w+h,90);c.fill()
  }
  c.restore()
  // White vapour trails in the distance.
  c.save()
  c.scale(w/1440,h/900)
  c.lineCap='round'
  for(const [d,l,o] of [
    ['M-40 565Q310 450 991 -60',6,.48],['M-40 575Q310 460 991 -45',2,.52],
    ['M647 842Q1146 742 1530 225',13,.7],['M655 847Q1175 748 1530 248',4,.55],
    ['M-10 233C183 110 725 119 762 236C799 353 632 313 721 205Q804 94 1289 -9',4,.8]
  ]){
    c.setLineDash(l===4&&o===.8?[11,13]:[])
    c.lineWidth=l;c.strokeStyle='rgba(255,255,255,'+o+')';c.stroke(new Path2D(d))
  }
  c.restore()
  for(let i=0;i<15;i++){
    const x=w*((i*.381966)%1),y=h*(0.06+(i*0.149%0.68))
    c.save();c.translate(x,y);c.scale(s*(i%3+1)*.22,s*(i%3+1)*.22)
    c.fillStyle='#fff';c.fill(new Path2D(starPath));c.restore()
  }
  const unit=Math.max(w/1440,h/1120)
  c.save();c.globalAlpha=.8
  bank(c,-58*unit,h*.42,unit*.82)
  bank(c,w+18*unit,h*.34,unit*.95)
  for(let i=0;i<10;i++)bank(c,i*w/9,h*.86+Math.sin(i)*20*unit,unit*.68)
  c.restore()
  const sea=c.createLinearGradient(0,h*.88,0,h)
  sea.addColorStop(0,'#64e3ef');sea.addColorStop(1,'#169edc')
  c.fillStyle=sea;c.fillRect(0,h*.88,w,h*.12)
  c.fillStyle='#f3ffff'
  for(let i=1;i<68;i++){
    c.fillRect(w*(i*.618%1),h*(.88+.0017*i),w*(.009+i%8*.002),Math.max(1,s*1.6))
  }
  island(c,w*.45,h*.92,unit*.54)
  island(c,w*.9,h*.915,unit*.7)
  bank(c,0,h*.84,unit*1.39)
  bank(c,w*.2,h*.97,unit*.96)
  bank(c,w*.08,h*1.06,unit*1.16)
  bank(c,w,h*.875,unit*1.15)
  bank(c,w*.767,h*1.02,unit*1.08)
  if(!wide) {bank(c,w*.56,h*.99,unit*.85);bank(c,-w*.11,h*.6,unit*.67)}
}
