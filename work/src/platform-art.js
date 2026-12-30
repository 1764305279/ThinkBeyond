// Draw the Rust stage snapshot in the same 960 × 540 world as the other modes.
// One set of pixel shapes serves both the animated couriers and the SVG covers.
const platformArt=(()=>{
 const ink='#14152f',ivory='#fff8da',amber='#ffcb53',mint='#55f4db',orange='#ffae52'
 const suits=[
  {a:'#e1fff6',b:mint,c:'#16bfbc',d:'#186781',r:'#ae244e',s:'#ff5151',t:'#ff9c70'},
  {a:'#fff1c6',b:orange,c:'#ff742f',d:'#ae3b42',r:'#50379f',s:'#a887ff',t:'#ebcdff'}
 ].map(p=>({k:ink,v:'#222544',w:ivory,g:amber,...p}))

 function cut(rows){
  const paths={}
  rows.forEach((line,y)=>{
   for(const m of line.matchAll(/([^.])\1*/g)){
    const color=m[1],n=m[0].length
    paths[color]=(paths[color]||'')+`M${m.index} ${y}h${n}v1h-${n}z`
   }
  })
  return Object.entries(paths).map(([color,d])=>({color,d,shape:new Path2D(d)}))
 }
 const coat=cut([
  '...kkk............',
  '...kwwkk..........',
  '....kggkkkkkk.....',
  '...kkkaaaaabbkk...',
  '..kdabbbbbbbbbkk..',
  '.kdcbbbccccccccck.',
  '.kdbbccdkkkkkkkkk.',
  'kkkcccdkvvvvvvvvkk',
  'kgkkccdkvwwvvvwwvk',
  'kwgkccdkvwwvvvwwvk',
  'kgdkccdkvagvvvagvk',
  '.kkdccdkvvvvvvvvk.',
  '..kkdccckkkkkkkk..',
  '...kkcdbbbbbbbk...',
  '...kstssssssgtk...',
  '...krrrssssggkk...',
  '....kkccccwwck....',
  '....kddcccggck....',
  '....kdddddccdk....',
  '.....kkkkkkkk.....'
 ])
 const shoe=cut(['.kkkk.','kdcckk','kbbbck','kkkkkk'])
 const hand=cut(['.kkk.','kabck','kbcdk','.kkk.'])
 const tail=cut(['...kkkkkkk','kkkttsssst','ksssssrrrs','.krrrkkkkk','kkk........'])
 const tip=cut(['kkkkk.','.ktssk','..kssk','.ksrrk','kkk...'])
 const digits=[
  ['.bb..','bbb..','.bb..','.bb..','bbbb.'],
  ['bbbb.','...bb','.bbb.','bb...','bbbbb'],
  ['.....','....b','b..bb','bbbb.','.bb..']
 ].map(cut)

 // Feet and hands swing in opposition. A separate two-part scarf trails behind.
 function courier(part,running,air,phase,bob,wave){
  part(tip,-9,11+bob+wave)
  part(tail,-4,12+bob)
  part(hand,air?0:2+phase,air?15:15+bob)
  part(shoe,air?1:4-phase,air?16:18-Math.max(0,phase))
  part(shoe,air?12:9+phase,air?18:18+Math.min(0,phase))
  part(coat,0,bob)
  part(hand,air?15:11-phase,air?11:running?15+bob:16+bob)
 }
 const themes={
  sky: ['#33294c','#695073','#956381','#377578','#80c57a','#fff2ac'],
  wood:['#20233e','#583653','#975453','#046b5a','#67c447','#d8ff7d'],
  sea: ['#0e213b','#1c4965','#37668c','#117784','#21bca9','#a0fff1'],
  neon:['#10132f','#2a2856','#5c4c8e','#4641a0','#3c9de8','#8ffffe']
 }
 function box(x,color,a,b,w,h){
  x.fillStyle=color;x.fillRect(a,b,w,h)
 }
 function poly(x,color,coords){
  x.fillStyle=color;x.beginPath();x.moveTo(coords[0],coords[1])
  for(let i=2;i<coords.length;i+=2)x.lineTo(coords[i],coords[i+1])
  x.closePath();x.fill()
 }
 function glow(x,a,b,r,color){
  const g=x.createRadialGradient(a,b,0,a,b,r)
  g.addColorStop(0,color+'ad');g.addColorStop(1,color+'00')
  box(x,g,a-r,b-r,r*2,r*2)
 }
 function spark(x,a,b,size,color){
  box(x,color,a-1,b-size,2,2*size)
  box(x,color,a-size,b-1,2*size,2)
  box(x,ivory,a-2,b-2,4,4)
 }
 function figure(x,p,i,t){
  const flying=!p.grounded,moving=Math.abs(p.vx)>1
  const stride=moving?Math.round(3*Math.sin(t*19)):0
  const bob=flying?0:moving?-Math.round(Math.abs(stride)/3):Math.round(.52*Math.sin(t*4))
  x.save()
  x.translate(Math.round(p.x),Math.round(p.y))
  if(p.grounded){
   box(x,'#0a15216b',-18,-1,36,4)
   if(moving&&t){
    for(let j=0;j<3;j++){
     const f=(t*4+j/3)%1
     box(x,'#fff7d2a0',-p.facing*(13+19*f),-2-6*f,5-3*f,3)
    }
   }
  }
  if(p.inv>0){glow(x,0,-22,38,ivory);x.globalAlpha=.7+.23*Math.cos(t*22)}
  x.scale(p.facing*2,2)
  x.translate(-9,-22)
  const wave=flying?(p.vy<0?2:-2):Math.round(Math.sin(t*(moving?15:5)))
  courier((glyph,a,b)=>{
   x.save();x.translate(a,b)
   for(const {color,shape} of glyph){x.fillStyle=suits[i][color];x.fill(shape)}
   x.restore()
  },moving,flying,stride,bob,wave)
  x.restore()
 }
 // At the meeting point the front sprite can completely obscure its partner.
 function showPair(x,a,b){
  if(Math.abs(a.x-b.x)>32||Math.abs(a.y-b.y)>42)return
  const center=Math.max(27,Math.min(933,Math.round((a.x+b.x)/2)))
  const top=Math.max(78,Math.round(Math.min(a.y,b.y))-70)
  box(x,ink,center-25,top,50,24)
  for(let i=0;i<2;i++){
   const left=center+((a.x<=b.x?i:1-i)*23)-22
   box(x,suits[i].b,left,top+2,21,20)
   x.save();x.translate(left+3,top+4);x.scale(3,3);x.fillStyle=ink
   x.fill(digits[i][0].shape);x.restore()
  }
 }

 // The top highlight is always at the collision plane. Decoration hangs below.
 function ledge(x,p,theme){
  const {w,h}=p,[dark,rock,facet,shade,grass,sun]=themes[theme]
  x.save();x.translate(p.x,p.y)
  box(x,dark,2,4,w-4,h-4)
  box(x,rock,5,8,w-10,h-12)
  if(theme==='neon'){
   for(let i=10;i<w-14;i+=30){
    poly(x,dark,[i,11,i+11,11,i+6,19,i-5,19])
    box(x,facet,i+10,15,3,3)
   }
   for(const end of [4,w-16]){
    box(x,ink,end,7,12,h-9)
    box(x,facet,end+2,8,8,9)
    box(x,ivory,end+4,10,4,4)
   }
   if(h>30){
    box(x,dark,5,23,w-10,h-23)
    for(let i=11;i<w-21;i+=48){
     box(x,rock,i,26,17,h-26);box(x,facet,i+2,26,3,9)
     box(x,'#ff5eac',i+7,32,7,3)
    }
   }
  }else{
   // Stable chiseled facets and moss, seeded by the authored tile position.
   for(let j=12;j<h-5;j+=13)for(let i=8+(j%2)*9;i<w-23;i+=24){
    const n=(i*7+j*3+p.x)%11
    box(x,n>4?dark:facet,i,j,9+n,4)
    box(x,n>4?dark:facet,i+3,j+4,7,3)
   }
   for(let i=8;i<w-12;i+=21){
    const n=(i*13+p.x)%9
    box(x,shade,i,8,7+n,4+n)
    box(x,grass,i,7,5+n,2+n/2)
    if(theme==='sea'&&n<4){
     box(x,'#e56179',i+4,-12,4,12)
     box(x,'#ff9b7d',i,-6,12,3)
     box(x,'#ff9b7d',i+10,-10,3,6)
     box(x,ivory,i+4,-12,4,2)
    }else if(n<4){
     box(x,grass,i+4,-4,3,5)
     box(x,sun,i,-7,4,4)
     box(x,grass,i+7,-3,4,4)
     if(n===2)box(x,theme==='wood'?'#ff7458':ivory,i+2,-10,5,5)
    }
    if(n===5||n===7){
     box(x,shade,i,h-6,4,14)
     box(x,grass,i+4,h+4,5,5)
    }
   }
  }
  box(x,ink,0,0,w,10)
  box(x,shade,2,2,w-4,6)
  box(x,grass,2,2,w-4,4)
  box(x,sun,3,0,w-6,3)
  if(theme==='neon')for(let i=24;i<w-24;i+=38)box(x,shade,i,0,5,5)
  x.restore()
 }
 function bridge(x,p){
  const {w,h}=p
  x.save();x.translate(p.x,p.y)
  if(!p.active){
   x.setLineDash([8,7]);x.strokeStyle='#e2fff999';x.lineWidth=2
   x.strokeRect(1,1,w-2,h-2)
  }else{
   box(x,ink,0,0,w,h)
   const count=Math.ceil(w/24),size=w/count
   for(let i=0;i<count;i++){
    const col=i<count/2?mint:orange
    box(x,col,i*size+1,3,size-2,h-6)
    box(x,'#22294ea6',i*size+1,9,size-2,h-12)
    box(x,ivory,i*size+3,3,size-6,2)
   }
  }
  x.restore()
 }
 function pad(x,p,i,t){
  const color=suits[i].b
  x.save();x.translate(p.x,p.y)
  if(p.active)glow(x,0,-11,52,color)
  box(x,ink,-33,-6,66,8)
  box(x,ink,-28,-11,56,6)
  box(x,color,-26,p.active?-5:-9,52,p.active?4:8)
  box(x,ivory,-25,p.active?-5:-9,50,2)
  x.translate(0,(p.active?-65:-34)+Math.sin(t*4)*2)
  const diamond=(r,fill)=>poly(x,fill,[0,-r,r,0,0,r,-r,0])
  diamond(18,ink);diamond(15,color)
  if(!p.active)diamond(12,ink)
  x.scale(2,2);x.translate(-2.5,-2.5);x.fillStyle=p.active?ink:color
  x.fill(digits[p.active?2:i][0].shape)
  x.restore()
 }
 function door(x,p,t){
  const light=p.open?'#fffbb0':'#b2c5f4'
  x.save();x.translate(p.x,p.y)
  if(p.open)glow(x,0,-48,90,amber)
  function arch(r,color){
   const y=-84+38-r
   poly(x,color,[-r,0,-r,y+19,12-r,y+19,12-r,y+6,23-r,y+6,23-r,y,r-23,y,r-23,y+6,r-12,y+6,r-12,y+19,r,y+19,r,0])
  }
  arch(38,ink);arch(35,'#786288');arch(31,'#3c335f')
  arch(28,light);arch(25,p.open?'#ee9758':'#191c3d')
  for(const a of [-40,27]){
   box(x,ink,a,-14,13,14);box(x,light,a+2,-11,9,4)
   box(x,ink,a,-63,13,10);box(x,light,a+2,-61,9,4)
  }
  if(p.open){
   const g=x.createLinearGradient(0,-61,0,0)
   g.addColorStop(0,'#ff9e40');g.addColorStop(1,'#fffdd4')
   box(x,g,-24,-54,48,54)
   const rise=Math.round(3*Math.sin(t*4))
   for(const y of [-46,-33])poly(x,ink,[-12,y+rise+11,0,y+rise,12,y+rise+11,8,y+rise+15,0,y+rise+8,-8,y+rise+15])
   spark(x,0,-84,9+Math.sin(t*4)*3,light)
   for(let j=0;j<6;j++)box(x,light,((j*23)%49)-22,-((t*32+j*37)%50),3,4)
  }else{
   box(x,light,-8,-54,16,20);box(x,ink,-4,-50,8,15)
   box(x,amber,-13,-42,26,18);box(x,ivory,-13,-42,26,4)
   box(x,ink,-3,-36,6,5);box(x,ink,-1,-31,2,4)
  }
  x.restore()
 }

 const bladePath=Array.from({length:12},(_,i)=>{
  const point=(angle,r)=>{
   const a=(i+angle)*Math.PI/6
   return `${(r*Math.cos(a)).toFixed(2)} ${(r*Math.sin(a)).toFixed(2)}`
  }
  return (i?'L':'M')+point(0,22)+'L'+point(.15,15)+'L'+point(.62,15)
 }).join('')+'Z'
 const blade=new Path2D(bladePath)
 function hazard(x,h,t){
  const {w,h:height}=h
  x.save();x.translate(h.x,h.y)
  if(h.kind==='saw'){
   x.translate(w/2,height/2);x.scale(w/44,height/44)
   glow(x,0,0,35,'#ff245f')
   x.rotate(t*4);x.fillStyle='#fa2852';x.strokeStyle='#fff1d7';x.lineWidth=1.3;x.lineJoin='round'
   x.fill(blade);x.stroke(blade)
   for(const [r,c] of [[12,'#841444'],[9,ink],[6,orange],[3,ivory]]){
    x.fillStyle=c;x.beginPath();x.arc(0,0,r,0,Math.PI*2);x.fill()
   }
  }else{
   const n=Math.max(1,Math.round(w/20)),d=w/n
   for(let i=0;i<n;i++){
    poly(x,'#8c103e',[0,height,d/2,0,d,height])
    poly(x,'#ff3555',[2,height-2,d/2,0,d-3,height-2])
    poly(x,ivory,[1,height-3,d/2,0,d/2+4,12,d/2,9])
    x.translate(d,0)
   }
   box(x,'#fa3358',-w,height-4,w,4)
  }
  x.restore()
 }
 function draw(x,c,state,reduce,drawSprite){
  const {actors,platforms,hazards,tokens,pads,exit}=state.stage,t=reduce?0:state.time
  x.save()
  const fade=x.createLinearGradient(0,0,0,540)
  fade.addColorStop(0,'#09133020')
  fade.addColorStop(.6,'#0d113953')
  fade.addColorStop(1,'#0c0d2aad')
  box(x,fade,0,0,960,540)
  for(let i=0;i<30;i++){
   const a=(i*347+Math.sin(t+i)*7)%955,b=528-((t*10+i*i*51)%490)
   box(x,'#fff4bec2',a,b,i%3+1,i%3+1)
  }
  for(const p of platforms)p.bridge?bridge(x,p):ledge(x,p,c.theme)
  door(x,exit,t)
  pads.forEach((p,i)=>pad(x,p,i,t))
  for(const h of hazards)hazard(x,h,t)
  for(const p of tokens){
   if(p.taken)continue
   const wave=Math.sin(t*3+p.x)
   drawSprite(c.item,p.x,p.y+wave*3,3,.07*wave)
   spark(x,p.x+18,p.y-16,5+2*wave,ivory)
  }
  actors.forEach((p,i)=>figure(x,p,i,t))
  if(actors.length===2)showPair(x,...actors)
  x.restore()
 }

 // Draw larger action poses for the library. No IDs or external sprite references
 // so any number of independent copies can appear on one discovery page.
 function cover(c){
  const [dark,rock,facet,shade,grass,sun]=themes[c.theme]
  const path=(d,color)=>`<path d="${d}" fill="${color}"/>`
  const pose=(i,a,b,s,angle)=>{
   let parts=''
   courier((glyph,x,y)=>{
    parts+=`<g transform="translate(${x} ${y})">${glyph.map(p=>path(p.d,suits[i][p.color])).join('')}</g>`
   },true,true,0,0,i?-1:1)
   return `<g shape-rendering="crispEdges" transform="translate(${a} ${b}) rotate(${angle}) scale(${i?-s:s} ${s}) translate(-9 -11)">${parts}</g>`
  }
  const glint=(a,b,s)=>`<path fill="${ivory}" transform="translate(${a} ${b}) scale(${s})" d="M0 -9L2 -2 8 0 2 2 0 9 -2 2 -8 0 -2 -2Z"/>`
  const cliff=(x,y)=>`<g transform="translate(${x} ${y})">
    ${path('M0 0H112V30H104V40H88V52H70V82H0Z',dark)}
    ${path('M0 13H103V23H90V31H78V39H61V52H0Z',rock)}
    ${path('M50 24H73V29H65V35H50ZM75 17H90V23H75Z',facet)}
    ${path('M0 0H112V18H98V23H87V15H77V26H63V17H0Z',shade)}
    ${path('M0 0H112V9H88V14H79V9H67V14H59V8H0Z',grass)}
    ${path('M0 0H104V4H0Z',sun)}
   </g>`
  let scene
  if(c.mode==='duo'){
   scene=cliff(-22,138)+`<g transform="translate(320 0) scale(-1 1)">${cliff(-27,125)}</g>`
   for(let i=0;i<8;i++)scene+=`<rect x="${90+i*18}" y="146" width="16" height="9" fill="${i<4?mint:orange}"/>`
   scene+=pose(0,96,88,4.6,12)+pose(1,226,73,4.6,-9)
   scene+=path('M160 36L144 56 160 76Z',mint)+path('M160 36L176 56 160 76Z',orange)
   scene+=glint(160,56,1.4)+glint(133,35,.7)+glint(181,31,.5)
  }else if(c.mode==='traps'){
   scene=path('M0 119L129 66 0 129ZM0 143L110 89 0 148Z','#70feff')
   for(let i=-1;i<10;i++){
    scene+=`<g transform="translate(${i*36} 134)">${path('M0 50L18 0 36 50Z','#f7345b')}${path('M0 50L18 0 23 16 18 12Z',ivory)}</g>`
   }
   scene+=`<g transform="translate(240 110) scale(2.6)" stroke="#fff7dc" stroke-width="1" stroke-linejoin="round">
    ${path(bladePath,'#ef275d')}<circle r="11" fill="#8c1547"/><circle r="7" fill="${ink}"/><circle r="3" fill="${orange}"/>
   </g>`
   scene+=pose(0,123,71,4.9,12)+glint(173,103,1)+glint(184,84,.5)
  }else{
   const rows=pixels[c.item],w=Math.max(...rows.map(row=>row.length))
   const loot=cut(rows).map(p=>path(p.d,palettes[c.item][p.color-1])).join('')
   scene=cliff(-29,138)+cliff(230,107)
   scene+=path('M5 141Q68 66 170 49Q75 74 29 141Z','#fff7dc9e')
   scene+=pose(0,118,83,5.25,8)+`<g transform="translate(231 61) rotate(10) scale(${55/w}) translate(${-w/2} ${-rows.length/2})">${loot}</g>`
   scene+=glint(188,54,1.2)+glint(259,28,1)+glint(200,89,.6)+glint(279,68,.5)
  }
  return `<svg aria-hidden="true" viewBox="0 0 320 180" style="position:absolute;inset:0;width:100%;height:100%"><rect width="320" height="180" fill="#080c2c29"/>${scene}</svg>`
 }
 return {draw,cover}
})()
function drawPlatform(ctx,c,state,reduce,drawSprite){
 platformArt.draw(ctx,c,state,reduce,drawSprite)
}
function platformBadge(c){return platformArt.cover(c)}
