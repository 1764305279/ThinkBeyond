const stages=['早八菜市场','下班炸串港','深夜干饭街']
const treats=[
  ['双黄蛋','每两发蛋，第二发变三颗',0],
  ['手速超神','荷包蛋装填时间缩短 33%',0],
  ['蔬菜自由','葱和辣椒冷却缩短 44%',1],
  ['满血复活','回满爱心，掀桌能量充满',7],
  ['加点狠活','每次命中多打 1 点伤害',2],
  ['锅气十足','每次命中攒 15 点能量',5]
]
const themes=[
  ['#fff79a','#ffbb1e','#e3691f'],
  ['#fffef1','#ffe2a7','#ce7543'],
  ['#adff99','#4cdc94','#12977c'],
  ['#ff9573','#ff5347','#d82b49']
]
let zones=[],focusName='',hover=''
function zone(id,name,x,y,w,h,act,disabled=false) {
  if(!disabled)zones.push({id,name,x,y,w,h,act})
  if(focusName===id){
    c.save();c.setLineDash([6,5]);box(x-w/2-3,y-h/2-3,w+6,h+6,12,null,white,3);c.restore()
  }
}
function pill(x,y,w,h,tone=0,hot=false) {
  const [top,middle,bottom]=themes[tone], r=h*.46
  box(x-w/2,y-h/2+6,w,h,r,'#46253850',null)
  box(x-w/2,y-h/2+2,w,h,r,bottom,ink,3.6)
  box(x-w/2,y-h/2-3,w,h-3,r,color(top,middle,y-h/2,h*.76),ink,3)
  box(x-w/2+5,y-h/2+1,w-10,h-14,r-2,null,'#fffad272',2.7)
  line(x-w/2+h*.48,y-h/2+3,x-w/2+h*.78,y-h/2+3,white,3.5)
  dot(x-w/2+h*.92,y-h/2+3,1.9,white)
  if(hot)box(x-w/2-1,y-h/2-4,w+2,h+7,r,null,white,3)
}
function icon(kind,x,y,s=1) {
  at(x,y,s,0,()=>{
    if(kind==='go') path('M-9 -15 Q-9 -19 -4 -16 L15 -3 Q19 0 15 4 L-4 16 Q-9 18 -9 12Z',white,ink,3.4)
    if(kind==='book'){
      path('M0 11 Q-6 7 -14 10 V-11 Q-5 -14 0 -10 Q5 -14 14 -11 V10 Q6 7 0 11Z','#70e7ca',ink,2.6)
      line(0,-9,0,11);line(-9,-5,-5,-5,white,2);line(5,-5,9,-5,white,2)
    }
    if(kind==='flag'){
      line(-10,-13,-10,13,ink,3.4)
      path('M-9 -12 Q-2 -16 4 -11 Q9 -9 13 -12 V2 Q7 6 3 3 Q-2 -1 -9 3Z','#ff5d4e',ink,2.4)
    }
    if(kind==='sound'||kind==='mute'){
      path('M-13 -5 H-8 L0 -12 V12 L-8 5 H-13Z',ink,ink,2)
      path(kind==='sound'?'M5 -5 Q10 0 5 5 M9 -9 Q18 0 9 9':'M5 -5 L14 5 M14 -5 L5 5',null,ink,3)
    }
    if(kind==='pause'){box(-10,-11,7,22,3,ink,null);box(3,-11,7,22,3,ink,null)}
    if(kind==='close')path('M-8 -8 L8 8 M8 -8 L-8 8',null,ink,5)
    if(kind==='expand')path('M-12 -5 V-11 H-5 M5 -11 H12 V-5 M12 5 V11 H5 M-5 11 H-12 V5',null,ink,3)
  })
}
function button(id,title,x,y,w,h,act,tone=1,symbol) {
  pill(x,y,w,h,tone,hover===id)
  if(symbol)icon(symbol,x-w*.31,y-4,h/57)
  const font=h*.455
  label(title,x+(symbol?w*.071:0),y-4,font,ink,ink,font*.04,'center',w*(symbol?.63:.83))
  zone(id,title,x,y,w,h+6,act)
}
function roundBtn(id,name,x,y,kind,act,size=44,tone=1) {
  pill(x,y,size,size,tone,hover===id);icon(kind,x,y-3,size/47)
  zone(id,name,x,y,size+5,size+5,act)
}
function utility(pausing=false) {
  const s=tall?52:42, y=tall?41:34
  roundBtn('audio',muted?'打开音效':'关闭音效',W-s*1.95,y,muted?'mute':'sound',mute,s)
  if(pausing)roundBtn('pause','暂停',W-s*.68,y,'pause',pause,s)
  else if(document.fullscreenEnabled)roundBtn('expand','切换全屏',W-s*.68,y,'expand',fullscreen,s)
}
function logo(x,y,s) {
  at(x,y,s,-.079,()=>{
    // Draw each outline pass over the entire word so neighbouring contours merge.
    const glyphs=[['蛋',-171,-9,-.12,116],['定',-60,0,.08,109],['个',42,7,-.08,94],['葱',144,-5,.1,119],['!',225,0,.2,125]]
    const layer=(offset,w,f,edge)=>{
      glyphs.forEach(([g,gx,gy,a,size],i)=>at(gx,gy+offset,1,a,()=>{
        const fill=f||color(...(i===3?['#deff71','#39db7a']:['#fffabe','#ffc01c']),-43,81)
        label(g,0,-6,size,fill,edge,w)
      }))
    }
    layer(11,29,'#5d324566','#5d324566')
    layer(6,27,cream,white)
    layer(7,19,ink,ink)
    layer(1,17,ink,ink)
    layer(5,3,'#d6641e','#d6641e')
    layer(-2,2,white,white)
    layer(0,1,null,null)
    shine(-218,-65,13);shine(113,-64,10)
    star(-82,-76,14,gold,ink,3,5,.53,.22)
    at(5,83,.95,.045,()=>{
      path('M-114 -6 L-163 -12 L-151 6 L-162 23 L-109 19 M114 -6 L163 -12 L151 6 L162 23 L109 19','#db3041')
      path('M-124 -18 Q0 -10 124 -18 L116 16 Q0 24 -116 16Z','#fb4240')
      star(-94,0,9,gold,null);star(94,0,9,gold,null)
      label('夜 市 保 卫 战',0,1,21,cream,ink,2)
    })
  })
}
function splashArt(x,y,s) {
  at(x,y,s,0,()=>{
    star(0,18,228,white,white,12,19,.75,.035)
    star(0,18,228,'#ffc62d',ink,4,19,.75,.035)
    star(0,18,199,'#ffef81',null,0,19,.72,.035)
    for(let i=0;i<16;i++){
      at(0,15,1,turn*i/16,()=>{
        poly([-9,-127,12,-138,0,-188],'#fff8c5',null)
      })
    }
    for(const [a,b,r] of [[-185,-113,22],[115,-176,14],[-215,12,11],[204,65,19],[50,214,14]]){
      star(a,b,r,'#ffde2a',ink,3,5,.51,.28+.13*sin(clock*3))
    }
    at(-172,-39,1,-.25,()=>{
      path('M-18 -30 L-10 -12 M-34 -15 L-19 -6 M-33 5 L-20 4',null,ink,6)
    })
    actor(0,-16,-13+5*sin(clock*3),2.93,-.19+.026*sin(clock*3))
    actor(1,-109,155+6*sin(clock*3.3),1.84,-.22)
    actor(2,106,153+6*cos(clock*3.4),1.9,.2)
    shine(-183,92,13);shine(20,185,10);shine(184,-92,15)
  })
}
function title() {
  sceneryLayer('title',titleSky)
  const x=W/2-(tall?0:min(W*.209,245)), y=H/2
  if(tall){
    splashArt(W/2,y-54,.89)
    logo(x,y-302,.94)
  }else{
    splashArt(W/2+min(W*.237,286),y-45,1)
    logo(x,y-108,1)
  }
  actor(3,48,H-10,1.31,.17)
  actor(7,tall?W-55:x+147,H+4,1.46,-.1)
  const by=y+(tall?239:59)
  button('start','开始营业',x,by,293,73,start,0,'go')
  button('stages','选关',x-76,by+88,136,49,()=>open('stages'),1,'flag')
  button('help','图鉴',x+76,by+88,136,49,()=>open('help'),1,'book')
  if(tall)bold('思无界',67,39,20,white,4)
  else bold('思无界',72,31,19,white,4)
  utility()
}
function panel(title,w,h) {
  const x=W/2,y=H/2
  box(-5,-5,W+10,H+10,0,'#21173399',null)
  box(x-w/2,y-h/2+6,w,h,28,'#eca150',ink,5)
  box(x-w/2,y-h/2,w,h-3,28,'#fff5d5',ink,4)
  box(x-w/2+9,y-h/2+10,w-18,h-23,21,null,'#ffd88b',3)
  const top=y-h/2
  pill(x,top+2,268,59,0)
  label(title,x,top-2,29,ink,ink,1)
  if(['help','stages'].includes(mode))roundBtn('back','返回',x+w/2-22,top+14,'close',home)
  return top
}
function stars(x,y,num,r) {
  for(let i=-1;i<=1;i++)star(x+i*r*2.4,y+abs(i)*r*.28,r,i+1<num?gold:'#d7c3ac',ink,2.6,5,.57,i*.15)
}
function guide() {
  const x=W/2,top=panel('夜市图鉴',tall?498:750,tall?686:435)
  label('拦住吃货！漏一只掉一颗心，陛下进店直接关门。',x,top+59,tall?18:19,ink,null,0,'center',tall?451:676)
  const hint=['按住场地连射，拉满穿三只','一路穿透，减慢敌人脚步','命中爆炸，专治扎堆干饭']
  for(let i=0;i<3;i++){
    const a=tall?x-135:x-218+218*i,b=top+(tall?117+85*i:120)
    actor(i,tall?a-27:a,b,tall?.77:.82)
    label(names[i],tall?x+19:a,b+(tall?-12:58),21,ink,ink,.7)
    label(hint[i],tall?x+19:a,b+(tall?16:86),tall?19:16)
  }
  const lineY=top+(tall?341:235)
  for(let i=0;i<5;i++){
    const a=x+(i-2)*(tall?89:126)
    actor(i+3,a,lineY+(tall?42:38),tall?.76:.74)
    label(names[i+3],a,lineY+91,tall?16:17)
  }
  const lines=['下拉弹弓蓄力，松手发射。按住场地也能连射。','点头像换弹，能量满了点「掀桌」打全场。','键盘  1–3 换弹 · ← → 瞄准 · 空格连射 · F 掀桌 · P 暂停']
  lines.forEach((str,i)=>label(str,x,lineY+(tall?161+i*43:126+i*25),tall?18:16,i===2?'#854734':ink,null,0,'center',tall?441:678))
}
function stageList() {
  const top=panel('今晚摆哪摊',tall?472:650,tall?561:392)
  for(let i=0;i<3;i++){
    const x=W/2,y=top+(tall?124+151*i:91+i*103),w=tall?400:575,h=tall?119:80
    const id='stage'+i
    pill(x,y,w,h,i===2?2:i,hover===id)
    actor([3,6,7][i],x-w*.38,y-5,tall?.87:.7)
    label((i+1)+'  '+stages[i],x-(tall?6:36),y-18,23,ink,ink,.6)
    label('最高分  '+records[i].score,x-(tall?6:36),y+12,16)
    stars(x+w*.31,y-8,records[i].stars,tall?13:18)
    zone(id,stages[i],x,y,w,h,()=>start(i))
  }
}
function choices() {
  const top=panel('加个料再战！',tall?486:712,tall?532:322)
  label('第 '+(state.wave+1)+' 波守住了，挑一份带去下一波',W/2,top+60,18)
  state.choices.forEach((p,i)=>{
    const [name,info,who]=treats[p]
    const x=tall?W/2:W/2+(i-1)*218,y=top+(tall?151+i*138:194)
    const w=tall?414:201,h=tall?112:196,id='pick'+i
    box(x-w/2,y-h/2+5,w,h,18,'#cd834c')
    box(x-w/2,y-h/2,w,h,18,hover===id?'#ffda59':['#ffed91','#b4fbd2','#ffc9a4'][i])
    actor(who,tall?x-150:x,tall?y:y-41,.91)
    label(name,tall?x+35:x,y+(tall?-16:24),23,ink,ink,1)
    label(info,tall?x+35:x,y+(tall?17:59),tall?18:16,ink,null,0,'center',tall?278:179)
    zone(id,name,x,y,w,h,()=>pick(p))
  })
}
function rest() {
  const x=W/2,won=state.outcome==='won', paused=mode==='pause'
  const top=panel(paused?'摊主摸鱼中':won?'守摊成功！':'被炫光了！',462,385)
  if(!paused)stars(x,top+73,state.stars,25)
  else actor(0,x,top+84,.87)
  label(stages[state.stage]+'   ·   第 '+(state.wave+1)+' 波',x,top+133,22)
  label('得分 '+state.score+'    最高连击 '+state.best,x,top+168,19)
  const next=won&&state.stage<2
  button('continue',paused?'继续营业':next?'下一关':'再来一局',x,top+229,283,62,
    paused?resume:()=>start(state.stage+(next?1:0)),0,'go')
  button('again',won?'选关':'重开',x-89,top+319,163,50,won?()=>open('stages'):()=>start(state.stage))
  button('home','回首页',x+89,top+319,163,50,home)
}
