// Palettes run from sky to cloud shadows, distant hills and the foreground.
const lands=[
  ['晴风草原','苔甲巨灵','#258bf2','#60dafa','#fff5c9','#ffffff','#c6f7ff','#89d4fc','#73c6eb','#50afd0','#298d9f','#155870','#217658','#53b938','#a1e633','#fff475'],
  ['落日枫谷','赤焰狮王','#9a5bd1','#ff8c70','#ffed91','#fff6c2','#ffc38d','#f78177','#e98b82','#ce5970','#93436b','#65345f','#a93432','#f66124','#ffb521','#ffeb73'],
  ['月影秘林','幻月术士','#281663','#5638b0','#e392ff','#c0b4ff','#9386eb','#6554bb','#7956b6','#4e409b','#2b3675','#192952','#264988','#1c87b8','#29dace','#9fffb2'],
  ['熔岩断崖','黑曜龙将','#431b46','#c33b49','#ffb253','#ffb26a','#f5664b','#e34a41','#c4444c','#9a3548','#662741','#461937','#852436','#c73730','#f96929','#ffcf57'],
  ['星冠王城','噬星魔王','#151345','#2147ac','#fa8bdd','#ffcaf4','#cc8be6','#9865cf','#985dc0','#5340a7','#38317c','#26265e','#4649ae','#6f69dc','#9fb2ff','#fdffcb']
]
let W=480,H=270,land=lands[0],backdrop,farHills,nearHills,clouds,castle,cliff,grove,leaves,stageStrips=[]
function cloudShape(seed) {
  return sheet(185,70,()=>{
    const rng=dice(seed)
    const p=[[78,35,34,32],[107,42,22,21],[44,45,23,19],[25,54,18,10],[137,51,25,14]]
    for(let i=0;i<40;i++) {
      const x=10+floor(rng()*155)
      p.push([x,59-floor(rng()*9),floor(rng()*11+4),floor(3+rng()*8)])
    }
    for (let i=2;i>=0;i--) {
      const col=land[5+i]
      for(const [x,y,w,h] of p) orb(x-i*2,y+i*4,w,h,col)
    }
    for(const [x,y,w,h] of p.slice(0,5)) {
      orb(x+4,y+8,w-2,h-3,land[6])
      orb(x-3,y-1,w-4,h-3,land[5])
    }
    for(let i=0;i<48;i++) {
      const x=floor(rng()*154),y=floor(rng()*16)+51
      if(i<16) orb(x+12,y,6+floor(rng()*8),3+floor(rng()*6),land[6])
      rect(x,y,5+floor(rng()*25),1,i%4?land[6]:land[5])
    }
  })
}
function spire(x,y,w,h,pitch,flag=false) {
  const wall='#fff1c0',shadow='#acacdc',frame='#5366aa',roof='#367aea'
  rect(x-w,y-h,w*2,h,shadow)
  rect(x-w+1,y-h,w+1,h,wall)
  for (let i=0;i<h-5;i+=9) {
    rect(x-2,y-h+4+i,2,4,frame)
    if(w>5) rect(x+3,y-h+4+i,1,3,frame)
  }
  rect(x-w-1,y-h-2,w*2+2,5,frame)
  rect(x-w-1,y-h-2,w*2+2,3,wall)
  rect(x-w-1,y-h+2,w*2+2,1,'#f2ae74')
  poly(frame,x,y-h-pitch,x+w+2,y-h-2,x-w-2,y-h-2)
  poly(roof,x,y-h-pitch,x,y-h-2,x-w-2,y-h-2)
  line(x-1,y-h-pitch+2,x-w,y-h-4,'#8defff')
  if(flag) {
    rect(x,y-h-pitch-9,1,10,frame)
    rect(x,y-h-pitch-10,2,2,'#ffeb73')
    poly('#ed3958',x+1,y-h-pitch-8,x+13,y-h-pitch-6,x+1,y-h-pitch-3)
  }
}
function keep() {
  return sheet(166,145,()=>{
    const rng=dice(210)
    for(let i=0;i<7;i++) {
      const x=27+i*17
      spire(x,104,5,round(rng()*21)+13,round(rng()*12)+11,i%2===0)
    }
    spire(80,95,10,50,31,true)
    spire(60,98,6,39,24)
    spire(99,94,7,41,24,true)
    spire(112,99,5,26,19)
    rect(44,78,66,27,'#ffffcf')
    rect(44,78,66,6,'#997abe')
    for(let x=46;x<110;x+=6) rect(x,75,3,5,'#ffffcb')
    for(const x of [45,113]) spire(x,103,7,22,19,true)
    spire(79,104,12,19,19)
    orb(79,98,5,6,'#65518f')
    rect(74,99,11,6,'#65518f')
    for(let i=0;i<49;i++) {
      const x=16+floor(rng()*134),h=round((1-Math.abs(x-82)/78)*(12+rng()*27))
      rect(x,103,6,h,land[8+i%3])
      rect(x,104,2,h-1,land[9])
    }
    for(let i=0;i<90;i++) {
      const x=floor(rng()*140)+12
      const y=round(102-10*Math.abs(x-82)/75*rng())
      orb(x,y,6,5,land[10])
      orb(x,y-3,5,4,land[12])
      rect(x-3,y-6,6,2,land[14])
    }
    for (const [x,w] of [[33,8],[101,13],[120,4]]) {
      rect(x,101,w,44,'#4bd6fa')
      rect(x,101,2,44,'#e1ffff')
      rect(x+w-2,101,2,44,'#95faff')
      rect(x-1,100,w+2,3,'#c3fff5')
    }
  })
}
function hillLayer(id) {
  return sheet(600,H,()=>{
    const rng=dice(332+id),base=H*(.69+id*.084)
    const spread=id===0?60:39
    for(let i=0;i<82;i++) {
      const x=round(rng()*600),y=round(base+(sin(x/32+id)+cos(x/15)*.36)*spread*.55+rng()*14)
      const width=round(rng()*19)+15
      for(const xx of [x-600,x,x+600]) {
        const c=land[8+id]
        orb(xx,y,width,round(width*.65),c)
        rect(xx-width,y,width*2+1,H-y,c)
        if(id===0) {
          rect(xx-width+2,y,6,H-y,land[7])
          rect(xx-width+12,y+9,2,H-y,land[7])
        }
        if(id>0) {
          for(let j=-1;j<2;j++) {
            const bx=xx+j*7,by=y-round(width*.6)-j*4
            poly(c,bx-5,by+6,bx,by-16,bx+5,by+6)
            rect(bx-1,by,2,25,c)
          }
        }
      }
    }
  })
}
// Clusters of irregular, highlighted leaves surround rocks, trees and islands.
function shrub(x,y,w,rng,colors=land.slice(11)) {
  for(let j=0;j<3;j++) {
    for(let i=0;i<w*1.35;i++) {
      const u=round((rng()*2-1)*w), v=round((.2-j*.25)*w+u*u/w*.32+rng()*w*.32)
      const s=round(w*(.06+rng()*.18))
      orb(x+u,y+v,s,Math.max(1,round(s*.78)),colors[j])
      if(j===2) rect(x+u-1,y+v-s-1,s+1,2,colors[3])
    }
  }
}
function flower(x,y,type) {
  const c=['#fffdea','#ff6680','#ffe234','#86eeff'][type%4]
  rect(x,y,1,6,land[11])
  rect(x-2,y+3,2,1,land[12])
  rect(x+1,y+2,2,1,land[13])
  rect(x-2,y-1,5,3,c)
  rect(x-1,y-2,3,5,c)
  rect(x,y,2,2,type%4===2?'#ef7034':'#ffb329')
}
function mushroom(x,y,size) {
  ctx.save()
  ctx.translate(x,y)
  ctx.scale(size,size)
  rect(-2,-8,5,9,'#c17656')
  rect(-2,-6,4,6,cream)
  orb(0,-9,8,4,'#882440')
  orb(-1,-11,7,5,'#fa3a35')
  rect(-5,-14,5,3,cream)
  rect(3,-12,3,3,'#ffbd75')
  rect(-7,-10,2,2,'#fff47e')
  ctx.restore()
}
function terrain(w,h,seed,thin=false) {
  const rng=dice(seed+116)
  return sheet(w+16,h+56,()=>{
    ctx.translate(8,48)
    const rock=land===lands[0]?['#382442','#603650','#975250','#bc7253','#fca654']:['#281c41',land[11],land[10],land[9],land[8]]
    rect(0,0,w,h,rock[0])
    for(let row=0;row<h/9;row++) {
      for(let x=1+round(rng()*4);x<w-7;) {
        const n=Math.min(w-1-x,round(7+rng()*13))
        const y=row*9+2
        const c=rock[1+floor(rng()*2)]
        rect(x+1,y,n-1,8,c)
        rect(x,y+2,n-1,5,c)
        rect(x+1,y,n-4,1,rock[3])
        rect(x+2,y+2,3,1,rock[3])
        rect(x+n-5,y+6,4,2,rock[1])
        x+=n+1
      }
    }
    rect(0,0,w,6,land[11])
    for(let i=0;i<w-4;i+=3) {
      const d=round(rng()*(thin?5:10))
      rect(i,1,5,d+7,rock[0])
      rect(i,0,5,d+5,land[11])
      rect(i,0,4,round(d*.7)+4,land[12])
      rect(i,-2,5,5,land[13])
      rect(i,-2,4,1,land[15])
      if (rng()<.57) {
        const j=round(rng()*4)+1
        rect(i,-2-j,2,j,land[13])
        rect(i-1,-3-j,2,2,land[14])
      }
      if (rng()<.045 && i>13 && i<w-13) {
        const len=round(rng()*21)+9
        rect(i,4,1,len,land[11])
        for(let k=4;k<=len;k+=4) rect(i+(k%8?1:-3),k+1,3,3,land[11+(k/4%3)])
      }
    }
    for(let x=14;x<w-8;x+=round(13+rng()*64)) {
      if (!thin && rng()<.45) shrub(x,-9,8,rng)
      flower(x,-6-round(rng()*5),floor(rng()*4))
      if (rng()<.63) flower(x+6,-8,floor(rng()*4))
    }
  })
}
function scenery(level,menu,platforms=[]) {
  land=lands[level-1]
  const rng=dice(level*42)
  backdrop=sheet(W,H,()=>{
    const sky=ctx.createLinearGradient(0,0,0,H*.77)
    for(const [offset,col] of [[0,2],[.49,3],[1,4]]) sky.addColorStop(offset,land[col])
    rect(0,0,W,H,sky)
    if(level>2) {
      for(let i=0;i<W*.34;i++) sparkle(round(rng()*W),round(rng()*H*.6),i%13===0?1:0,land[6])
      const x=round(W*.72),y=round(H*.28)
      shade(x,y,70,land[4]+'96')
      orb(x,y,24,24,land[5])
      if (level===3) orb(x+9,y-7,22,22,land[2])
    }
    if(level===1) {
      for (const [x,w] of [[360,21],[398,9],[435,42],[475,8],[520,16]]) {
        poly('#eeffff1c',x,0,x+w,0,x-180+w*2,H,x-190,H)
      }
    }
  })
  clouds=[cloudShape(2),cloudShape(5),cloudShape(9)]
  farHills=hillLayer(0)
  nearHills=hillLayer(1)
  castle=keep()
  grove=groveLayer(level)
  stageStrips=platforms.map((p,i)=>terrain(p.w/2,p.shelf?14:Math.max(90,H-p.y/2+1),i,p.shelf))
  if (!menu) return
  const cw=round(W*.52)
  cliff=sheet(cw+46,Math.max(196,H*.46+78),()=>{
    for(let i=3;i>=0;i--) shrub(cw-i*16,42+i*5,30-i*3,rng)
    stamp(terrain(cw+4,Math.max(110,H*.46),3434),10,30)
    for (let i=0;i<52;i++) flower(23+round(rng()*(cw-10)),round(61+rng()*13),i)
    for (let i=0;i<5;i++) mushroom(cw-6-i*9,73,1+(i%2)*.7)
    for(let i=0;i<9;i++) shrub(25+round(rng()*cw),125+round(rng()*23),19,rng)
  })
  leaves=sheet(W,H,()=>{
    const deep=['#112e49','#145358','#188064','#2ea959']
    for (let i=0;i<7;i++) shrub(i*15,H-round(rng()*24)+i*5,18,rng,deep)
    for(let i=0;i<5;i++) shrub(W-7-i*27,H+10+i*3,25,rng,deep)
    for(let i=0;i<6;i++) shrub(-7+i*15,-1-i*4,12,rng)
    for(let i=0;i<5;i++) shrub(W-i*14,-6-i*5,12,rng)
    for(let i=0;i<5;i++) flower(7+i*11,H-5-round(rng()*10),i)
    mushroom(12,H-8,1.35)
    mushroom(27,H-4,.8)
  })
}
function world(t,cam,menu,portrait=false) {
  stamp(backdrop,0,0)
  for(let i=0;i<11;i++) {
    const x=((i*131-cam*.05-t*(2+i%4))%(W+210)+W+210)%(W+210)-190
    const y=H*(.015+(i*7%13)*.038)
    const scale=[.44,.88,.61,.25,1.23,.35,.5,.34,.27,.93,.68][i]
    ctx.globalAlpha=land===lands[0]?1:.65
    stamp(clouds[i%3],x,y,scale)
  }
  ctx.globalAlpha=1
  if (menu) {
    const x=round(W*(portrait?.77:.553)),y=round(H*(portrait?.14:.02)),scale=portrait?.62:.81
    for (const [u,w] of [[33,8],[101,13],[120,4]]) {
      const xx=round(x+(u-80)*scale)
      rect(xx,y+round(140*scale),w*scale,H,'#95edff')
      rect(xx,y+round(140*scale),1,H,'#ecffff')
      for(let k=0;k<12;k++) rect(xx+round(w*scale*.4),y+round(140*scale)+(t*46+k*16)%186,1,6,'#e6ffff')
    }
    stamp(castle,x-80*scale,y,scale)
  } else {
    ctx.globalAlpha=.79
    stamp(castle,W*.72-cam*.032,H*.062,.91)
    ctx.globalAlpha=1
  }
  for(let i=0;i<6;i++) {
    const x=round((W+20-(t*8+i*11)% (W+30))),y=round(H*.26+sin(t*.6+i)*7-i*3)
    for (const d of [-1,1]) line(x,y,x+3*d,y-1-round(sin(t*5+i)*1.4),'#3475aa')
  }
  for(const [i,img] of [farHills,nearHills].entries()) {
    for(let x=-(cam*(.12+i*.16))%600;x<W;x+=600) stamp(img,x,0)
  }
  for(let u=-(cam*.52)%720;u<W;u+=720) stamp(grove,u,H-270)
}
// A foreground layer scrolls faster than the distant hills. Each biome
// has different landmarks, so a chapter is recognizable even in silhouette.
function groveLayer(level) {
  return sheet(720,270,()=>{
    const rng=dice(614)
    const [dark,mid,bright,pale]=land.slice(10)
    function tree(x,y,h) {
      rect(x-4,y-h,9,h,dark)
      rect(x-1,y-h,3,h,mid)
      for(const d of [-1,1]) {
        line(x,y-h+31,x+18*d,y-h+10,dark,4)
        shrub(x+18*d,y-h+6,14,rng,[dark,mid,bright,pale])
      }
      shrub(x,y-h-11,26,rng,[dark,mid,bright,pale])
    }
    function crystal(x,y,h,w) {
      poly(dark,x-w,y,x-w,y-h+15,x,y-h,x+w,y-h+15,x+w,y)
      poly(bright,x-w,y-h+15,x,y-h,x,y-h+24)
      poly(pale,x,y-h,x+w,y-h+15,x,y-h+24)
      poly(mid,x,y-h+24,x+w,y-h+15,x+w,y)
      rect(x-2,y-h+24,2,h-24,bright)
    }
    for (const [x,h] of [[57,57],[326,39],[587,76]]) {
      if(level===3) {
        crystal(x,217,h+20,15)
        crystal(x+20,211,h-10,8)
        for(let i=0;i<8;i++) sparkle(x+round(rng()*55-22),160+round(rng()*50),1,'#aae9ff')
      } else if(level===4) {
        poly(dark,x-118,220,x-15,210-h,x+14,210-h,x+108,220)
        poly(mid,x-118,220,x-15,210-h,x+14,210-h,x-31,220)
        for(let j=0;j<4;j++) {
          const u=x-13+9*j
          line(u,210-h,u+(j-2)*14,215-h*.36,bright,3)
          line(u,210-h,u+(j-2)*14,215-h*.36,pale)
        }
        rect(x-16,208-h,32,4,land[15])
        for(let j=0;j<18;j++) orb(x+round(rng()*20)-10,199-h-round(rng()*32),3,3,land[9])
      } else if(level===5) {
        for(const dx of [-32,32]) {
          rect(x+dx,202-h,13,h+22,dark)
          rect(x+dx-3,200-h,19,6,bright)
          rect(x+dx+2,206-h,3,h,mid)
        }
        for(let i=-31;i<=31;i++) {
          const u=x+i+6,v=round(202-h-Math.sqrt(31*31-i*i))
          rect(u,v,1,9,mid)
          rect(u,v,1,2,bright)
        }
        rect(x+3,167-h,7,18,bright)
        sparkle(x+6,174-h,3,'#fff2b8')
      } else {
        tree(x,219,h)
        tree(x+43,217,h*.64)
      }
    }
    for (let i=0;i<33;i++) {
      const x=i*23,y=212+round(rng()*17)
      shrub(x,y,19,rng,[dark,mid,bright,pale])
      rect(x-12,y+16,24,52,dark)
    }
    const haze=ctx.createLinearGradient(0,135,0,261)
    haze.addColorStop(0,land[3]+'28')
    haze.addColorStop(1,land[3]+'a6')
    ctx.globalCompositeOperation='source-atop'
    rect(0,0,720,270,haze)
  })
}
function petals(t,cam=0) {
  for(let i=0;i<36;i++) {
    const x=round(((i*113+t*(13+i%19)-cam*.6)%W+W)%W)
    const y=round((i*37+t*(3+i%12)+sin(t+i)*8)%H)
    if(i%3===0) sparkle(x,y,round(sin(t*3+i)+.5),'#fff7a5')
    else {
      rect(x,y,3,1,land[14])
      rect(x+2,y+round(cos(t*4+i)),2,1,land[15])
    }
  }
}
function titleArt(t,portrait) {
  world(t,0,true,portrait)
  const x=round(W*(portrait?.62:.755)),y=round(H*(portrait?.65:.746))
  const s=portrait?Math.min(1.74,H*.275/63):Math.min(H/132,W/210)
  stamp(cliff,x-round(38*s),y-78)
  orb(x,y,round(18*s),4,'#233644')
  hero(x,y,-1,s,t,{title:true})
  starling(x-35*s,y-46*s+sin(t*3)*4,t,1.14)
  stamp(leaves,0,0)
  petals(t)
}
