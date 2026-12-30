// Integer drawing primitives for the low resolution landscape and sprites.
// Small cached canvases keep the intricate scenery out of the animation loop.
const $ = id => document.getElementById(id)
const screenArt = $('view')
let ctx = screenArt.getContext('2d', {alpha:false})
const ink = '#172039', cream = '#fff7d7'
const floor = Math.floor, round = Math.round, sin = Math.sin, cos = Math.cos
const clamp = (n,lo,hi) => Math.max(lo, Math.min(n,hi))
function dice(seed) {
  return () => {
    seed = (Math.imul(seed,1664525)+1013904223)>>>0
    return seed/4294967296
  }
}
function sheet(w,h,paint) {
  const old = ctx, canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  ctx = canvas.getContext('2d')
  ctx.imageSmoothingEnabled = false
  paint()
  ctx = old
  return canvas
}
function rect(x,y,w,h,c) {
  ctx.fillStyle = c
  ctx.fillRect(round(x),round(y),round(w),round(h))
}
function line(x,y,u,v,c,size=1) {
  const n = Math.max(1,Math.abs(u-x),Math.abs(v-y))
  for (let i=0;i<=n;i++) rect(x+(u-x)*i/n,y+(v-y)*i/n,size,size,c)
}
function orb(x,y,w,h,c) {
  for (let j=-h;j<=h;j++) {
    const d = round(w*Math.sqrt(1-j*j/((h+.3)*(h+.3))))
    rect(x-d,y+j,d*2+1,1,c)
  }
}
function poly(c,...p) {
  const ys = p.filter((_,i)=>i%2)
  for (let y=Math.min(...ys);y<Math.max(...ys);y++) {
    const cross=[]
    for (let i=0,j=p.length-2;i<p.length;j=i,i+=2) {
      const a=p[i+1], b=p[j+1]
      if ((a>y)!==(b>y)) cross.push(round(p[i]+(p[j]-p[i])*(y-a)/(b-a)))
    }
    cross.sort((a,b)=>a-b)
    for (let i=0;i<cross.length;i+=2) rect(cross[i],y,cross[i+1]-cross[i],1,c)
  }
}
function stamp(img,x,y,size=1,face=1) {
  ctx.save()
  ctx.translate(round(x),round(y))
  ctx.scale(size*face,size)
  ctx.drawImage(img,0,0)
  ctx.restore()
}
function sprite(w,h,paint,border=ink,weight=1) {
  const pic=sheet(w,h,paint)
  return sheet(w,h,()=>{
    for (let x=-weight;x<=weight;x++) for (let y=-weight;y<=weight;y++) {
      if (Math.abs(x)+Math.abs(y)<=weight+1) ctx.drawImage(pic,x,y)
    }
    ctx.globalCompositeOperation='source-in'
    rect(0,0,w,h,border)
    ctx.globalCompositeOperation='source-over'
    ctx.drawImage(pic,0,0)
  })
}
function sparkle(x,y,s,c='#fffedd') {
  rect(x-s,y,2*s+1,1,c)
  rect(x,y-s,1,2*s+1,c)
  if (s>=3) rect(x-1,y-1,3,3,c)
}
function shade(x,y,r,c) {
  const g=ctx.createRadialGradient(x,y,0,x,y,r)
  g.addColorStop(0,c)
  g.addColorStop(1,c.slice(0,7)+'00')
  rect(x-r,y-r,r*2,r*2,g)
}
function gem(x,y) {
  poly('#322560',x,y-11,x+9,y,x,y+12,x-9,y)
  poly('#00dafa',x,y-9,x+7,y,x,y+9,x-7,y)
  poly('#fffde5',x,y-9,x,y,x-7,y)
  poly('#346cff',x+7,y,x,y+9,x,y)
  rect(x-2,y-2,4,4,'#8cffff')
}
function wing(x,y,d,t) {
  for (let i=0;i<3;i++) {
    const w=13-i*3
    const h=t-i*2
    for (let j=0;j<w;j++) {
      const v=y+i*3-round(h*(j/w)**2)
      rect(x+j*d,v,1,5,'#486cb1')
      rect(x+j*d,v,1,4,'#bdedff')
      rect(x+j*d,v,1,j<w-2?3:2,'#fffde3')
    }
  }
}
const spirit = sprite(25,25,()=>{
  poly('#e87816',12,2,16,9,23,10,17,16,18,23,12,20,5,23,6,16,1,10,9,9)
  poly('#ffdc38',12,2,16,9,23,10,16,15,17,21,12,18,6,21,7,15,2,10,9,9)
  line(9,9,12,4,'#fffde4',2)
  rect(4,10,5,1,'#fffed3')
  for (const x of [9,14]) rect(x,11,2,5,ink)
  rect(7,15,2,1,'#ff7760')
  rect(16,15,2,1,'#ff7760')
},'#773442')
function starling(x,y,t,scale=1) {
  shade(x,y,23*scale,'#ffed8288')
  ctx.save()
  ctx.translate(round(x),round(y))
  ctx.scale(scale,scale)
  for (const d of [-1,1]) wing(d*7,-2,d,round(sin(t*12)*4)+4)
  stamp(spirit,-12,-12)
  ctx.restore()
}

// Draw the same little king at both title and play scales. Hair, scarf,
// sword, boots and hands occupy separate planes for the run and strike poses.
const gold='#ffb922', hi='#ffef81', bronze='#b44a23'
function crown(x,y) {
  ctx.save()
  ctx.translate(x,y)
  poly(bronze,0,2,6,5,10,0,15,5,21,2,19,13,2,13)
  poly(gold,0,2,6,5,10,0,15,5,21,2,18,10,3,10)
  rect(2,10,17,2,hi)
  line(0,2,3,9,hi,2)
  rect(9,1,2,4,'#fffeb5')
  orb(10,8,3,3,bronze)
  poly('#19d6ff',10,5,13,8,10,11,8,8)
  rect(9,6,2,2,'#edffff')
  rect(16,6,2,2,'#fff383')
  ctx.restore()
}
const heads = [false,true].map(blink=>sprite(47,49,()=>{
  // Copper hair, shadow curls and a small ear.
  const dark='#722737', mid='#c44a23', hot='#ff8527', lit='#ffc23d'
  poly(dark,5,23,3,14,13,17,13,11,26,12,38,17,44,24,41,24,46,31,41,31,43,35,39,36,37,43,30,45,17,45,11,42,10,46,6,40,2,40,5,34,1,33,5,29,1,25)
  poly(mid,4,16,15,19,21,12,33,16,40,21,38,22,45,29,39,28,40,34,34,32,29,41,23,39,13,40,6,38,9,32,3,32,8,26,3,25,8,23)
  orb(26,33,13,12,'#e88547')
  orb(27,34,12,10,'#ffce81')
  rect(33,30,6,10,'#ffe6a1')
  rect(23,41,11,2,'#ffe8ab')
  orb(13,36,4,4,dark)
  orb(13,36,3,3,'#f79855')
  rect(12,35,3,1,'#b24229')
  // Oversized eyes with strong brows visible even at play size.
  for (const x of [22,34]) {
    if (blink) rect(x,37,4,1,ink)
    else {
      rect(x-1,32,6,7,'#ffffdf')
      rect(x,31,4,8,ink)
      rect(x+1,36,2,2,'#733442')
      rect(x,32,2,2,'#ffffff')
    }
  }
  line(20,29,25,31,dark,2)
  line(34,31,38,29,dark,2)
  rect(17,38,4,2,'#ff9e66')
  rect(37,38,2,1,'#ff9e66')
  rect(29,40,3,1,'#a3443c')
  poly(dark,8,23,17,18,37,18,44,27,37,25,39,29,32,26,28,31,26,27,21,30,21,27,17,36,14,32,11,34)
  poly(hot,6,17,15,20,17,12,31,14,36,18,42,23,37,22,42,26,33,24,34,21,29,28,26,24,21,28,23,23,16,33,16,29,12,31,12,27,6,30,10,24,5,24,11,22)
  poly(lit,6,17,16,20,13,22,10,21)
  line(12,24,17,21,lit,2)
  line(21,20,28,18,lit,2)
  rect(30,18,3,3,hi)
  rect(34,20,2,1,lit)
  rect(11,24,3,1,hi)
  poly(ink,7,6,14,9,19,3,24,8,32,4,30,17,21,18,10,18)
  crown(9,4)
},ink,2))
const body = sprite(28,23,()=>{
  poly('#142859',7,2,19,2,26,19,3,19)
  poly('#157bce',8,2,19,2,22,16,5,16)
  rect(14,5,4,12,'#4ae7e3')
  rect(18,6,2,10,'#ffffff')
  rect(6,11,17,4,'#7b332d')
  rect(14,11,6,5,gold)
  rect(15,12,3,2,'#81452a')
  rect(4,16,20,2,hi)
  rect(4,18,20,2,bronze)
  orb(9,6,6,4,'#ff4536')
  rect(7,3,16,4,'#ef302e')
  rect(12,6,10,3,'#ad1f39')
  rect(9,3,12,1,'#ff9649')
})
const shoe = sprite(15,13,()=>{
  rect(3,1,7,8,'#263663')
  rect(2,5,9,6,'#833931')
  rect(9,7,4,4,'#b6572c')
  rect(3,5,8,2,'#eb8843')
  rect(8,5,2,3,hi)
  rect(2,10,11,1,'#ffb355')
})
const fist = sprite(13,13,()=>{
  orb(6,6,5,5,'#973831')
  rect(3,3,7,6,'#d9672b')
  rect(4,3,5,2,'#ffb453')
  rect(2,4,3,6,gold)
  rect(2,4,2,3,hi)
})
const sword = sprite(23,63,()=>{
  rect(10,46,4,14,'#8f4434')
  rect(9,56,6,4,gold)
  poly('#3862a7',11,2,18,13,17,44,6,44,5,13)
  poly('#fffde0',11,2,17,13,16,42,6,42,6,13)
  poly('#59dfff',11,6,15,14,14,41,8,41,8,14)
  poly('#1a82e3',11,8,11,42,14,42,15,14)
  rect(10,14,1,22,'#eaffff')
  line(7,24,13,18,'#ffffff',2)
  line(7,29,14,22,'#9bffff')
  poly(bronze,1,39,6,42,11,38,17,42,22,39,21,46,12,51,2,46)
  poly(gold,1,38,6,41,11,37,17,41,22,38,21,44,12,49,2,44)
  rect(3,41,16,2,hi)
  orb(11,44,4,4,bronze)
  orb(11,43,3,3,'#16d6ff')
  rect(10,41,2,2,'#ffffff')
},ink,2)
function hero(x,y,face,size,t,pose={}) {
  const run=pose.grounded && Math.abs(pose.vx)>20, air=pose.grounded===false
  const stride=run?sin(t*20):air?1:0
  const bob=round(run?Math.abs(stride)*2:sin(t*3))
  const attack=pose.slash>12
  ctx.save()
  ctx.translate(round(x),round(y))
  ctx.scale(face*size,size)
  for (let i=1;i>=0;i--) {
    const d=i?1:-1
    stamp(shoe,d*stride*6,-12-Math.max(0,-stride*d*6)-Number(air)*3,1,i?1:-1)
  }
  ctx.translate(0,bob)
  for (let pass=0;pass<2;pass++) {
    for (let i=0;i<=46;i++) {
      const v=-22-round(i*.46+sin(i*.19-t*6)*i*.12)
      const w=i>35?Math.max(1,10-(i-36)*.8):9
      if (!pass) rect(-i-9,v-1,3,w+3,ink)
      else {
        rect(-i-8,v,1,w,'#b9213c')
        rect(-i-8,v,1,w*.7,'#f6382b')
        rect(-i-8,v,1,2,'#ff9252')
      }
    }
  }
  stamp(body,-14,-25)
  stamp(fist,-19,-17-stride*3)
  stamp(heads[Number(t%4.4<.11)],-23,-63)
  ctx.save()
  ctx.translate(attack?19:15,attack?-18:-12)
  let angle=pose.title?2.09:run?1.08:0.69
  if (attack) {
    const len=pose.combo===3?24:16
    const p=1-(pose.slash-12)/len
    angle=(pose.combo===2?1-p:p)*3.2-.38
  }
  ctx.rotate(angle)
  stamp(sword,-11,-52)
  if (pose.title) sparkle(-3,-40,round(2+2*sin(t*4)))
  ctx.restore()
  stamp(fist,attack?12:9,attack?-24:-18)
  ctx.restore()
}
