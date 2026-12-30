// The three title glyphs are drawn by hand on a pixel grid so the bevel,
// shadows and cutouts have identical widths on every platform.
function paintTitle() {
  const glyphs=sheet(216,106,()=>{
    const c='white'
    ctx.translate(36,24)
    ctx.transform(1,-.033,-.085,1,0,0)
    // 冒
    rect(0,0,42,21,c)
    rect(3,24,36,24,c)
    for (const y of [5,13]) ctx.clearRect(8,y,26,4)
    for (const y of [28,34,40]) ctx.clearRect(11,y,20,3)
    ctx.clearRect(11,45,20,2)
    // 险
    ctx.translate(46,0)
    rect(0,0,15,6,c)
    rect(0,4,7,43,c)
    poly(c,8,4,15,4,12,19,16,24,15,36,7,38,7,31,10,30,10,25,6,20)
    poly(c,15,12,27,0,35,0,48,11,45,19,31,8,18,19)
    rect(21,15,20,6,c)
    poly(c,17,25,23,23,27,35,20,37)
    poly(c,26,23,33,22,36,33,30,35)
    poly(c,39,23,46,25,40,40,33,40)
    rect(16,39,31,7,c)
    // 王
    ctx.translate(52,0)
    rect(1,1,41,9,c)
    rect(3,19,37,8,c)
    rect(-1,37,45,10,c)
    rect(17,6,10,34,c)
  })
  const letters=sheet(216,106,()=>{
    ctx.drawImage(glyphs,0,0)
    ctx.globalCompositeOperation='source-in'
    const g=ctx.createLinearGradient(0,19,0,67)
    for(const [off,c] of [[0,'#fff8ab'],[.33,'#ffe965'],[.55,'#ffce22'],[.56,'#ffae12'],[1,'#ff7915']]) g.addColorStop(off,c)
    rect(0,0,216,106,g)
    ctx.globalCompositeOperation='source-atop'
    for(let i=0;i<12;i++) {
      const x=i*19
      poly('#fffbb833',x,10,x+5,10,x-25,75,x-30,75)
    }
  })
  const edge=sheet(216,106,()=>{
    ctx.drawImage(glyphs,0,0)
    ctx.globalCompositeOperation='destination-out'
    ctx.drawImage(glyphs,1,2)
    ctx.globalCompositeOperation='source-in'
    rect(0,0,216,106,'#fffbd1')
  })
  const mark=sheet(216,106,()=>{
    function stroke(r,dy,c) {
      const layer=sheet(216,106,()=>{
        for(let i=-r;i<=r;i++) for(let j=-r;j<=r;j++) {
          if (Math.abs(i)+Math.abs(j)<=r+round(r*.55)) ctx.drawImage(glyphs,i,j+dy)
        }
        ctx.globalCompositeOperation='source-in'
        rect(0,0,216,106,c)
      })
      ctx.drawImage(layer,0,0)
    }
    const navy='#10264b'
    for(const d of [-1,1]) {
      for(let i=0;i<4;i++) {
        const u=d<0?40:174
        const x=u+d*(33-i*5),y=(d<0?33:27)+i*10
        const tip=u+d*(28-i*6)
        poly(navy,u,y+1,x,y-5,tip,y+6,u,y+16)
        poly('#74b9de',u,y+4,x-d*4,y-1,tip-d*2,y+4,u,y+12)
        poly('#ffffdc',u,y+3,x-d*4,y-1,tip-d*2,y+2,u,y+9)
      }
    }
    stroke(5,5,navy)
    stroke(5,0,navy)
    stroke(1,4,'#95252a')
    stroke(0,2,'#e65a09')
    stroke(1,0,'#51213a')
    ctx.drawImage(letters,0,0)
    ctx.drawImage(edge,0,0)
    for (const d of [-1,1]) {
      poly(navy,108+d*45,79,108+d*74,75,108+d*70,85,108+d*76,96,108+d*44,96)
      poly('#cb2441',108+d*46,81,108+d*69,79,108+d*65,86,108+d*70,93,108+d*46,93)
    }
    rect(54,71,108,26,navy)
    rect(57,74,102,20,'#aa213d')
    rect(57,74,102,16,'#f54239')
    rect(57,74,102,2,'#ff9860')
    rect(57,92,102,2,'#fe7c31')
    for (const x of [62,153]) sparkle(x,83,3,'#ffed72')
    const badge=sprite(25,18,()=>crown(2,2),navy,2)
    ctx.save()
    ctx.translate(136,4)
    ctx.rotate(-.16)
    stamp(badge,0,0,1.31)
    ctx.restore()
    for(const [x,y,r] of [[34,25,5],[107,13,3],[174,63,4],[25,83,3],[188,18,5],[187,73,2]]) {
      sparkle(x,y,r+1,'#eb9526')
      sparkle(x,y,r,'#fffbd4')
    }
  })
  $('mark').getContext('2d').drawImage(mark,0,0)
}
paintTitle()
