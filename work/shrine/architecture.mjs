// The paired transverse gables share one skirt. The worship hall turns its
// ridge by ninety degrees so the approach looks straight into its pediment.
export function architecture({box,part}) {
  const red='cf3722', verm='f3582b', dark='492634', wood='833e2b', gold='ffc661'
  const lime='fbe5c1', ink='242039', tile='394360', ridge='607990'
  const post=(x,y,z,w,h,c)=>box(x-w/2,y,z-w/2,w,h,w,c)
  const beam=(x,y,z,w,h,d,c)=>box(x-w/2,y,z-d/2,w,h,d,c)
  function rope(x,y,z,w) {
    for (let i=-w;i<=w;i++) {
      const level=y+Math.round(4*i*i/(w*w))
      box(x+i,level,z,1,2,2,i%4===0?'c47e36':'f7c060')
      if(i%7===0 && Math.abs(i)<w-2) {
        box(x+i,level-3,z,1,3,1,'fffbe8')
        box(x+i-1,level-5,z,1,3,1,'fffbe8')
      }
    }
  }
  const cx=-28
  function roof(z,base,half,depth,rise,hip,turn=false) {
    function strip(x,y,v,w,h,d,c) {
      if(turn) box(cx+v,y,z+x,d,h,w,c)
      else box(cx+x,y,z+v,w,h,d,c)
    }
    for(let u=-half;u<=half;u++) {
      const edge=half-Math.abs(u), lift=Math.round(3*Math.max(0,1-edge/12)**2)
      for(let v=-depth;v<=depth;v++) {
        const e=depth-Math.abs(v)
        if (edge<hip && e>edge) continue
        const y=base+lift+Math.round(rise*(e/depth)**1.5)
        const end=edge===hip || e===0
        strip(u,y-3,v,1,2,1,end?lime:wood)
        strip(u,y-1,v,1,2,1,end?ink:(e%5===0?'495572':tile))
        if(edge===hip && e>hip) {
          strip(u,base+2,v,1,Math.max(1,y-4-base),1,Math.abs(v)<2||e%6===0?red:lime)
          strip(u,y+1,v,1,1,1,ridge)
        }
      }
    }
    const span=half-hip
    strip(-span-1,base+rise+1,-1,span*2+3,2,3,ink)
    strip(-span-2,base+rise+3,-1,span*2+5,1,3,ridge)
    for(const sign of [-1,1]) {
      strip(sign*span-1,base+rise+1,-2,3,5,5,ink)
      strip(sign*span,base+rise+2,-1,1,3,3,gold)
      strip(sign*span-1,base-1,-depth+hip,3,2,(depth-hip)*2+1,red)
      for(let i=-span;i<=span;i+=5) strip(i,base-5,sign*(depth-2)-1,2,3,3,verm)
      for(let j=-depth+1;j<=depth-1;j+=4) strip(sign*(half-2)-1,base-4,j,3,3,2,wood)
    }
  }
  part('sanctum')
  beam(cx,0,-54,98,6,82,'9c938b')
  beam(cx,6,-54,100,2,84,'e0c4a5')
  for(let z=-90;z<=-18;z+=4) beam(cx,8,z,96,3,4,z%8===-2?'a65332':'b2683d')
  beam(cx,11,-54,80,32,64,lime)
  for (const side of [-1,1]) {
    for (let i=-40;i<=40;i+=2) box(cx+i,24,-54+side*32,1,14,1,wood)
    for(let i=-32;i<=32;i+=2) box(cx+side*40,24,-54+i,1,14,1,wood)
    for (const y of [12,21,37,42]) {
      beam(cx,y,-54+side*32,88,3,4,red)
      beam(cx+side*40,y,-54,4,3,70,red)
    }
    for (let i=-40;i<=40;i+=16) post(cx+i,10,-54+side*32,4,34,red)
    for (let i=-32;i<=32;i+=8) {
      post(cx+side*40,10,-54+i,3,34,red)
      beam(cx+side*42,38,-54+i,9,2,5,verm)
      beam(cx+side*43,40,-54+i,12,2,3,lime)
    }
    beam(cx,14,-54+side*38,96,2,2,verm)
    beam(cx+side*46,14,-54,2,2,76,verm)
    for(let i=-36;i<=36;i+=9) post(cx+side*46,10,-54+i,2,8,red)
  }
  beam(cx,43,-54,88,6,68,wood)
  for(const z of [-76,-32]) roof(z,47,55,22,23,11)
  // Equal-height connecting ridge completes the エ-shaped roof plan.
  for(let x=-21;x<=21;x++) {
    const y=70-Math.round(Math.abs(x)*.86)
    for(let z=-75;z<-32;z++) {
      const lowest=48+Math.round(23*(Math.abs(z+54)/22)**1.5)
      if(y>=lowest) box(cx+x,y-2,z,1,3,1,x%5===0?'495572':tile)
    }
  }
  box(cx-1,71,-76,3,2,45,ink)
  box(cx-1,73,-76,3,1,45,ridge)
  part('haiden')
  beam(cx,0,-2,51,6,46,'b9aa99')
  for(let z=-24;z<=20;z+=3) beam(cx,6,z,54,3,3,z%2?'b66133':'c57943')
  for(let i=0;i<5;i++) {
    beam(cx,i*2,35-i*3,35,2,4,'a59c9c')
    beam(cx,i*2+1,35-i*3,35,1,4,'e1d1be')
  }
  for(const side of [-1,1]) {
    for(let z=-19;z<=18;z+=12) {
      const x=cx+side*17
      post(x,9,z,4,29,red); post(x,9,z,5,3,ink)
      post(x,32,z,7,2,verm); post(x,35,z,8,2,lime)
    }
    for (const y of [13,29,37]) beam(cx+side*18,y,-2,3,2,44,red)
    for (let z=-18;z<=11;z+=2) box(cx+side*18,15,z,1,14,1,wood)
    for(let i=0;i<5;i++) {
      beam(cx+side*(20+2*i),35-i,0,2,2,48,ink)
      beam(cx,35-i,20+2*i,40+4*i,2,2,tile)
    }
    beam(cx+side*14,14,18,3,10,3,ink)
    part('light'); beam(cx+side*14,15,18,4,7,4,'ffb951'); part('haiden')
    for (const y of [14,22]) beam(cx+side*14,y,18,5,1,5,dark)
  }
  beam(cx,36,0,43,5,39,wood)
  beam(cx,33,17,44,3,4,verm)
  roof(0,41,25,24,19,0,true)
  // Bell, offertory grille, gohei and the red/white braided bell pull.
  rope(cx,29,20,17)
  beam(cx,25,20,4,3,4,gold)
  for (let y=12;y<25;y++) post(cx,y,20,2,1,y%4<2?lime:red)
  beam(cx,9,22,16,5,7,wood)
  beam(cx,13,22,18,1,8,dark)
  for (let i=-8;i<=8;i+=2) box(cx+i,14,18,1,1,8,'d9844c')
  beam(cx,10,26,3,3,1,gold)
  part('torii')
  const gz=84
  for (const side of [-1,1]) {
    const x=cx+side*21
    post(x,0,gz,10,3,'97828b'); post(x,3,gz,8,8,ink)
    post(x,11,gz,6,38,'ee3c1c'); post(x,46,gz,9,3,dark)
    post(x,45,gz,7,1,gold)
  }
  beam(cx,38,gz,60,4,4,red)
  beam(cx,41,gz,60,1,4,verm)
  beam(cx,40,gz,7,11,5,'ffae4b')
  beam(cx,41,gz,5,9,6,ink)
  for(let i=0;i<3;i++) beam(cx,42+3*i,gz+3,2,2,1,gold)
  for(let i=-36;i<=36;i++) {
    const y=49+Math.round(Math.max(0,Math.abs(i)-19)**2/70)
    if (Math.abs(i)<34) box(cx+i,y,gz-3,1,4,6,'ee4924')
    box(cx+i,y+4,gz-4,1,3,8,ink)
    box(cx+i,y+7,gz-4,1,1,8,ridge)
  }
  rope(cx,32,gz+1,18)
  for(const [x,z] of [[-54,44],[-2,44],[-57,69],[1,69],[27,11],[98,28],[62,-21],[-95,-4],[-91,50],[22,88]]) {
    part('toro')
    for(const [y,w,h] of [[0,8,2],[2,5,2],[4,3,8],[12,8,2],[19,10,1],[20,7,2],[22,3,2],[24,1,2]]) {
      post(x,y,z,w,h,y>=19?tile:'9c9490')
    }
    part('light'); post(x,14,z,5,5,'ffbd60')
    for(const a of [-3,3]) for(const b of [-3,3]) {
      part('toro'); post(x+a,14,z+b,1,5,ink)
    }
  }
}
