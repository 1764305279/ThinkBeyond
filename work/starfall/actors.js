// Every sprite is made locally. Each guardian has a silhouette and palette
// that also appears on the chapter selection screen.
const blob=sprite(32,30,()=>{
  rect(15,6,2,8,'#33633c')
  poly('#53b91b',16,9,13,4,6,3,8,8)
  poly('#a4ef48',16,9,18,2,25,2,23,7)
  rect(19,3,4,1,'#ffff8b')
  orb(16,22,14,6,'#157475')
  orb(16,19,12,8,'#36ba51')
  orb(16,17,10,6,'#90eb39')
  rect(7,14,5,2,cream)
  rect(10,12,5,1,cream)
  for(const x of [12,21]) rect(x,17,3,6,ink)
  rect(9,22,3,2,'#fb806c')
  rect(24,22,3,2,'#fb806c')
  rect(16,23,4,1,ink)
})
const batFrames=[0,1].map(flap=>sprite(45,28,()=>{
  for(const d of [-1,1]) {
    const f=flap?16:1
    poly('#463797',22,15,22+d*13,f+1,22+d*21,f,22+d*17,f+7,22+d*17,f+11,22+d*12,f+9,22+d*7,22)
    line(22+d*7,14,22+d*17,f+3,'#c79fff',2)
    poly('#452471',22+d*5,17,22+d*10,3,22,10)
  }
  orb(22,16,9,8,'#6b49b9')
  orb(22,18,8,6,'#3a225f')
  for(const x of [17,24]) {
    rect(x,14,4,4,'#ffe22a')
    rect(x+1,21,2,4,'white')
  }
}))
const wizard=sprite(38,43,()=>{
  poly('#572490',12,20,23,20,30,39,14,37,5,40)
  poly('#bd60f1',15,20,21,21,27,36,17,33,9,37)
  orb(18,20,10,9,'#1b1841')
  for(const x of [17,23]) rect(x,18,2,5,'#ffdb26')
  poly('#712aaf',4,4,16,2,25,9,27,13,32,17,2,17,8,13,14,7)
  poly('#d985fe',15,3,25,10,10,11,16,7)
  rect(8,11,18,3,gold)
  rect(16,10,6,5,'#f34156')
  rect(31,19,2,21,'#f69648')
  orb(32,17,4,5,'#fc424b')
  rect(30,15,4,3,'#fff89d')
})
const guardianColors=[
  ['#245053','#5f9463','#bfda55','#fff294'],
  ['#852348','#ee4733','#ff9438','#fff578'],
  ['#3b2575','#7650cf','#ce8cff','#9affff'],
  ['#4a263d','#9e3757','#fb542e','#ffb33f'],
  ['#331560','#5533b4','#ab5dff','#fe58a0']
]
const guardians=guardianColors.map(([dark,mid,light,glow],i)=>sprite(98,86,()=>{
  for(const d of [-1,1]) {
    const x=49+d*22
    if(i===3 || i===4) {
      poly(dark,x,59,x+d*6,23,x+d*23,10,x+d*18,30,x+d*23,57,x+d*10,49)
      poly(mid,x,42,x+d*19,16,x+d*13,31,x+d*20,51,x+d*10,44)
      line(x,42,x+d*19,16,light,2)
    }
    rect(x-7,61,15,20,dark)
    rect(x-9,73,22,8,mid)
    rect(x-9,75,22,3,light)
    rect(x-10,80,24,3,ink)
  }
  orb(49,52,27,23,dark)
  orb(49,49,24,18,mid)
  for (let j=0;j<3;j++) {
    const w=17-j*2
    poly(dark,49-w,53+j*5,49,57+j*5,49+w,53+j*5,49+w-2,56+j*5,49,60+j*5,49-w,56+j*5)
  }
  for(const d of [-1,1]) {
    const x=49+d*28
    orb(x,51,13,16,dark)
    orb(x,46,14,11,mid)
    line(x-8,44,x+6,40,light,3)
    orb(x+d*2,64,12,10,ink)
    orb(x+d*2,63,10,9,dark)
    for(let j=-1;j<=1;j++) rect(x+d*2+j*6-2,58,4,8,mid)
    rect(x+d*2-7,57,15,3,light)
    if(i===1) {
      for(let j=0;j<4;j++) {
        const z=x+j*d*2
        poly(light,z,42-j*2,z-d*7,25-j*6,z+d*7,19+j*6)
      }
    }
    if(i!==2) {
      poly(dark,x,37,x-d*14,24,x+d*6,22,x+d*12,8,x+d*10,30)
      poly(light,x,32,x-d*6,24,x+d*6,23,x+d*12,8,x+d*8,27)
    }
  }
  orb(49,33,24,21,dark)
  orb(49,30,22,19,mid)
  orb(51,37,19,12,ink)
  for(const d of [-1,1]) {
    const x=51+d*9
    line(x-4*d,38,x+4*d,34,glow,3)
    line(x-2*d,43,x+3*d,40,mid,1)
  }
  poly(light,29,28,35,17,49,12,64,16,70,27,51,21)
  if(i===0) {
    const rng=dice(19)
    shrub(45,16,16,rng,['#23484a','#55983f','#8ed631','#ffef89'])
    flower(42,6,1)
    flower(49,7,0)
  } else if (i===2) {
    poly(dark,15,28,26,21,46,3,66,4,56,9,71,22,84,28)
    rect(29,19,41,4,light)
    rect(22,26,55,3,mid)
  } else if (i===4) {
    ctx.save()
    ctx.translate(31,1)
    ctx.scale(1.8,1.72)
    crown(0,0)
    ctx.restore()
  } else {
    poly(dark,37,12,48,3,64,11,52,34)
    poly(glow,43,13,49,7,57,12,51,26)
  }
  orb(51,55,6,6,ink)
  poly(glow,51,49,56,55,51,61,46,55)
  rect(49,52,3,4,cream)
},'#1e172e',2))

function renderMob(e,x,y,t,level) {
  const boss=e.kind==='boss', bat=e.kind==='bat'
  const img=boss?guardians[level-1]:bat?batFrames[floor(t*9)%2]:e.kind==='mage'?wizard:blob
  const k=boss?.88:1
  if (boss || !bat && e.y===420) orb(x,y,boss?30:13,3,'#14234570')
  const bob=round(1.5*sin(t*7+e.x*.003))
  const top=y-img.height*k+1+bob
  if (e.timer<27 && (boss || e.kind==='mage')) {
    const rush=boss && e.action%2===0
    shade(x,y-28,47,'#ff2146aa')
    if (rush) {
      rect(x,y-3,e.face*155,3,'#f62837b0')
      for(let i=1;i<6;i++) {
        const u=x+e.face*(i*25+round(t*72)%25)
        line(u,y-10,u+e.face*5,y-6,'#fffa68',2)
        line(u,y-2,u+e.face*5,y-6,'#fffa68',2)
      }
    }
    orb(x,top-12,7,8,'#a71d36')
    rect(x-1,top-18,3,7,'#ffeb76')
    rect(x-1,top-9,3,3,cream)
  }
  if (e.flash>4) ctx.filter='brightness(260%) saturate(0)'
  stamp(img,x-e.face*img.width*k/2,top,k,e.face)
  ctx.filter='none'
  if (!boss && e.hp<e.max) {
    rect(x-12,top-6,24,4,ink)
    rect(x-11,top-5,22*e.hp/e.max,2,'#fa4652')
  }
}
function drawObject(o,x,t) {
  const y=o.y/2
  if(o.kind==='spikes') {
    for(let i=-2;i<=2;i++) {
      const u=x+8*i
      poly('#5f263e',u-5,y,u,y-15,u+5,y)
      poly('#fff2b3',u-3,y-2,u,y-13,u+3,y-2)
      poly('#ff5b48',u,y-13,u+3,y-2,u,y)
    }
    rect(x-21,y-2,43,3,'#ba2936')
  } else if(o.kind==='spring') {
    mushroom(x,y,1.75)
    for(const d of [-1,1]) line(x,y-35+round(sin(t*6)*2),x+d*5,y-30+round(sin(t*6)*2),cream,2)
  } else if(o.kind==='gem') {
    shade(x,y,23,'#98fffcbe')
    gem(x,y+round(sin(t*5)*2))
    sparkle(x+6,y-8,round(2+sin(t*5)))
  } else {
    const w=round(2+3*Math.abs(cos(t*4+o.x*.014)))
    const v=y+round(2*sin(t*5+o.x*.03))
    orb(x,v,w+1,7,'#92432c')
    orb(x,v,w,6,'#ffae13')
    orb(x-1,v-1,w-1,5,'#ffe549')
    rect(x-1,v-3,2,7,'#f6900c')
    rect(x-2,v-4,3,1,cream)
  }
}
function beacon(x,y,lit,t) {
  rect(x-3,y-53,5,54,ink)
  rect(x-2,y-52,2,52,gold)
  orb(x,y-55,4,4,bronze)
  orb(x,y-56,3,3,hi)
  for(let i=0;i<32;i++) {
    const dy=round(sin(t*6-i*.18)*2)
    rect(x+2+i,y-50+dy,1,19-round(i*.38),lit?'#20dacc':'#da3452')
    rect(x+2+i,y-50+dy,1,2,lit?'#d9ffff':'#ff945c')
  }
  sparkle(x+11,y-43,4,cream)
}
function gate(x,y,open,t) {
  const c=open?'#42fff4':'#914cb3'
  orb(x,y-48,28,28,ink)
  rect(x-28,y-48,57,49,ink)
  orb(x,y-48,21,21,c)
  rect(x-21,y-48,43,48,c)
  shade(x,y-34,48,open?'#e2ffffdd':'#2a1259f0')
  for(const d of [-1,1]) {
    for(let j=0;j<6;j++) {
      rect(x+25*d-5,y-10*j-9,11,9,'#7276ab')
      rect(x+25*d-5,y-10*j-9,8,6,'#c2ccea')
      rect(x+25*d-5,y-10*j-9,9,1,cream)
    }
  }
  if(open) {
    for(let j=0;j<12;j++) sparkle(x+round(16*sin(j*3+t)),y-(j*9+t*27)%59,2)
  } else {
    orb(x,y-40,8,9,gold)
    orb(x,y-40,5,6,ink)
    rect(x-11,y-39,22,16,bronze)
    rect(x-10,y-39,20,13,gold)
    rect(x-2,y-35,4,7,ink)
  }
  gem(x,y-72)
}
