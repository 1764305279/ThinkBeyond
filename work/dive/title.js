// Block lettering drawn by hand. Coordinates use a 19-unit type square.
function letter(c) {
  const ink='#fff'
  const b=(x,y,w,h=2)=>box(ink,x,y,w,h)
  const l=(...points)=>line(ink,2,...points)
  switch(c) {
    case '摸':
      b(2,0,2,18); b(0,3,6); l(0,10,5,8); b(0,16,3)
      b(7,1,11); b(9,0,2,4); b(14,0,2,4)
      b(7,5,11); b(7,6,2,5); b(16,6,2,5); b(9,8,7,1); b(9,10,7,1)
      b(6,12,12); l(12,11,11,14,8,17,6,17); l(13,14,16,17,17,17)
      break
    case '鱼':
      l(5,0,1,5); b(4,1,11); l(13,2,10,5)
      b(2,5,15); b(2,6,2,8); b(15,6,2,8)
      b(8,7,2,6); b(4,9,11,1); b(3,12,13)
      b(0,16,18)
      break
    case '还':
      l(1,1,3,3); b(0,7,5); b(3,8,2,7); l(1,17,4,14,8,16,17,16)
      b(6,1,12); l(13,2,11,5,6,10); b(11,5,2,9); l(14,7,17,10)
      break
    case '要':
      b(0,0,18); b(5,2,2,5); b(11,2,2,5)
      b(1,3,16,1); b(1,4,2,4); b(15,4,2,4); b(3,6,12)
      b(0,10,18); l(8,8,4,13,11,15,16,17); l(14,11,11,14,7,16,1,17)
      break
    case '打':
      b(3,0,3,18); b(0,3,8,3); l(0,11,7,8); b(1,15,4,3)
      b(9,1,9,3); b(12,3,3,15); b(9,15,5,3)
      break
    case '卡':
      b(7,0,3,18); b(9,2,7,3); b(0,7,18,3); line(ink,3,12,12,16,15)
      break
    case '？':
      b(2,0,10,3); b(0,2,4,4); b(10,2,4,5)
      b(8,6,5,3); b(6,8,5,3); b(5,10,4,3); b(5,15,4,3)
  }
}
function lettering(chars,scale,warm) {
  const shape=tile(chars.length*20,19,()=>{
    for(const c of chars) {letter(c);pen.translate(20,0)}
  })
  const w=round(shape.width*scale), h=round(18*scale)
  const mask=tile(w,h+14,()=>{
    for(let x=0;x<w;x++) {
      const dy=round((w-x)*.052)
      pen.drawImage(shape,Math.floor(x/scale),0,1,18,x,dy,1,h)
    }
  })
  function layer(colors) {
    return tile(w,h+14,()=>{
      pen.drawImage(mask,0,0)
      pen.globalCompositeOperation='source-in'
      wash(0,h+10,colors)
    })
  }
  const dark=layer([navy,navy]), side=layer(warm?['#ff8317','#e34a20']:['#4fd8fa','#2390df'])
  const face=layer(warm?['#fffaa2','#ffdf3b','#ffbc1e']:['#fffff4','#fffee7','#cbfaff'])
  return tile(w+16,h+34,()=>{
    for(let i=-4;i<=4;i++) for(let j=-4;j<=10;j++)
      if(Math.abs(i)+Math.max(0,Math.abs(j-3)-3)<7) pen.drawImage(dark,8+i,6+j)
    for(let j=1;j<=5;j++) pen.drawImage(side,8,6+j)
    pen.drawImage(face,8,6)
    pen.globalCompositeOperation='source-atop'
    for(let x=12;x<w;x+=round(scale*20)) box('#ffffff96',x+scale*4,8+round((w-x)*.052),scale*4,2)
  })
}
const upper=lettering('摸鱼还要',2.43,false), lower=lettering('打卡？',3.24,true)
function logo(x,y,z,t) {
  stamp(upper,x,y-27*z,z)
  stamp(lower,x+10*z,y+32*z,z)
  for(const [a,b,i] of [[-97,18,0],[96,-55,1],[89,45,2],[-75,53,3]]) {
    const r=round((4+sin(t*3+i))*z)
    star(x+a*z,y+b*z,r+1,navy)
    star(x+a*z,y+b*z,r,sun)
    box(paper,x+a*z,y+b*z)
  }
}
function titleScene(w,h,t,mobile) {
  shimmer(w,h,t)
  bubbles(w,h,t)
  const f=Math.floor(t*7)%8
  const x=mobile?w/2+14:w/2+116, y=mobile?h/2+14:h/2-9
  const z=mobile ? .85 : 1
  const bob=round(sin(t*1.7)*4)
  // A stream of air bubbles bursts from the snorkel.
  for(let i=0;i<9;i++) {
    const r=(t*.38+i/9)%1
    bubble(x+z*(12+sin(i*36+r*6)*9+r*27),y+bob-z*(64+r*88),1+Math.floor(r*5),true)
  }
  stamp(uncle[f],x,y+bob,z,-1,-.06+sin(t*1.6)*.025)
  const px=x-110*z+sin(t*2)*6, py=y+z*53+cos(t*2)*4
  stamp(creatures[0][f],px,py,z,-1,-.12+sin(t*3)*.09)
  for(let i=0;i<3;i++) line(paper,2,px+21*z,py+(i-1)*4,px+(29+i%2*6)*z,py+(i-1)*6)
  for(const [dx,dy,r] of [[-86,-47,3],[80,-56,4],[35,51,3],[-67,-61,6],[67,33,5]]) {
    bubble(x+dx*z,y+dy*z+sin(t+dx)*4,r,true)
  }
  const lx=mobile?w/2:w/2-116, ly=mobile?h/2-123:h/2-39
  logo(lx,ly,1,t)
}
