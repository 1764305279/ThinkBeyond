// Original low-resolution cels. Keep every silhouette on the same pixel grid.
const navy = '#0b183f', plum = '#512344', paper = '#fffbdc'
const sun = '#ffda36', red = '#ff414b', sea = '#30e4ed'
const skin = '#ffb276', shade = '#e36a52', blush = '#ff825d', light = '#ffe1a2'
const round = Math.round, sin = Math.sin, cos = Math.cos
function surface(w, h) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}
let pen
function tile(w, h, draw) {
  const before = pen, c = surface(w,h)
  pen = c.getContext('2d')
  pen.imageSmoothingEnabled = false
  draw()
  pen = before
  return c
}
function box(c, x, y, w=1, h=1) {
  pen.fillStyle = c
  pen.fillRect(round(x),round(y),round(w),round(h))
}
function oval(c, x, y, a, b=a) {
  for (let i=-b; i<=b; i++) {
    const k = Math.floor((a+.48)*Math.sqrt(1-(i/(b+.46))**2))
    box(c,x-k,y+i,2*k+1)
  }
}
function line(c, w, ...p) {
  for (let j=2; j<p.length; j+=2) {
    const x=p[j-2], y=p[j-1], dx=p[j]-x, dy=p[j+1]-y
    const steps=Math.max(Math.abs(dx), Math.abs(dy),1)
    for (let i=0;i<=steps;i++) box(c,x+dx*i/steps-(w-1)/2,y+dy*i/steps-(w-1)/2,w,w)
  }
}
function poly(c, ...p) {
  const ys = p.filter((_,i)=>i%2)
  for (let y=Math.floor(Math.min(...ys));y<=Math.max(...ys);y++) {
    const cuts=[]
    for (let i=0;i<p.length;i+=2) {
      const j=(i+2)%p.length, a=p[i+1], b=p[j+1]
      if ((a>y)!==(b>y)) cuts.push(round(p[i]+(p[j]-p[i])*(y-a)/(b-a)))
    }
    cuts.sort((a,b)=>a-b)
    for (let i=0;i<cuts.length;i+=2) box(c,cuts[i],y,cuts[i+1]-cuts[i]+1)
  }
}
function stamp(img, x, y, size=1, face=1, angle=0) {
  pen.save()
  pen.translate(round(x),round(y))
  pen.scale(face,1)
  if (angle) pen.rotate(angle)
  const w=round(img.width*size), h=round(img.height*size)
  pen.drawImage(img,-round(w/2),-round(h/2),w,h)
  pen.restore()
}
function star(x,y,r,c=paper) {
  box(c,x-r,y,r*2+1)
  box(c,x,y-r,1,r*2+1)
  if(r>2) box(c,x-1,y-1,3,3)
}
function bubble(x,y,r,bright=false) {
  const c=bright?'#8ef8ff':'#63dfff88'
  if (r<2) return box(c,x,y,r+1,r+1)
  for(let i=0;i<r*7;i++) box(c,x+cos(i/r)*r,y+sin(i/r)*r)
  box('#ecffff',x-1,y-r+1,Math.max(2,r>>1))
  box('#bbfff9',x-r+1,y-1,1,2)
  box('#8fffffc0',x+1,y+r-1,2)
}
function duck(x,y) {
  oval(navy,x,y,13,12)
  oval('#f28a18',x,y,11,10)
  oval(sun,x,y-2,11,8)
  box('#fff9a4',x-6,y-8,7,2)
  oval(navy,x+10,y+2,7,4)
  oval('#ff7128',x+10,y+2,5,2)
  box('#ffa62e',x+6,y,9,2)
  oval(navy,x+1,y-3,2,3)
  box('#fff',x+1,y-5,2,2)
  box('#ff8054',x-5,y+1,5,2)
}
function plunger(x,y) {
  poly(navy,x-8,y-6,x+5,y-12,x+8,y-19,x+13,y-20,x+21,y+10,x+19,y+14,x+12,y+15,x+8,y+10,x-3,y+9,x-9,y+4)
  poly('#ad2343',x-6,y-4,x+7,y-10,x+10,y-17,x+12,y-17,x+19,y+11,x+14,y+12,x+8,y+7,x-3,y+7,x-6,y+3)
  poly(red,x-6,y-4,x+7,y-10,x+10,y-17,x+12,y-17,x+15,y,x+6,y+3,x-4,y+4)
  line('#ff9979',2,x-3,y-4,x+6,y-8)
  line(plum,2,x+7,y-11,x+13,y+9)
  line('#ff885f',2,x+10,y-15,x+13,y-4)
}

// Uncle Niu. The rear fin, front fin, duck, hair and cheeks move on different beats.
function diver(frame, armed=true, alarm=false) {
  return tile(224,154,()=>{
    pen.translate(107,81)
    const wave=sin(frame*Math.PI/4), kick=round(12*wave)
    function leg(x,y,back) {
      const a=back?'#266aac':'#09bfcf', b=back?'#20447a':'#0871a7'
      line(navy,17,-38,3,x+3,y+5)
      line(back?shade:skin,12,-38,3,x+3,y+5)
      line(shade,4,-44,7,x+3,y+9)
      poly(navy,x+8,y+9,x+3,y+14,x-10,y+6,x-15,y-5,x-33,y-16,x-32,y-24,x-21,y-23,x-6,y-15,x+2,y-3)
      poly(b,x+5,y+8,x+2,y+11,x-9,y+4,x-13,y-6,x-30,y-17,x-30,y-21,x-20,y-20,x-8,y-14,x,y-2)
      poly(a,x+4,y+4,x-5,y+2,x-12,y-10,x-29,y-19,x-21,y-20,x-8,y-13)
      line('#6ffbef',2,x-26,y-20,x-19,y-19,x-11,y-14)
      line(navy,3,x-5,y+6,x+2,y+1)
    }
    leg(-56,-6-kick,true)
    // A battered air cylinder strapped behind the swimmer.
    line(navy,24,-33,-24,6,-29)
    line('#2863a1',19,-33,-24,6,-29)
    line('#7bbdd3',13,-33,-27,6,-32)
    line('#d3faf0',4,-32,-31,6,-36)
    for(const x of [-26,-9]) line(navy,6,x,-34,x+3,-17)
    box(navy,-42,-39,11,6)
    box(red,-40,-39,7,3)
    // Far shoulder, then the heart-print swim shorts.
    line(navy,16,21,7,52,18,66,5)
    line(shade,11,21,7,52,18,66,5)
    leg(-65,10+kick,false)
    oval(navy,-35,5,26,22)
    oval('#b41d4c',-35,5,23,19)
    oval(red,-36,1,21,15)
    line(navy,3,-56,2,-46,12,-43,21)
    for(const [x,y] of [[-48,-6],[-36,9],[-53,7],[-37,-4],[-44,17]]) {
      box(paper,x-2,y-1,5,2)
      box(paper,x-1,y-2,3,5)
      box('#ffac3d',x,y)
    }
    oval(navy,-5,7,32,27)
    oval(shade,-5,6,30,25)
    oval(skin,-2,3,27,24)
    // Duck ring seen foreshortened around the waist.
    poly(navy,-25,-22,-16,-21,-23,-8,-22,9,-12,25,1,29,0,36,-12,39,-27,33,-37,21,-41,4,-40,-10,-35,-19)
    poly('#ec7617',-25,-20,-20,-19,-26,-9,-25,10,-14,26,-2,31,-2,34,-12,36,-25,31,-35,20,-38,4,-38,-10,-33,-17)
    poly(sun,-25,-20,-20,-19,-26,-9,-25,10,-15,26,-9,30,-23,28,-31,19,-36,7,-38,-10,-33,-17)
    line('#fff697',3,-32,-14,-35,-8,-34,3)
    duck(-32,15+round(wave*2))
    line(plum,2,0,25,2,25,3,23)
    // Head, ears and the red snorkel.
    oval(navy,27,-15,34,33)
    oval(shade,27,-15,32,31)
    oval(skin,29,-17,30,29)
    oval(light,28,-34,22,10)
    oval(skin,32,-29,21,11)
    oval('#fff2c7',16,-39,5,2)
    for (let j=0;j<3;j++) {
      const x=10+j*7
      line(navy,3,x+4,-43,x,-51,x-6,-55-j*2,x-12+round(wave*3),-54-j*3)
    }
    line(navy,9,9,-8,-4,-25,-7,-52)
    line('#e52940',5,9,-8,-4,-25,-7,-52)
    line('#ff9067',2,-4,-31,-6,-52)
    box(navy,-14,-61,14,11)
    box(red,-12,-59,10,6)
    box('#ff9b77',-11,-59,7,2)
    box(paper,-9,-48,6,4)
    line(navy,9,0,-18,15,-15)
    line('#254779',4,1,-18,15,-15)
    oval(navy,2,-6,8,9)
    oval(skin,2,-6,6,7)
    line(shade,2,-1,-7,2,-9,4,-5,2,-3)
    // A pair of very unprofessional prescription goggles.
    for(const [x,y,r] of [[24,-18,16],[51,-20,14]]) {
      oval(navy,x,y,r+3,r+2)
      oval('#0388ab',x,y,r,r-1)
      oval('#50f2ee',x,y-2,r,r-3)
      oval(navy,x,y,r-3,r-4)
      oval('#c1f4fa',x,y,r-4,r-5)
      oval('#fffef1',x,y-2,r-5,r-6)
      const px=x+(x===24?5:0), py=y+(alarm?3:2)
      if (frame===7 && !alarm) line(navy,2,x-6,y,x+6,y-2)
      else {
        oval(navy,px,py,alarm?2:3,alarm?2:4)
        box('#fff',px,py-2,2,2)
      }
      box('#ebffff',x-5,y-r+2,8,2)
      box('#ebffff',x-9,y-r+4,4,2)
    }
    oval(navy,39,-4,8,6)
    oval('#fc8065',39,-4,6,4)
    box('#ffccb0',37,-7,5,2)
    oval(blush,16,0,6,3)
    line(plum,2,14,0,15,-2)
    line(plum,2,18,1,19,-1)
    oval(plum,41,8,8,alarm?9:6)
    oval('#ff4456',42,11,5,2)
    box('#fff9dd',37,3,6,2)
    poly(navy,39,0,32,-2,26,1,23,5,33,5,39,2,45,4,53,2,49,-1,44,-2)
    for(let i=0;i<5;i++) box(plum,20+i*3,8+i%2*3,1,2)
    // Arm & absurd fishing tackle.
    const dy=round(wave*2)
    if(armed) {
      line(navy,8,15,37+dy,86,19+dy)
      line('#af5733',4,15,37+dy,86,19+dy)
      line('#ffd475',2,15,36+dy,86,18+dy)
      plunger(87,19+dy)
    }
    line(navy,16,10,14,19,25+dy,38,27+dy)
    line(shade,12,10,14,19,25+dy,38,27+dy)
    line(skin,10,10,13,19,23+dy,38,25+dy)
    oval(navy,42,28+dy,10,9)
    oval(shade,42,28+dy,8,7)
    oval(skin,42,26+dy,8,5)
    line(plum,1,45,27+dy,46,31+dy)
    line(plum,1,41,28+dy,42,32+dy)
    box(light,38,22+dy,7,2)
  })
}
const colors=[
  ['#ff7d27','#ffca44','#d93b28'],['#29d4c3','#aeff94','#0b89a8'],
  ['#ffcf21','#fff7a6','#ef702a'],['#fa548d','#ffa784','#af2867'],
  ['#a176ed','#f2d4ff','#6b3bac'],['#188bf7','#68f5ff','#2847a9'],
  ['#ff7049','#ffd765','#a7265a'],['#48ecbd','#c2ffe6','#11758d']
]
function fish(k,f) {
  return tile(58,44,()=>{
    const [body,hi,lo]=colors[k], t=round(sin(f*Math.PI/4)*3)
    const h=[10,8,13,11,13,7,11,9][k], w=k===5?18:14
    pen.translate(29,22)
    const tail=-24+(f%4===0?3:0)
    poly(navy,-11,-4,tail,-10+t,tail-1,-5+t,tail+2,t,tail-1,5+t,tail,11+t,-11,5)
    poly(lo,-11,-2,tail+1,-7+t,tail+4,t,tail+1,8+t,-10,3)
    line(hi,2,tail+2,-6+t,-14,0,tail+2,6+t)
    poly(navy,-8,-h+2,-6,-h-4,2,-h-6,8,-h+2)
    poly(lo,-6,-h+2,-5,-h-3,1,-h-4,5,-h+2)
    oval(navy,0,0,w+1,h+1)
    oval(lo,0,0,w,h)
    oval(body,0,-1,w,h-2)
    oval(hi,-2,-h+3,8,2)
    oval('#ffeec4',3,h-3,8,2)
    if(k===0 || k===3) {
      for(const x of [-9,0]) {
        line(lo,5,x,-h+3,x-1,1,x+1,h-2)
        line(paper,3,x,-h+2,x-1,1,x+1,h-2)
      }
    } else if(k===1 || k===5) {
      line(hi,2,-w,0,-5,-2,9,2)
      if (k===5) line(navy,2,16,0,27,-3)
    } else if(k===2 || k===4) {
      for(let j=0;j<7;j++) {
        const a=(j+1.9)*.65
        line(navy,2,cos(a)*14,sin(a)*13,cos(a)*18,sin(a)*17)
        box(lo,cos(a)*10,sin(a)*9,2,2)
      }
    } else {
      line(navy,2,3,-8,3,-15,10,-19,17,-17,18,-13)
      oval(hi,18,-13,3)
      box(paper,17,-15,2,2)
    }
    oval(navy,-4,3+t/2,5,3)
    oval(lo,-4,3+t/2,4,2)
    box(hi,-7,2+round(t/2),5)
    oval(navy,8,-3,6,6)
    oval('#fffce8',8,-3,5,5)
    oval(navy,10,-3,2,3)
    box('#fff',10,-5)
    if(k>5) {
      line(navy,2,3,-10,12,-7)
      line(navy,3,6,4,16,2)
      box(paper,9,4,2,3)
      box(paper,13,3,2,3)
    } else {
      oval(navy,14,3,3,2)
      box('#ff6947',13,3,3)
      box('#ff917b',4,3,4,2)
    }
  })
}
function squid(f) {
  return tile(100,106,()=>{
    pen.translate(50,51)
    for(let i=-3;i<=3;i++) {
      const x=i*8, y=round(5*sin(f*.785+i)), end=x*1.55+round(5*cos(f*.785+i))
      for(const [c,w] of [[navy,12],['#af275c',8],['#ff6672',5]])
        line(c,w,x,4,x*1.1,23+y,end,36+y,end+5,34+y)
      box('#ffcd91',end-1,35+y,4,2)
    }
    oval(navy,0,-5,34,29)
    oval('#b91e55',0,-6,31,26)
    oval('#ed3d5c',0,-10,30,22)
    oval('#ff8169',-9,-24,12,4)
    for(const x of [-15,15]) {
      oval(navy,x,-5,13,13)
      oval(paper,x,-5,11,11)
      oval(navy,x-Math.sign(x)*3,-3,4,6)
      line(navy,5,x+Math.sign(x)*12,-17,x-Math.sign(x)*10,-8)
    }
    poly(navy,-18,-43,0,-52,18,-43,18,-27,-18,-27)
    box(sun,-16,-44,32,13)
    box('#f07a33',-16,-34,32,3)
    box(navy,-9,-44,4,6)
    box(navy,5,-44,4,6)
    box(red,-2,-39,5,5)
    oval(navy,0,10,8,7)
    oval('#ffa242',0,10,6,5)
    oval(navy,0,10,3,2)
    line(navy,3,0,20,-5,30,0,36,5,30,0,20)
    line(red,3,0,23,0,32)
  })
}
function jelly(f) {
  return tile(46,48,()=>{
    const dy=round(2*sin(f*.785))
    for(let x=10;x<=36;x+=6) {
      const a=round(4*sin(f*.785+x))
      line(navy,5,x,20,x+a,31,x-a,39+dy)
      line('#ec62eb',3,x,20,x+a,31,x-a,39+dy)
    }
    oval(navy,23,18,17,14+dy)
    oval('#b936c8',23,17,15,12+dy)
    oval('#fe8bdb',23,14,13,8+dy)
    box('#ffefef',16,8-dy,8,3)
    for(const x of [17,29]) line(navy,3,x-2,16,x+2,20,x-2,23)
    line('#fff792',2,36,4,32,10,38,10,34,16)
  })
}
function pickup(chest) {
  return tile(42,42,()=>{
    if(chest) {
      box(navy,4,11,34,24)
      box('#95402f',7,13,28,19)
      box('#e78938',7,14,28,5)
      box(sun,6,20,30,3)
      for(const x of [9,30]) box(sun,x,13,3,19)
      box(navy,16,18,10,10)
      box('#ffb62e',18,19,6,7)
      box(plum,20,21,2,4)
    } else {
      oval(navy,21,21,16)
      oval('#56f8db',21,21,14)
      oval('#008fae',21,21,12)
      box('#ebfffa',18,12,6,18)
      box('#ebfffa',12,18,18,6)
      box('#fff',13,10,6,2)
    }
    star(33,8,3)
  })
}
const cels=maker=>Array.from({length:8},(_,i)=>maker(i))
const uncle=cels(i=>diver(i)), scared=cels(i=>diver(i,true,true))
const creatures=colors.map((_,k)=>cels(f=>fish(k,f)))
creatures.push(cels(squid),cels(jelly),[pickup(false)],[pickup(true)])
