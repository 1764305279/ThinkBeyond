// The poster and the game share the same hand-pixelled sprites. World coordinates
// and all interactive states come from the engine, including the dormant bridges.
const duoColors=[
 {glow:'#4fffe4',light:'#c4fffb',mid:'#14cdd1',shade:'#16789b',deep:'#154766'},
 {glow:'#ffad3f',light:'#ffe798',mid:'#f67228',shade:'#ac3935',deep:'#632e3a'}
]
const duoSprites={
 rabbit:[
  '..###....###....',
  '.#~oo#..#~oo#...',
  '.#~+o#..#~+o#...',
  '.#o+o#..#o+o#...',
  '..#oo####oo#....',
  '..#o~~~~oooo##..',
  '.#ooo~~ooooooo#.',
  '.#++ooowwwwwoo#.',
  '.#++owwwwwwwww#.',
  '.#++ww#*www#*w#.',
  '.#++ww##www##w#.',
  '.#-+wbwww#wwwb#.',
  '..#-+wwwwwwww#..',
  '...##++++++##...'
 ],
 tanuki:[
  '..###......###..',
  '.#~oo######ooo#.',
  '.#o*+o~~~~oo*o#.',
  '.#+*ooo~~ooo+o#.',
  '..#++ooowwoooo#.',
  '.#++wowowwowow#.',
  '.#+w****ww****#.',
  '#-ww**#~ww*#~*w#',
  '#-ww**##ww*##*w#',
  '.#-+wbwww#wwwb#.',
  '..#+wwwwwwwww#..',
  '...##++++++##...'
 ],
 puff:['.###.','#www#','#ww~#','.###.'],
 tail:[
  '.####.....',
  '#~~++#....',
  '#w~++*##..',
  '#ww+**oo#.',
  '.#***oo**#',
  '..##oo***#',
  '....#####.'
 ],
 coat:[
  '.#########.',
  '#ooooooooo#',
  '#++-+++++-#',
  '#++#wwwww+#',
  '#-+#wwwww-#',
  '.#-+++++-#.',
  '..#######..'
 ],
 foot:['.###.','#ooo#','#####'],
 seed:[
  '.###...###.',
  '.#~o###~o#.',
  '..#+o#oo#..',
  '...##o##...',
  '..#ooooo#..',
  '.#o~~~~oo#.',
  '.#o~wwooo#.',
  '.#ooowoo+#.',
  '.#++ooo++#.',
  '..#+++++#..',
  '...#---#...',
  '....###....'
 ]
}
const duoBitmaps=new Map()
function duoSprite(ctx,owner,name,x,y){
 const key=owner+name
 if(!duoBitmaps.has(key)){
  const canvas=document.createElement('canvas'),rows=duoSprites[name]
  canvas.width=rows[0].length
  canvas.height=rows.length
  const brush=canvas.getContext('2d')
  const {glow,light,mid,shade,deep}=duoColors[owner]
  const colors={'#':'#17172f',w:'#fff8db',b:'#ff8b81',o:glow,'~':light,'+':mid,'-':shade,'*':deep}
  rows.forEach((row,j)=>[...row].forEach((pixel,i)=>{
   if(pixel==='.')return
   brush.fillStyle=colors[pixel]
   brush.fillRect(i,j,1,1)
  }))
  duoBitmaps.set(key,canvas)
 }
 ctx.drawImage(duoBitmaps.get(key),x,y)
}
function duoGlow(ctx,x,y,r,color){
 const halo=ctx.createRadialGradient(x,y,0,x,y,r)
 halo.addColorStop(0,color)
 halo.addColorStop(1,color.slice(0,7)+'00')
 ctx.fillStyle=halo
 ctx.fillRect(x-r,y-r,2*r,2*r)
}
function duoAnimal(ctx,p,owner,t){
 ctx.save()
 ctx.translate(Math.round(p.x),Math.round(p.y))
 const color=duoColors[owner]
 const stride=p.moving?Math.round(Math.sin(t*19)):0
 const bounce=p.moving?Math.abs(stride):Math.round(Math.sin(t*3+owner)*.6)
 if(p.inv>0)ctx.globalAlpha=.75+.24*Math.sin(t*24)
 duoGlow(ctx,0,-20,37,color.glow+'80')
 ctx.scale(p.facing*2,2)
 if(p.grounded){
  ctx.fillStyle='#0b162d9e'
  ctx.fillRect(-8,-1,16,2)
 }
 const step=p.grounded?stride*2:2
 duoSprite(ctx,owner,'foot',-5-step,-3+Math.min(stride,0))
 duoSprite(ctx,owner,'foot',1+step,p.grounded?-3-Math.max(stride,0):-5)
 const tailY=p.grounded?Math.round(Math.sin(t*5+owner)):-2
 if(owner===0)duoSprite(ctx,owner,'puff',-9,-7+tailY)
 else duoSprite(ctx,owner,'tail',-13,-10+tailY)
 duoSprite(ctx,owner,'coat',-5,-9)
 ctx.fillStyle=owner===0?'#ff796a':'#49ffe1'
 ctx.fillRect(-5,-8,10,2)
 ctx.fillRect(-7,-7,3,2)
 ctx.fillRect(-9,-6,3,2)
 const headY=p.grounded?bounce:1
 if(owner===0)duoSprite(ctx,owner,'rabbit',-8,-21-headY)
 else duoSprite(ctx,owner,'tanuki',-8,-19-headY)
 ctx.restore()
}
function duoSeed(ctx,seed,t){
 const {x,y,owner}=seed
 ctx.save()
 ctx.translate(x,y+Math.round(2*Math.sin(t*3+x)))
 duoGlow(ctx,0,0,27,duoColors[owner].glow+'ed')
 ctx.scale(2,2)
 duoSprite(ctx,owner,'seed',-5,-6)
 ctx.fillStyle='#fffde9'
 ctx.fillRect(-7,-5,3,1)
 ctx.fillRect(-6,-6,1,3)
 ctx.restore()
}
let duoPoster
function duoBadge(){
 if(!duoPoster){
  const canvas=document.createElement('canvas')
  canvas.width=480
  canvas.height=270
  const ctx=canvas.getContext('2d')
  ctx.imageSmoothingEnabled=false
  ctx.scale(3,3)
  duoAnimal(ctx,{x:55,y:65,facing:1,grounded:true},0,0)
  duoAnimal(ctx,{x:101,y:61,facing:-1,grounded:false},1,0)
  ctx.setTransform(2,0,0,2,0,0)
  duoSeed(ctx,{x:120,y:38,owner:1},0)
  duoSeed(ctx,{x:41,y:80,owner:0},0)
  duoPoster=canvas.toDataURL()
 }
 return '<img class="decor" aria-hidden="true" alt="" style="width:100%;height:100%" src="'+duoPoster+'">'
}

function paintDuo(ctx,state,reduce){
 const t=reduce?0:state.time
 const edge='#12192e'
 function block(color,x,y,w,h){
  ctx.fillStyle=color
  ctx.fillRect(x,y,w,h)
 }
 function platform({x,y,w}){
  block(edge,x,y,w,19)
  block(edge,x+5,y+19,w-10,4)
  block('#554160',x+3,y+4,w-6,13)
  for(let i=5;i<w-18;i+=21){
   const drop=(i+x)%5
   block('#95615d',x+i,y+8,16,5+drop)
   block('#352d49',x+i+7,y+15+drop,12,4)
   block('#24694e',x+i,y+4,6,7+drop)
   if(drop===0){
    block('#20524b',x+i,y+9,3,22)
    block('#43a65e',x+i-3,y+22,4,4)
    block('#9ad956',x+i+3,y+27,4,3)
   }
  }
  block('#248457',x,y,w,8)
  block('#86db4b',x,y,w,5)
  block('#e1ff8c',x+2,y,w-4,2)
  for(let i=10;i<w-10;i+=16+(i%7)){
   block('#339a55',x+i,y+3,7,3)
   block('#97e54b',x+i+4,y-3,3,4)
   if(i%3)block('#ecff96',x+i+7,y-6,3,3)
  }
 }
 function pool({x,y,w,owner}){
  const {glow,light,mid,shade,deep}=duoColors[owner]
  const mist=ctx.createLinearGradient(x,y-24,x,y)
  mist.addColorStop(0,glow+'00')
  mist.addColorStop(1,glow+'73')
  block(mist,x,y-24,w,24)
  block(edge,x-2,y,w+4,24)
  block(deep,x,y,w,21)
  block(shade,x,y,w,16)
  block(mid,x,y,w,11)
  block(glow,x,y,w,6)
  block(light,x,y,w,2)
  for(let i=4;i<w-12;i+=13){
   const wave=Math.round(Math.sin(t*4+i)*2)
   block(glow,x+i,y+4+wave,7,4)
   block('#ffffff',x+i+wave,y-1+wave,8,2)
   block(glow,x+i+5,y-6-2*wave,2,2)
   block(mid,x+i+wave,y+13+wave,4,3)
  }
 }
 function bridge({x,y,w,owner,active}){
  const {glow,light,mid,shade,deep}=duoColors[owner]
  if(active){
   block(edge,x,y,w,16)
   block(deep,x+2,y+3,w-4,11)
   for(let i=4;i<w-11;i+=14){
    block(shade,x+i,y+3,12,10)
    block(mid,x+i,y+3,12,5)
    block(light,x+i+3,y+8,3,3)
   }
   block(glow,x,y,w,4)
   block(light,x,y,w,2)
  }else{
   block(edge+'69',x,y,w,11)
   for(let i=0;i<w-7;i+=14)block(glow,x+i,y,8,3)
  }
  for(const end of [x,x+w-7]){
   block(deep,end-1,y-3,9,17)
   block(glow,end,y-3,7,12)
   block(light,end,y-3,7,3)
  }
 }
 function plate({x,y,owner,pressed}){
  const {glow,light,mid,deep}=duoColors[owner]
  const top=pressed?y-3:y-8
  block(edge,x-32,top-2,64,y-top+6)
  block(deep,x-29,top,58,y-top+2)
  block(mid,x-29,top,58,5)
  block(glow,x-29,top,58,3)
  block(light,x-23,top,46,2)
  if(pressed||state.locked)return
  const hover=y-26+Math.round(Math.sin(t*4)*2)
  duoGlow(ctx,x,hover,22,deep)
  for(let i=0;i<4;i++)block(glow,x-10+i*2,hover+i*3,20-i*4,3)
  block(light,x-10,hover,20,2)
 }
 function gateway({x,y,open}){
  ctx.save()
  ctx.translate(x,y)
  block(edge,-38,-67,76,67)
  block('#673e4a',-35,-64,70,64)
  for(const side of [-1,1]){
   ctx.scale(side,1)
   block(edge,33,-20,8,20)
   block(edge,39,-10,9,10)
   block('#905245',25,-58,10,55)
   block('#905245',33,-16,5,16)
   block('#905245',37,-7,6,7)
   block('#db884b',26,-53,4,40)
   block('#db884b',30,-18,3,10)
   block('#4c303e',31,-48,3,17)
   block('#377559',35,-27,5,9)
   block('#86cd50',38,-27,5,4)
   ctx.scale(side,1)
  }
  // Stepped arch, recessed timber door and a leaf crown.
  block(edge,-26,-38,52,38)
  block(edge,-21,-46,42,12)
  block(edge,-14,-51,28,12)
  const arch=open?'#fff4ab':'#352438'
  block(arch,-22,-36,44,36)
  block(arch,-17,-43,34,11)
  block(arch,-11,-47,22,6)
  if(open){
   duoGlow(ctx,0,-19,56,'#fff6b1')
   block('#fffdee',-16,-30,32,30)
   block('#fffdee',-9,-37,18,12)
  }else{
   for(let i=-19;i<19;i+=8)block('#66404a',i,-35,6,34)
   block(edge,-11,-28,22,17)
   block('#ffe379',-6,-36,12,10)
   block(edge,-3,-33,6,7)
   block('#ffac3c',-9,-26,18,13)
   block('#fff5ac',-9,-26,18,3)
   block('#643949',-2,-22,4,6)
  }
  for(const [left,top] of [[-46,-67],[9,-68],[-25,-76],[-7,-80]]){
   block('#173f3e',left,top+5,36,12)
   block('#278259',left+3,top,30,13)
   block('#85cc43',left+7,top-3,19,9)
   block('#c7f174',left+9,top-3,9,4)
   block('#ffe47a',left+11,top+7,4,4)
  }
  ctx.restore()
 }
 ctx.save()
 ctx.imageSmoothingEnabled=false
 block('#03152e69',0,0,960,540)
 block('#10182bd6',0,455,960,85)
 for(const piece of state.platforms)platform(piece)
 for(const water of state.pools)pool(water)
 for(const span of state.bridges)bridge(span)
 for(const pad of state.plates)plate(pad)
 gateway(state.exit)
 for(const seed of state.seeds)if(!seed.taken)duoSeed(ctx,seed,t)
 state.players.forEach((player,index)=>duoAnimal(ctx,player,index,t))
 ctx.restore()
}
