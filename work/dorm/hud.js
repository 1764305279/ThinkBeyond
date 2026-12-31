// Controls use native buttons above the painted labels, including on touchscreens.
const buttons=new Map(), seen=new Set()
let hover='', pressed=''
function target(id,name,x,y,w,h,fn){
  if(locked)return
  seen.add(id)
  let b=buttons.get(id)
  if(!b){
    b=document.createElement('button')
    b.dataset.id=id
    b.onpointerenter=e=>{if(e.pointerType==='mouse')hover=id}
    b.onpointerleave=()=>{hover='';pressed=''}
    b.onpointerdown=()=>{pressed=id}
    b.onpointercancel=b.onpointerup=()=>{pressed=''}
    b.onclick=()=>{unlockAudio();sound('click');b.run();render()}
    stage.appendChild(b);buttons.set(id,b)
  }
  b.run=fn
  if(b.getAttribute('aria-label')!==name)b.setAttribute('aria-label',name)
  const style='left:'+x/W*100+'%;top:'+y/H*100+'%;width:'+w/W*100+'%;height:'+h/H*100+'%'
  if(b.rect!==style){b.style.cssText=style;b.rect=style}
}
function finishButtons(){
  for(const [id,b] of buttons)if(!seen.has(id)){
    b.remove();buttons.delete(id)
    if(hover===id)hover=''
    if(pressed===id)pressed=''
  }
}
const styles={
  gold:['#ff9924','#fff78b','#ffcc2b'],
  mint:['#1f9e93','#bdffcf','#51e8ba'],
  purple:['#493584','#9875eb','#7652ce'],
  pink:['#b23b5c','#ffad97','#ff627e'],
  slate:['#38295d','#73689b','#534573']
}
function plate(id,x,y,w,h,style,r=20){
  const [base,top,bot]=styles[style]
  const d=pressed===id?5:0
  box(x-w/2,y-h/2+7,w,h,r,base,ink,6)
  box(x-w/2,y-h/2+d,w,h,r,grad(y-h/2,h,top,bot),hover===id?'white':ink,5)
  line(x-w/2+r,y-h/2+6+d,x+w/2-r,y-h/2+6+d,'#ffffff73',4)
}
function cta(id,str,x,y,w,h,style,fn,main=false){
  const col=style==='gold'||style==='mint'?ink:cream
  plate(id,x,y,w,h,style,Math.min(h*.43,36))
  label(str,x-(main?17:0),y+1,main?46:30,col,col,main?2:1)
  if(main){
    pathAt(x+w*.32,y,'M-12 -20 L18 0 L-12 20Z',cream,ink,6)
    star(x-w/2+22,y-h/2+15,18,'white')
  }
  target(id,str,x-w/2,y-h/2,w,h+7,fn)
}
function circleButton(id,name,x,y,draw,fn){
  oval(x,y+4,31,31,ink,ink,4)
  oval(x,y,30,30,hover===id?'#7169c1':'#393063','#a29ce8',3)
  if(typeof draw==='string')label(draw,x,y+1,32,cream,cream,1)
  else layer(x,y,1,0,draw)
  target(id,name,x-33,y-33,66,66,fn)
}
function soundButton(x,y) {
  circleButton('sound',audioOn?'关闭音效':'开启音效',x,y,()=>{
    path('M-17 -6 H-11 L-1 -14 V14 L-11 6 H-17Z',cream,cream,2)
    path(audioOn?'M6 -6 Q12 0 6 6 M12 -12 Q23 0 12 12':'M6 -6 L17 6 M6 6 L17 -6',null,audioOn?cream:pink,3)
  },toggleSound)
}
function meter(x,y,w,h,pct,c,str){
  box(x-w/2,y-h/2,w,h,h/2,'#231938',ink,4)
  const filled=(w-6)*clamp(pct,0,1)
  if(filled>0)box(x-w/2+3,y-h/2+3,filled,h-6,h/2,c,null)
  if(str)label(str,x,y+1,18,cream,ink,4)
}
function afford(cost){return cost&&s.gold>=cost.gold&&s.power>=cost.power}
function price(cost,x,y,size=21,refund=false){
  if(!cost){label('已满级',x,y,size,cream);return}
  const enough=(ok)=>ok||refund?cream:'#ff93a6'
  const off=cost.power?size*1.85:0
  coin(x-off-size*1.24,y,size*.57)
  label(cost.gold,x-off+size*.45,y+1,size,enough(s.gold>=cost.gold),ink,4)
  if(off){
    bolt(x+off-size,y,size*.57)
    label(cost.power,x+off+size*.42,y+1,size,enough(s.power>=cost.power),ink,4)
  }
}
function upgradeButton(id,name,x,y,lv,cost){
  const w=tall?190:200
  plate(id,x,y,w,74,afford(cost)?'gold':'slate',19)
  label((cost?'↑ 升':'')+name+'  Lv.'+lv,x,y-15,23,afford(cost)?ink:cream)
  box(x-w/2+8,y+1,w-16,32,13,ink,null)
  price(cost,x,y+17)
  target(id,'升级'+name,x-w/2,y-38,w,82,()=>action(id))
}
function resource(x,y,power){
  const color=power?'#82f6ff':yellow
  box(x-91,y-24,182,48,19,'#1f173f','#63598b',3)
  if(power)bolt(x-71,y,21)
  else coin(x-69,y,19)
  label(power?s.power:s.gold,x-23,y+1,26,cream)
  label('+'+(power?s.charge:s.income)+'/s',x+48,y+1,18,color)
}
function statusBar(){
  const h=tall?113:75
  fill(0,0,W,h,'#302651');line(0,h,W,h,ink,6)
  const tx=tall?470:671,ty=tall?34:36
  resource(tall?102:277,ty,false);resource(tall?297:486,ty,true)
  const min=Math.floor(s.tick*.15)
  const clock=String(Math.floor(min/60)).padStart(2,'0')+':'+String(min%60).padStart(2,'0')
  crescent(tx-52,ty,17)
  label(clock,tx+10,ty,28,cream)
  if(!tall)label('天亮 06:00',810,ty,19,'#d6cdee')
  const fy=tall?86:ty
  label(nights[s.stage].room+' 寝室',tall?79:88,fy,24,cream)
  const wx=tall?365:961
  label('查寝 '+Math.max(1,s.wave)+'/5',wx,fy,22,yellow)
  if(tall)label('守到 06:00',570,fy,20,'#d6cdee')
  circleButton('speed','切换速度',W-120,ty,()=>label(speed+'×',0,0,24,yellow),()=>{speed=3-speed})
  circleButton('pause','暂停',W-41,ty,()=>{for(const x of [-11,4])box(x,-12,7,24,2,cream,null)},pause)
  meter(W/2,h,W+6,11,s.tick/2400,'#ffb958')
}
function card(i,x,y,w,h){
  const id='item'+i, ok=afford(s.shop[i])
  const focus=!started && i===0
  box(x-w/2,y-h/2+4,w,h,17,ink,null)
  box(x-w/2,y-h/2,w,h,17,grad(y-h/2,h,ok?'#594c84':'#494060','#342950'),
    hover===id?'white':focus?yellow:ok?colors[i]:'#665980',focus?5:3)
  layer(x-46,y-16,.53,i===0?.35:-.1,icons[i])
  label(items[i],x+29,y-33,23,ok?cream:'#c6bddb')
  label(usage[i],x+29,y-5,18,colors[i])
  box(x-w/2+8,y+18,w-16,34,12,ink,null)
  price(s.shop[i],x,y+35)
  if(focus)star(x-w/2+8,y-h/2+8,15,cream)
  target(id,'建造'+items[i],x-w/2,y-h/2,w,h,()=>buildItem(i))
}
function details(t,mid,y,width){
  const x=mid-width/2
  const i=t.item
  layer(x+55,y-6,.66,.12,icons[i])
  label(items[i]+' Lv.'+t.level,x+167,y-22,22,cream)
  label(usage[i],x+167,y+16,20,colors[i])
  const ux=mid+5,sx=mid+width*(tall?.269:.292)
  for(const [id,px,text,cost] of [['upgrade',ux,'升级',t.next],['sell',sx,'拆除返还',t.refund]]){
    const sell=id==='sell'
    plate(id,px,y-1,176,90,sell?'pink':afford(cost)?'mint':'slate',17)
    label(text,px,y-20,23,ink)
    box(px-80,y+3,160,32,10,ink,null)
    price(cost,px,y+19,20,sell)
    target(id,text,px-88,y-46,176,99,()=>action(id,{slot:selected}))
  }
  circleButton('close','返回建造栏',x+width-41,y,'×',()=>selected=-1)
}
function skill(i,x,y,w,h){
  const fix=i===4, id=fix?'repair':'block'
  const cd=fix?s.repair_cd:s.block_cd
  const ready=!cd&&(fix?s.hp<s.max_hp:s.boss>0)
  const lit=ready&&(fix?s.hp<s.max_hp*.45:s.heavy)
  if(lit)glow(x,y,139,fix?'#62efc49a':'#ff758878')
  plate(id,x,y,w,h,ready?fix?'mint':'gold':'slate',22)
  const c=ready?ink:cream
  layer(x-w*.29,y,.5,0,icons[i])
  label(fix?'补门':'装死',x+w*.15,y-17,26,c,c,1)
  label(cd?Math.ceil(cd/20)+' 秒':fix?'修复 40%':'反弹 2 秒',x+w*.15,y+19,19,c)
  if(lit)star(x-w/2+11,y-h/2+6,16,'white')
  target(id,fix?'补门':'装死',x-w/2,y-h/2,w,h+5,()=>action(id))
}
function hud(L){
  statusBar()
  const y=L.bottom
  fill(0,y,W,H-y,'#282042')
  line(0,y,W,y,'#19102f',7);line(0,y+5,W,y+5,'#756294',3)
  const top=y+81
  const t=s.slots[selected]
  const width=tall?720:836
  if(t)details(t,width/2,top,width)
  else for(let i=0;i<4;i++)card(i,width*(i+.5)/4,top,width/4-14,122)
  for(let i=0;i<2;i++)skill(4+i,tall?180+360*i:949+i*214,tall?y+219:top,tall?323:192,tall?104:118)
  if(notice && performance.now()<notice.until){
    const x=W/2
    box(x-192,y-84,384,57,21,'#201638f5','#ffbf56',4)
    label(notice.text,x,y-54,24,cream,null,0,'center',354)
  }
}
