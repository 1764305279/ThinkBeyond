// Original brush lettering for 破 云 行. Each stroke is a centerline with
// changing pen pressure. The dry edges are deterministic across redraws.
function logotype(){
  const rng=seeded(806)
  function stroke(...nodes){
    const tip=[],base=[]
    for(let j=0;j<nodes.length;j+=3){
      const a=Math.max(j-3,0),b=Math.min(j+3,nodes.length-3)
      const dx=nodes[b]-nodes[a],dy=nodes[b+1]-nodes[a+1],wide=nodes[j+2]*.5/Math.hypot(dx,dy)
      tip.push(nodes[j]+wide*dy,nodes[j+1]-wide*dx)
      base.unshift(nodes[j]-wide*dy,nodes[j+1]+wide*dx)
    }
    poly(tip.concat(base),'#14242a')
    for(let k=0;k<8;k++){
      const a=k%2?base:tip
      const j=Math.floor(rng()*(a.length/2-1))*2
      const ox=rng()*3-1.5,oy=rng()*3-1.5
      poly([a[j]+ox,a[j+1]+oy,a[j+2]+ox+rng(),a[j+3]+oy],null,'#10232acf',rng()*1.3+.15)
    }
  }
  // 破
  stroke(1,28,1,13,29,10,42,22,13,49,26,3)
  stroke(33,27,14,19,51,9,-4,73,.2)
  stroke(15,53,5,19,59,12,17,91,8,15,94,.4)
  stroke(16,56,3,37,51,13,43,54,8,35,84,10)
  stroke(16,85,9,36,79,9,40,80,1)
  stroke(53,34,5,57,30,10,99,20,13,108,23,11,93,41,.1)
  stroke(57,28,11,52,61,10,44,83,6,25,109,1)
  stroke(72,3,6,80,7,14,74,43,11,69,57,5)
  stroke(54,56,3,67,56,11,94,48,13,97,52,11,80,79,11,64,94,6,40,109,.4)
  stroke(59,61,1,72,74,9,97,91,17,119,100,.3)
  at(121,-3)
  // 云
  stroke(19,26,1,34,25,11,78,14,14,90,17,6,83,21,2)
  stroke(-2,54,2,14,55,13,83,42,14,105,43,10,110,47,.2)
  stroke(53,50,14,43,64,13,18,91,11,24,95,13,80,82,3)
  stroke(67,66,.5,82,74,12,95,89,17,95,100,4)
  end()
  at(246,-8)
  // 行
  stroke(25,4,6,31,11,15,14,28,9,-9,41,.3)
  stroke(30,31,9,32,37,14,14,57,10,-12,73,.5)
  stroke(19,55,10,20,65,14,16,98,12,12,108,.2)
  stroke(47,24,.5,59,24,11,93,13,15,100,17,3)
  stroke(28,52,1,44,53,12,86,43,14,108,42,11,113,47,.2)
  stroke(76,49,13,78,59,14,71,100,15,64,108,12,44,92,.1)
  end()
  for(let i=0;i<145;i++){
    const x=rng()*372-10,y=rng()*119-6
    if(x>12&&x<330&&y>0&&y<96&&i%3)continue
    const r=.2+2.2*rng()**3
    oval(x,y,r,r*.74,'#14242a')
  }
  // A vermilion seal and a tapering swipe beneath the lettering.
  at(374,18,1,.04)
  rect(0,0,25,52,'#b9321f')
  c.strokeStyle=cream;c.lineWidth=1;c.strokeRect(2,2,21,48)
  textAt('西',12.5,15,18,cream)
  textAt('游',12.5,36,18,cream)
  end()
  path('M35 125 Q124 109 335 109 Q184 112 81 123 L94 120Z','#bf3221')
  path('M8 131 Q95 114 232 112',null,'#d86533',1.1)
}
let logoLayer
function poster(t){
  renderSky(1,t,0,true)
  // Red sun, orbital ink and sword-light around the leaping figure.
  const sun=halo(692,223,221,'#ffbe57','#ff9b38','#ed5323')
  oval(692,223,198,198,sun)
  for(let i=0;i<3;i++){
    at(692,223,1,.28*i+.025*sin(t))
    const ring=new Path2D()
    ring.arc(0,0,208+i*10,Math.PI*(.85+i*.41),Math.PI*(1.66+i*.33))
    paint(ring,null,i===1?'#fff4b3':'#ce6b2a',i===2?1.7:1)
    end()
  }
  cloud(844+9*sin(t*.4),117,1.13,'#fff2c7cb','#fff7dd')
  cloud(569+5*cos(t*.6),81,.82,'#fff3cebc',cream,-1)
  cloud(625,346,1.34,'#ffd992',cream)
  cloud(868,281,1.14,'#fbe6a7',cream,-1)
  // Cliff and trees frame the lower edge.
  path('M0 397 Q116 494 265 496 Q345 474 424 485 L586 401 L960 362 V540 H0Z',ramp(0,394,0,540,'#32908a','#0d4653'))
  pine(5,471,1.17,'#154955','#2e716c')
  pagoda(926,339,.96,palettes[0],4)
  pine(941,407,1.43,'#10384b','#30746d',-1)
  cloud(93,527,1.4,'#236572','#8ebc9a',-1)
  cloud(381,518,1.8,'#236572','#8ebc9a')
  cloud(532,461,1.65,'#fff3cd','#e5b054')
  cloud(720,486,2.37,'#fff2cb','#eaaa49',-1)
  cloud(956,402,1.72,'#fff4d6','#f5b955',-1)
  at(702,480+sin(t*2.1)*4,3.62,-.055)
  drawHero({dir:-1,action:0,age:0,jumps:1},t,true)
  end()
  path('M377 511 Q652 561 924 392 Q756 541 377 511 M512 539 Q813 532 963 347 Q873 537 512 539','#fff5ca')
  path('M431 518 Q812 549 965 346',null,'#ffa934',2)
  cloud(896,521,1.91,'#1a4d59','#dfb258',-1)
  cloud(652,554,1.62,'#245e64','#efc061')
  if(!logoLayer)logoLayer=brushCanvas(442,170,3,()=>{
    at(28,23,1,-.022)
    c.transform(1,0,-.1,1,0,0)
    logotype()
    end()
  })
  c.drawImage(logoLayer,38,88,442,170)
  leaves(t,1,19)
}
