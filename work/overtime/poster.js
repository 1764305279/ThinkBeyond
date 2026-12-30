// The menu is a live comic panel. Only stationary scenery is cached.
function cache(draw) {
  const surface=document.createElement('canvas'), previous=c
  surface.width=1920
  surface.height=1080
  c=surface.getContext('2d')
  c.scale(2,2)
  c.lineJoin=c.lineCap='round'
  draw()
  c=previous
  return surface
}
function linear(y,h,a,b) {
  const g=c.createLinearGradient(0,y,0,y+h)
  g.addColorStop(0,a)
  g.addColorStop(1,b)
  return g
}
function dots(x,y,w,h,color,step=8,r=1.6) {
  for(let i=0;i<w/step;i++)for(let j=0;j<h/step;j++)
    oval(x+i*step,y+(j+(i%2)*.5)*step,r,r,color)
}
function skyline(y,color,light) {
  for(let j=-2;j<26;j++) {
    const x=j*44, h=55+45*sin(11*j)+24*cos(j*7)
    box(x,y-h,42,h+35,color)
    if(j%3===1) box(x+20,y-h-30,3,33,color)
    for(let i=0;i<4;i++)for(let k=0;k<h/10;k++)
      if(sin(i*136+j*10+k*56)>.06)box(x+5+i*9,y-h+6+k*10,5,6,light)
  }
}
function paper(x,y,r,s) {
  at(x,y,s,r,()=>{
    path('M-29 -35H16L30 -22V38H-29Z',white,4)
    path('M16 -35V-22H29',shade,3)
    for(let j=0;j<5;j++)box(-20,-17+j*9,36-(j%3)*5,4,'#8687ae')
    at(9,12,1,-.4,()=>{
      box(-20,-10,40,20,null,2,2,red)
      label('加 急',0,1,13,red)
    })
  })
}
function posterBase() {
  box(0,0,960,540,linear(0,530,'#241c55','#6552b1'))
  at(662,266,1,-.15,()=>{
    box(-360,-213,800,416,linear(-210,420,'#614db4','#ff7688'),0,17)
    at(-460,20,1,0,()=>{
      skyline(120,'#593477','#ffac70')
      skyline(169,'#26234e','#7475cf')
    })
    for(let x=-350;x<430;x+=132)box(x,-217,13,426,ink)
    for(let y=-210;y<220;y+=141)box(-355,y,800,12,ink)
  })
  at(743,277,1,0,()=>{
    for(let i=0;i<57;i++)at(0,0,1,i*.11,()=>{
      const len=215+132*sin(i*17)
      path('M0 0L'+len+' -36L'+(len+75)+' -14Z',i%2?'#ff5063':'#e13262')
    })
    burst(0,0,310,266,16,'#ff7931',7,.69)
    burst(0,0,275,236,15,'#ffdf38',0,.73)
    burst(0,0,227,200,19,'#fff79c',0,.74)
  })
  const g=c.createLinearGradient(140,0,575,0)
  g.addColorStop(0,'#1b1739')
  g.addColorStop(.55,'#1b1739fa')
  g.addColorStop(1,'#1b173900')
  box(0,0,620,540,g)
  path('M0 430L960 540H0Z','#110e2988')
  path('M0 0H513L0 76Z','#2e255938')
  dots(4,74,400,145,'#62508e50',7,1.2)
  dots(5,450,135,90,'#594c8a55',7,1.45)
  dots(796,368,180,170,'#4f164341',7,1.7)
  for(let i=0;i<16;i++){
    const y=65+i*29
    path('M0 '+y+'l'+(34+22*sin(44*i))+' '+(270-y)*.025+'L0 '+(y+6)+'Z','#8277c240')
  }
  // Angled impact lettering with a stepped extrusion and a warm offset shadow.
  at(59,160,1,-.091,()=>{
    c.transform(1,0,-.08,1,0,0)
    path('M-34 40L22 23L-13 -27L42 -32L26 -76L112 -35L364 -68L352 -46L452 -68L417 -14L463 5L394 24L411 54L341 33L-24 66L21 41Z','#ff444c',8)
    for(let layer=0;layer<4;layer++){
      const sizes=[97,92,103,103,118], letters='鹅要下班!'
      let x=0
      for(let j=0;j<5;j++){
        const size=sizes[j], y=layer===0?9:layer===1?6:0
        at(x+(j===4?0:size*.47),y+(j===1?3:0),1,[.012,.05,-.035,.03,.08][j],()=>{
          c.font='1000 '+size+'px "Microsoft YaHei", "PingFang SC", sans-serif'
          c.textAlign='center'
          c.textBaseline='middle'
          c.lineWidth=[17,9,13,3.1][layer]
          c.fillStyle=c.strokeStyle=layer===0||layer===2?ink:layer===1?'#ff6941':j<2?white:gold
          c.strokeText(letters[j],0,0)
          c.fillText(letters[j],0,0)
        })
        x+=size*.979+(j===3?26:0)
      }
    }
  })
  at(237,224,1,-.036,()=>{
    path('M-155 0H-170M155 0H170',null,3,gold)
    label('打穿五层写字楼，拒绝无效加班！',0,0,19,white,'center',3)
  })
}
let cover
function poster(t,id) {
  cover??=cache(posterBase)
  c.drawImage(cover,0,0,960,540)
  for(let i=0;i<19;i++){
    const x=423+(i*79+t*16)%568,y=275+sin(i*123)*238
    at(x,y,1+.25*sin(t*4+i),t+i,()=>{
      if(i%3===0)burst(0,0,10,10,4,white,0,.23)
      else box(-3,-6,6,13,i%2?gold:red,1,1.6)
    })
  }
  paper(555,53+7*sin(t*2),.49+.12*cos(t),.78)
  paper(924,316+11*cos(t*2),-.37+.1*sin(t),1.12)
  paper(519,412+10*sin(t*2),-.5+.08*sin(t),.89)
  at(887,155+8*cos(3*t),.92,.43+.16*cos(2*t),()=>enemy(0,t))
  at(656,508+4*cos(2*t),1.12,-.37+.05*sin(3*t),()=>enemy(1,t))
  at(740,282+sin(3*t)*4,1.57,-.09,()=>{
    actor(id,t*.5,.86, .1+.025*sin(t*4),0,true)
  })
  // Foreground speed streaks and airborne hardware.
  for(const [x,y,a,s] of [[485,311,-.4,1.1],[841,64,.42,.94],[481,477,.8,.71],[820,448,-.9,1.3]]) {
    at(x,y+sin(3*t+x)*5,s,a+.2*sin(2*t),()=>{
      path('M-13 6V-8H13V6',null,8)
      path('M-13 6V-8H13V6',null,4,sky)
    })
  }
  at(911,488,1.27,-.47+.05*sin(3*t),()=>enemy(2,t))
  for(const [x,y,s] of [[88,78,.9],[418,56,.85],[482,189,.7],[559,217,1],[882,264,.7]]) {
    at(x,y,s*(1+.15*sin(t*4+x)),.21,()=>burst(0,0,13,17,4,white,2,.27))
  }
}
