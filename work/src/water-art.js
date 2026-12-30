// The terrain and liquid positions come from Rust. The card and the bath use the same otter.
const {paintWater,waterBadge}=(()=>{
 const fields=new WeakMap()
 const ink='#492438'
 const circle=Math.PI*2
 function layer(width,height){
  const canvas=document.createElement('canvas')
  canvas.width=width
  canvas.height=height
  const ctx=canvas.getContext('2d')
  ctx.lineJoin=ctx.lineCap='round'
  return ctx
 }
 function gradient(ctx,top,bottom,...colors){
  const paint=ctx.createLinearGradient(0,top,0,bottom)
  colors.forEach((color,i)=>paint.addColorStop(i/(colors.length-1),color))
  return paint
 }
 function shape(ctx,path,fill,stroke,width=2){
  if(typeof path==='string')path=new Path2D(path)
  if(fill){ctx.fillStyle=fill;ctx.fill(path)}
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke(path)}
 }
 function oval(ctx,x,y,rx,ry,fill,stroke,width,angle=0){
  const path=new Path2D()
  path.ellipse(x,y,rx,ry,angle,0,circle)
  shape(ctx,path,fill,stroke,width)
 }

 // Trace just the exposed tile edges. Rounding their corners keeps a dug stroke continuous.
 function contours(grid,solid){
  const columns=grid[0].length,stride=columns+1,cell=960/columns
  const edges=new Map()
  function edge(a,b){
   if(!edges.has(a))edges.set(a,[])
   edges.get(a).push(b)
  }
  for(let y=0;y<grid.length;y++){
   for(let x=0;x<columns;x++){
    if(!solid(grid[y][x]))continue
    const a=y*stride+x,b=a+stride
    if(!solid(grid[y-1]?.[x]))edge(a,a+1)
    if(!solid(grid[y][x+1]))edge(a+1,b+1)
    if(!solid(grid[y+1]?.[x]))edge(b+1,b)
    if(!solid(grid[y][x-1]))edge(b,a)
   }
  }
  const px=v=>v%stride*cell,py=v=>Math.floor(v/stride)*cell
  const loops=[]
  for(const start of edges.keys()){
   while(edges.get(start).length){
    const path=new Path2D()
    const first=edges.get(start).pop()
    const sx=(px(start)+px(first))/2,sy=(py(start)+py(first))/2
    path.moveTo(sx,sy)
    let v=first,left=px(start),top=py(start),right=left,bottom=top
    while(v!==start){
     const x=px(v),y=py(v),next=edges.get(v).pop()
     left=Math.min(left,x)
     right=Math.max(right,x)
     top=Math.min(top,y)
     bottom=Math.max(bottom,y)
     path.quadraticCurveTo(x,y,(x+px(next))/2,(y+py(next))/2)
     v=next
    }
    path.quadraticCurveTo(px(start),py(start),sx,sy)
    path.closePath()
    loops.push({path,left,top,right,bottom})
   }
  }
  return loops
 }

 function sandstone(width,height){
  const ctx=layer(width,height)
  ctx.scale(width/960,height/540)
  ctx.fillStyle=gradient(ctx,40,540,'#ffd385','#ee9b58','#cb633e','#9f4050')
  ctx.fillRect(0,0,960,540)
  let seed=97
  const random=()=>((seed=seed*16807%2147483647)/2147483647)
  for(let i=0;i<10;i++){
   const y=68+i*52
   const path=new Path2D()
   path.moveTo(-5,y)
   for(let x=0;x<960;x+=160)path.quadraticCurveTo(x+75,y+random()*100-50,x+160,y+random()*50-25)
   path.lineTo(965,550)
   path.lineTo(-5,550)
   shape(ctx,path,i%2?'#ffdf9320':'#8b253219','#ffeca624',3)
  }
  for(let i=0;i<620;i++){
   const x=random()*960,y=random()*540,r=1+random()**5*10
   const angle=random()-.5
   oval(ctx,x,y,r,r*.55,'#8b383532',null,0,angle)
   oval(ctx,x,y+r*.4,r*.68,r*.24,'#ffeaab55',null,0,angle)
  }
  return ctx.canvas
 }

 function stone(ctx,{path,left,right,top,bottom}){
  const width=right-left,height=bottom-top
  ctx.save()
  ctx.translate(0,5)
  shape(ctx,path,'#532b4766','#532b4766',6)
  ctx.translate(0,-5)
  shape(ctx,path,gradient(ctx,top,bottom,'#c8d9df','#7991ad','#44486b'), '#323055',6)
  ctx.clip(path)
  ctx.translate(left,top)
  ctx.scale(width/100,height/60)
  shape(ctx,'M0 0H100L74 10 38 7 14 16 0 31Z','#f5f2e2a6')
  shape(ctx,'M100 5L83 37 60 47 18 43 0 28V60H100Z','#2b31564d')
  shape(ctx,'M0 10L14 16 24 39 4 34Z M83 37L95 12 100 42 88 52Z','#c1dae348')
  if((left+top)%60>24)ctx.transform(-1,0,0,1,100,0)
  shape(ctx,'M31 0L41 14 37 23 47 34 39 22 45 13 38 0Z M61 60L73 40 87 34 74 42 68 60Z','#363656a8')
  shape(ctx,'M16 9L25 6 30 6M54 11L66 12',null,'#e9f9ffbf',2.5)
  oval(ctx,24,24,3.5,3,'#44476c66')
  oval(ctx,30,30,1.6,1.6,'#44476c88')
  ctx.restore()
 }

 function grass(ctx,grid,theme){
  const colors={wood:['#236053','#7bc749','#def568'],sky:['#49604a','#99c553','#fdf883'],
   sea:['#184666','#199f9a','#76ffe5'],neon:['#442558','#b758c5','#ffbdea']}[theme]
  const cell=960/grid[0].length
  for(let x=0;x<grid[0].length;x++){
   const row=grid.findIndex(line=>line[x]==='s')
   if(row<0||row*cell>84)continue
   const y=row*cell
   ctx.save()
   ctx.translate((x+.5)*cell,y)
   oval(ctx,0,7,10,10+x%4,'#8d402f55')
   oval(ctx,0,4,10,10+x%3,colors[0])
   oval(ctx,0,0,10,8+x%3,colors[1])
   oval(ctx,-1,-5,9,4,colors[2])
   if(x%3===0){
    ctx.rotate(Math.sin(x)*.3)
    shape(ctx,'M0 0Q-18-14-12-22Q-2-21 0-6Q6-27 15-20Q14-10 0 0',colors[1],colors[0])
   }
   if(x%11===2){
    shape(ctx,'M0 0Q3-12 0-24',null,colors[0],3)
    for(let i=0;i<5;i++)oval(ctx,5*Math.sin(i*circle/5),-24+5*Math.cos(i*circle/5),4,4,x%2?'#ff806d':'#fff7e5')
    oval(ctx,0,-24,4,4,'#ffae29')
   }
   ctx.restore()
  }
 }

 // Cache the cutaway independently from the moving water; replace it on digs and resizes.
 function field(ctx,theme,grid){
  const {width,height}=ctx.canvas
  let cache=fields.get(ctx)
  if(!cache||cache.canvas.width!==width||cache.canvas.height!==height){
   const paint=layer(width,height)
   paint.scale(width/960,height/540)
   cache={canvas:paint.canvas,paint,soil:sandstone(width,height)}
   fields.set(ctx,cache)
  }
  const key=theme+grid.join('')
  if(cache.key===key)return cache.canvas
  const paint=cache.paint
  paint.clearRect(0,0,960,540)
  paint.fillStyle=gradient(paint,42,135,'#351d3400','#4c2741','#392439')
  paint.fillRect(0,0,960,540)
  const land=new Path2D()
  for(const loop of contours(grid,tile=>tile==='s'||tile==='#'))land.addPath(loop.path)
  paint.save()
  paint.translate(0,6)
  shape(paint,land,'#221935','#221935',5)
  paint.restore()
  paint.save()
  paint.clip(land)
  paint.drawImage(cache.soil,0,0,960,540)
  shape(paint,land,null,'#ffed9655',14)
  shape(paint,land,null,'#90402f',5)
  paint.restore()
  for(const rock of contours(grid,tile=>tile==='#'))stone(paint,rock)
  grass(paint,grid,theme)
  cache.key=key
  return cache.canvas
 }

 function otter(ctx,time,happy){
  ctx.save()
  ctx.translate(17,19+Math.sin(time*2.3)*1.5)
  ctx.rotate(-.08+.035*Math.sin(time*1.8))
  const fur=gradient(ctx,-32,32,'#fbb55b','#c87341','#834033')
  oval(ctx,0,35,33,26,fur,ink,3)
  oval(ctx,0,34,23,15,'#fff0cc')
  for(const side of [-1,1]){
   oval(ctx,34*side,-18,10,11,'#b96940',ink,3)
   oval(ctx,34*side,-18,6,6,'#753538')
  }
  shape(ctx,'M-42 0Q-38-33 0-33Q38-33 42 0C49 38-49 38-42 0Z',fur,ink,3.5)
  shape(ctx,'M-37 6Q-29 1-17 4Q0-6 17 4Q29 1 37 6C33 31-33 31-37 6Z','#ffe7b2')
  for(const side of [-1,1]){
   ctx.save()
   ctx.scale(side,1)
   if(happy||time%3.7>3.53)shape(ctx,'M13-2Q18-9 23-2',null,ink,3)
   else{
    oval(ctx,18,-4,4.8,6.4,'#2e1926')
    oval(ctx,16.5,-6,1.8,1.9,'#fff')
   }
   oval(ctx,25,6,7,3.5,'#ed8271')
   shape(ctx,'M0 9Q6 17 11 10M32 7L49 4M32 11L47 15',null,ink,2)
   ctx.restore()
  }
  shape(ctx,'M-7 4C-8-1 8-1 7 4Q0 14-7 4Z',ink)
  oval(ctx,-2,3,2,1,'#ffdfcc')
  // A little yuzu with a leaf, balanced on the otter's head.
  oval(ctx,5,-32,11,10,'#ff9e22',ink,2.5)
  oval(ctx,2,-36,4,2,'#ffe774')
  shape(ctx,'M5-41Q11-54 21-48Q16-37 5-41Z','#a1de50','#355341')
  ctx.restore()
 }

 function bath(ctx,time,fullness,happy){
  const wood=gradient(ctx,22,98,'#ffe17c','#e07b3e','#a84333')
  ctx.save()
  ctx.translate(72,21+Math.sin(time*2)*3)
  shape(ctx,'M0 0Q-5-7 0-15T0-30M9-2Q4-8 9-14T9-26',null,'#fff7e98c',3)
  ctx.restore()
  shape(ctx,'M-94 28L-83 80C-75 105 75 105 83 80L94 28Z',wood,ink,4)
  for(let x=-72;x<=72;x+=24){
   shape(ctx,'M'+x+' 47l'+(-x*.12)+' '+(49-x*x*.002),null,'#9b4331',2.5)
  }
  shape(ctx,'M-88 63Q0 91 88 63L86 73Q0 101-86 73Z','#515175',ink,2.5)
  for(const x of [-60,-15,15,60])oval(ctx,x,82-x*x*.002,2,2,'#ffe4a4')
  oval(ctx,0,28,94,26,'#ffe080',ink,4)
  oval(ctx,0,28,84,19,'#853c34',ink,3)
  oval(ctx,0,35-fullness*6,81,10+fullness*7,gradient(ctx,14,46,'#008fc2','#6effee'),'#e2ffff',2)
  ctx.save()
  ctx.clip(new Path2D('M-94-40V28C-86 63 86 63 94 28V-40Z'))
  otter(ctx,time,happy)
  ctx.restore()
  shape(ctx,'M-94 28C-86 63 86 63 94 28L92 41C81 73-81 73-92 41Z','#f7b853',ink,3)
  shape(ctx,'M-75 44Q-22 62 74 45',null,'#ffea98',3)
  for(const side of [-1,1]){
   const x=17+side*27
   oval(ctx,x,51,10,8,'#cd7c45',ink,2.5)
   oval(ctx,x,48,6,3,'#f2ac58')
  }
  ctx.save()
  ctx.translate(-55,-3+Math.sin(time*3)*3)
  shape(ctx,'M0-25C-2-19-15-9-15 1A15 15 0 0 0 15 1C15-9 2-19 0-25Z','#15c0f3','#e2ffff',3)
  shape(ctx,'M0-8V7M-6 1L0 7 6 1',null,'#fff',3)
  ctx.restore()
  for(const x of [-75,69,82]){
   const y=18-(time*19+x+99)%48
   const bend=Math.sin(x+time*3)*4
   oval(ctx,x+bend,y,5,5,'#ecffff52','#f2ffffcf',1.5)
   oval(ctx,x+bend-1.5,y-2,1.5,1.5,'white')
  }
 }

 function liquid(ctx,drops,time){
  const body=new Path2D()
  for(const {x,y} of drops){
   body.moveTo(x+8.8,y)
   body.arc(x,y,8.8,0,circle)
  }
  ctx.save()
  ctx.translate(0,2)
  shape(ctx,body,'#007fcf')
  ctx.translate(0,-3.5)
  shape(ctx,body,'#c6ffff')
  ctx.translate(0,2)
  shape(ctx,body,gradient(ctx,58,204,'#42fff3','#09cfed','#0caeef'))
  for(const {x,y} of drops){
   const sparkle=Math.sin(x*4+y*2+time*2)
   ctx.globalAlpha=Math.abs(sparkle)**10
   if(sparkle>.75)oval(ctx,x-1,y-2,3.5,1.8,'#efffffcc')
   if(sparkle<-.86)oval(ctx,x,y,2.5,2.5,null,'#e3ffffb5',1.3)
  }
  ctx.restore()
 }

 function paintWater(ctx,c,state,reduce){
  const time=reduce?0:state.time
  ctx.save()
  ctx.lineJoin=ctx.lineCap='round'
  ctx.drawImage(field(ctx,c.theme,state.grid),0,0,960,540)
  liquid(ctx,state.drops,time)
  ctx.translate(state.bath.x,state.bath.y)
  ctx.scale(state.bath.width/168,1)
  bath(ctx,time,state.count/c.target,state.outcome==='won'||state.outcome==='cleared')
  ctx.restore()
 }

 let badge
 function waterBadge(){
  if(!badge){
   const ctx=layer(440,300)
   ctx.translate(220,86)
   ctx.scale(2,2)
   bath(ctx,0,1,false)
   const image=ctx.canvas.toDataURL('image/webp',.94)
   badge='<span class="decor" aria-hidden="true"><img alt="" style="position:absolute;width:60%;top:13%;left:20%;filter:drop-shadow(0 4px 7px #23223499)" src="'+image+'"></span>'
  }
  return badge
 }
 return {paintWater,waterBadge}
})()
