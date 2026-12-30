const islands = [
  // grass, shade, patch, verge, trail, shore, tree light and shade
  ['#b7e654','#7aca53','#d0ed65','#a3cb3f','#ffdf9e','#efa356','#95dc3b','#35a956','#177858'],
  ['#ffe19a','#ffbb67','#ffeaac','#e59a4e','#fff1c9','#dc8b50','#a8ec64','#37bb88','#188e84'],
  ['#8a8bdd','#6154a4','#a9a0f4','#705aaf','#ffbf95','#ae6b8c','#ffb5e3','#b16ec5','#784595']
]
function flower(x,y,r,fill) {
  at(x,y,r,()=>{
    for(let i=0;i<5;i++){
      const a=i*Math.PI*.4
      oval(Math.sin(a)*5,Math.cos(a)*5,4,4,fill)
    }
    oval(0,0,3.5,3.5,'#ff9a22')
  })
}
function mushroom(x,y,s) {
  at(x,y,s,()=>{
    oval(0,11,19,6,'#47591a36')
    box(-9,-5,18,18,6,'#fff4c6','#8c4928',2.8)
    path('M-18 -4C-19 -20 -3 -29 7 -23Q22 -16 19 -3Q17 2 0 1Q-18 3 -18 -4Z',grad(-24,0,'#ff8f5c','#f83f33'),'#903522',3)
    oval(-7,-14,5,4,'#fffbdf',null,0,-.48)
    oval(9,-9,3.4,4,'#fffacb')
    for(const k of [-1,1]) oval(k*3.8,6,1.25,2.2,ink)
  },-.1)
}
function shrub(x,y,s,p,berries) {
  at(x,y,s,()=>{
    oval(1,19,48,16,'#285e374d')
    const shape='M-44 12Q-51 -5 -36 -12Q-37 -30 -19 -27Q-10 -46 10 -35Q27 -39 31 -23Q50 -20 45 -3Q57 11 37 20Q24 30 9 23Q-5 32 -21 23Q-36 26 -44 12Z'
    path(shape,p[8],'#305733',3.7)
    at(0,-6,.96,()=>{
      path(shape,p[7],null)
      path('M-44 4Q-44 -11 -34 -12Q-33 -27 -18 -25Q-7 -45 13 -32Q29 -34 32 -18Q41 -17 42 -5Q34 -15 22 -6Q14 -13 5 -6Q-7 3 -13 -5Q-23 -10 -28 -1Q-35 -3 -44 4Z',p[6],null)
      path('M-13 -24Q-6 -34 6 -29M-28 -15L-23 -18',null,'#ffffff88',5)
      path('M4 9Q9 16 14 6M-30 8Q-23 16 -19 8M22 -19Q20 -13 17 -15',null,p[8],3)
    })
    if(berries) {
      for(const [a,b] of [[-21,-6],[-10,1],[30,-15]]) {
        oval(a,b,6,6,'#fb4e43','#9e3d29',1.8)
        oval(a-1,b-2,2,1.7,'#ffe8bc')
      }
    }
  })
}
function fence(x,y,s,turn) {
  at(x,y,s,()=>{
    for(const b of [-12,6]) box(-54,b,108,11,4,'#e5974a','#8d5529',3)
    for(const a of [-38,0,38]){
      at(a,0,1,()=>{
        path('M-9 19L-9 -21L0 -29L9 -21L9 19Z',grad(-26,20,'#ffe59a','#eca453'),'#8d5529',3)
        line(-4,-17,-4,4,'#fff0ac',2)
        oval(0,-5,2,2,'#916043')
      })
    }
  },turn)
}
function renderLand(g) {
  const p=islands[g.map]
  let v=28439+g.map
  const rand=()=>((v=Math.imul(v,1664525)+1013904223>>>0)/4294967296)
  const coast='M15 180Q-5 103 73 93Q89 40 232 60Q325 25 439 55Q520 26 636 54Q732 26 820 62Q915 26 993 64Q1080 28 1158 69Q1250 67 1244 164Q1284 208 1250 280Q1280 365 1257 425Q1287 507 1246 541Q1245 625 1140 621Q1067 677 940 642Q799 688 704 655Q583 690 469 650Q331 680 232 645Q148 666 86 611Q14 613 29 540Q-12 504 20 418Q-9 352 18 301Q-15 229 15 180Z'
  at(0,20,1,()=>path(coast,'#d58641','#fffbd2',17))
  at(0,18,1,()=>path(coast,'#ca773f','#974d32',4))
  at(0,9,1,()=>path(coast,p[5],'#f9c36d',5))
  path(coast,grad(55,625,p[1],p[0],p[0],p[1]),'#568331',5)
  c.save()
  c.clip(paths.get(coast))
  path(coast,null,p[2],17)
  for(let i=0;i<400;i++){
    c.globalAlpha=.16+rand()*.21
    const x=rand()*1280,y=rand()*700
    oval(x,y,15+rand()*63,9+rand()*22,i%3?p[2]:p[1])
  }
  c.globalAlpha=1
  for(let i=0;i<480;i++){
    const x=rand()*1280,y=rand()*700
    if(i%3) {
      oval(x,y,1+rand()*3,2,i%2?'#fffbc58c':'#68431024')
      oval(x+6,y-4,1.6,1.6,'#ffffbe80')
    } else if(g.map!==1) {
      at(x,y,.45+rand()*.6,()=>path('M-9 -4L-4 2L0 -7L1 2L8 -2',null,i%2?'#fafba76b':'#336b2738',3))
    }
  }
  c.restore()
  const road=new Path2D()
  for(const [x,y] of g.path) road.lineTo(x,y)
  at(0,6,1,()=>paint(road,null,p[1],94))
  paint(road,null,p[2],94)
  paint(road,null,p[3],87)
  paint(road,null,p[5],81)
  at(0,3,1,()=>paint(road,null,p[4],74))
  c.save()
  c.setLineDash([16,12,4,13,32,6])
  paint(road,null,'#fffbe449',67)
  c.restore()
  let walked=0, next=175
  for(let i=1;i<g.path.length;i++){
    const [x,y]=g.path[i-1], [a,b]=g.path[i]
    const d=Math.hypot(a-x,b-y)
    if(!d) continue
    at(x,y,1,()=>{
      for(let j=0;j<Math.round(d/8);j++) {
        const u=rand()*d, h=rand()*60-28
        oval(u,h,1+rand()*5,1+rand()*2,j%4?'#d087412c':'#fffce48c')
        if(j%2===1) oval(u+6,h-4,1.8,1.5,'#d087412c')
      }
      while(walked+d>next){
        at(next-walked,1,1,()=>{
          for(const dx of [-6,6]) at(dx,0,1,()=>{
            path('M-5 -8L3 0L-5 8',null,'#d8853e80',7)
            path('M-5 -10L3 -2L-5 6',null,'#fff9d7',6)
          })
        })
        next+=330
      }
    },Math.atan2(b-y,a-x))
    walked+=d
  }
  const clear=(x,y,margin)=>g.nests.every(n=>Math.hypot(x-n.pos[0],y-n.pos[1])>margin+51) &&
    g.path.slice(1).every(([a,b],i)=>{
      const [u,v]=g.path[i],dx=a-u,dy=b-v
      const t=Math.max(0,Math.min(1,((x-u)*dx+(y-v)*dy)/(dx*dx+dy*dy||1)))
      return Math.hypot(x-u-t*dx,y-v-t*dy)>margin+45
    })
  for(let i=0;i<290;i++){
    const x=40+rand()*1200, y=90+rand()*490
    if(!clear(x,y,10)) continue
    if(i%4===0) {
      flower(x,y,.9,'#fff9e5'); flower(x+10,y+8,.62,'#ff8b75')
    } else if(i%4===1) {
      flower(x,y,.78,'#fffaa1')
    } else if(i%4===2) {
      oval(x,y,9,5,'#72824470')
      oval(x,y-2,8,4,'#ffffce9c')
      oval(x+11,y+2,4,3,'#95946d99')
    }
  }
  for(let x=15; x<1280; x+=60+rand()*56) {
    const s=.72+rand()*.69
    shrub(x,65+rand()*22,s,p,x%4<1)
    shrub(x+30,633+rand()*22,s,p,x%4>=2)
  }
  const bushes=[[30,258],[70,323],[14,358],[52,563],[154,583],[1219,144],[1197,388],[1240,437],
    [1144,388],[1121,91],[1260,265],[970,593],[369,602],[99,100],[608,595],[870,106],[536,98],
    [563,534],[667,146],[247,378],[502,384],[773,350],[1135,245],[121,234],[957,591],[67,491]]
  for(const [x,y] of bushes) if(clear(x,y,26)) shrub(x,y,.86+rand()*.55,p,rand()<.56)
  const props=[
    [[161,96,1,-.10],[1191,210,.84,.23],[86,505,.85,-.16],[749,597,1,-.09]],
    [[123,288,1,-.17],[691,380,.96,.2],[1166,152,.96,.25]],
    [[572,548,1,.09],[979,97,.8,.12],[1189,283,.75,-.12]]
  ][g.map]
  for(const args of props) fence(...args)
  for(const [x,y] of [[114,278],[1210,423],[482,113],[106,555],[675,578],[752,306],[974,402],[1132,132],[528,546],[586,346],[930,222]]) {
    if(!clear(x,y,16)) continue
    mushroom(x,y,.85)
    mushroom(x+18,y+4,.48)
  }
  if(g.map===1) {
    for(const [x,y] of [[198,145],[820,561],[1170,347],[98,373],[522,367]]) {
      at(x,y,1.1,()=>{
        star(0,0,24,'#ff8055','#b44837',2,.45)
        for(let i=0;i<2;i++) oval(i*9-5,-1,2,3,ink)
        oval(-9,5,2,2,'#ffb397'); oval(7,5,2,2,'#ffb397')
      })
    }
  }
}
