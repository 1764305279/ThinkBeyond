// Background tiles are drawn once per lighting change. The scrolling layers
// move at different speeds and never share coordinates with collision objects.
const districts = [
  {name:'烧烤一条街',top:'#35bdf6',sky:'#a0edff',haze:'#ffefbe',far:'#73cde3',light:'#ffedae',wall:'#ef946d',roof:'#bd5854',shade:'#ae554a'},
  {name:'夕阳炒饭摊',top:'#e66783',sky:'#ffad79',haze:'#ffe7a6',far:'#ea8379',light:'#ffce79',wall:'#e37566',roof:'#9f4664',shade:'#97435d'},
  {name:'深夜大排档',top:'#252469',sky:'#5851a8',haze:'#eb8099',far:'#574696',light:'#ffac42',wall:'#72548a',roof:'#372553',shade:'#522f64'}
]
function cloud(x,y,s,color) {
  at(x,y,s)
  path('M-144 5 Q-132 -21 -98 -18 Q-82 -57 -46 -42 Q-17 -101 35 -67 Q63 -50 63 -31 Q100 -51 118 -12 Q142 -10 148 5Z',color)
  box(-111,11,98,6,3,color)
  box(73,12,97,5,3,color)
  end()
}
function lantern(x,y,s,t) {
  at(x,y,s,sin(t*2+x)*.08)
  line('M0 -26 V2 M0 45 V65','#633244',3.2)
  box(-7,53,14,18,2,'#f2502a',2.2,'#843243')
  box(-14,-1,28,51,3,'#592439',3)
  ellipse(0,24,29,23,'#c62d31',3,'#7d2841')
  ellipse(-4,22,24,19,'#ff4d24')
  ellipse(-1,23,15,20,'#ff8f22',2,'#e43419')
  line('M-20 15 Q-17 9 -9 8','#ffec85',4)
  rect(-10,0,20,4,'#ffb827')
  rect(-10,43,20,4,'#ffb827')
  end()
}
function market(x,y,k,p) {
  at(x,y)
  const sign=['烧 烤','好 呲','夜 宵','大 排 档','烤 串','酸 梅 汤'][k]
  const roof=['#f95333','#10a79b','#ffad24'][k%3]
  const trim='#743242'
  // The far window wall and its curved terracotta-tile roof.
  rect(-2,-140,286,255,p.wall)
  for(let i=0;i<5;i++){
    box(9+55*i,-126,39,55,3,p.roof,3,trim)
    rect(14+55*i,-119,28,41,p.light)
    rect(27+55*i,-119,4,42,p.roof)
    rect(12+55*i,-101,32,4,p.roof)
  }
  path('M-23 -178 Q20 -164 67 -185 H219 Q261 -166 310 -178 L293 -144 H-5Z',p.roof,4,trim)
  for(let i=0;i<13;i++){
    box(-4+i*23,-161,21,23,6,p.roof,2,trim)
    rect(0+i*23,-159,13,3,'#f39667')
  }
  box(43,-103,200,67,6,trim,5,'#efa14d')
  box(50,-96,186,53,3,'#a73636',2,'#ffa532')
  label(sign,143,-69,31,'#fff4b6',1)
  rect(-4,-25,298,192,p.shade)
  for(let i=0;i<13;i++) rect(i*24,-22,4,173,trim)
  rect(19,8,248,110,'#f79345')
  for(let i=0;i<8;i++) {
    rect(28+i*31,17,23,86,p.light)
    rect(29+i*31,25,5,58,'#ffeeba')
  }
  for(let i=0;i<10;i++){
    const fill=i%2?milk:roof
    at(i*29-2,0)
    path('M8 -44 L35 -44 L29 -3 Q16 10 0 -3Z',fill,1.2,trim)
    path('M0 -5 L29 -5 V4 Q15 19 0 4Z',fill,2.5,trim)
    end()
  }
  rect(3,93,279,57,p.wall)
  box(1,81,284,14,5,p.light,3,trim)
  for(let j=0;j<3;j++) {
    box(110+48*j,53,35,27,7,j===2?'#d94137':'#fff4bc',2,trim)
    rect(115+48*j,47,24,8,trim)
  }
  end()
}
const shops=new Map()
let currentZone=-1
function skyline(w,h,floorY,dx,t,zone=0,poster=false) {
  if(zone!==currentZone) {shops.clear(); currentZone=zone}
  const p=districts[zone]
  rect(0,0,w,h,gradient(0,floorY,p.top,p.sky,p.haze))
  const base=floorY-(poster?30:16)
  const sunY=max(83,base-312)
  if(zone===2) {
    for(let i=0;i<48;i++) sparkle(i*193%w,(i*217)%(base-140),2+sin(t+i)*1.7,'#fffdb3')
  }
  ellipse(w*.75,sunY,65,65,'#ffedab72')
  ellipse(w*.75,sunY,51,51,'#fff7cb')
  if(zone===2) ellipse(w*.75-17,sunY-17,48,48,p.top)
  for(let i=-1;i<w/330+2;i++) {
    const s=i*330-dx*.052%660
    cloud(s,base-205-abs(i%2)*67,1.03+sin(i*10)*.25,zone===2?'#d598b876':'#ffffffc7')
    cloud(s+160,base-155-abs(i%2)*56,.65,zone===2?'#d598b876':'#fff6d7')
  }
  for(let i=0;i<w/77+7;i++){
    const x=i*77-dx*.105%385,y=base-163-[34,0,48,13,9][i%5]
    rect(x,y,78,217,p.far)
    rect(x+13,y-11,44,12,p.far)
    for(let j=0;j<4;j++) rect(x+8+16*j,y+7,9,26,p.sky)
  }
  c.save()
  if(!poster) c.globalAlpha=zone===2?.81:.59
  const scroll=dx*.31
  for(let i=-1;i<w/286+2;i++) {
    const k=(floor(scroll/286)+i+6)%6
    const x=i*286-scroll%286
    at(x,base,poster?1:1,0,poster?1.16:[.84,.64,.75,.95,.67,.8][k])
    if(!shops.has(k))shops.set(k,tile(344,362,()=>market(28,195,k,p)))
    c.drawImage(shops.get(k),-28,-310,344,362)
    lantern(35,-105,.92,t)
    lantern(253,-105,.77,t)
    end()
  }
  c.restore()
  if(!poster) rect(0,base-333,w,360,gradient(base-333,337,'#ffe7b000',zone===2?'#36205270':'#ffe7c78c'))
  // Back rail and a close string of festival pennants.
  const rail=floorY-34
  rect(0,rail,w,35,p.roof)
  rect(0,rail,w,5,p.light)
  for(let x=-dx*.59%62;x<w;x+=62) rect(x+6,rail+9,52,25,p.wall)
  rect(0,floorY,w,h-floorY,gradient(floorY,h-floorY,'#81373a','#43203b','#301c34'))
  const flags=dx*.21
  for(let i=-1;i<w/458+1;i++) {
    const x=i*458-flags%458
    at(x,max(-24,base-411))
    line('M0 0 Q229 119 458 0','#754141',3.4)
    for(let j=0;j<11;j++){
      const a=(j+.5)/11
      at(458*a,a*(1-a)*238,.94,.48-a+.08*cos(t*3+j))
      path('M-16 0 H16 L0 34Z',[red,'#ffe354','#1eb9ac'][j%3],2.4,'#77384a')
      end()
    }
    lantern(0,6,1.2,t)
    end()
  }
}
function pavement(left,right,ground,h,dx) {
  if(right<=left) return
  c.save()
  c.beginPath()
  c.rect(left,ground-3,right-left,h-ground+4)
  c.clip()
  const w=right-left
  rect(left,ground,w,h-ground,gradient(ground,143,'#f9a044','#b34934','#813237'))
  const offset=(dx+left)%92
  for(let x=left-offset-92; x<right+92; x+=92) {
    box(x,ground+40,90,34,4,'#d86436',3,'#913530')
    box(x+46,ground+76,90,34,4,'#b94e38',3,'#913530')
    rect(x+7,ground+45,67,4,'#ec8f41')
    box(x,ground+6,92,34,4,'#ffaf38',3.5,'#8d3734')
    rect(x+5,ground+23,81,10,'#e07526')
    rect(x+7,ground+16,21,4,'#fff17a')
    box(x,ground,92,14,4,'#ffe081',3.5,'#6d2f38')
    rect(x+2,ground+2,88,4,'#fff4af')
  }
  c.restore()
}
