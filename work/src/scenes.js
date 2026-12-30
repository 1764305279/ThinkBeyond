// These are data presets. The runtime executes tap and count rules independently of artwork.
const sceneNames={key:'钥匙',door:'大门',beacon:'灯塔',boat:'救援船',star:'星星',gem:'宝石'}
const sceneUnits={key:'把',door:'扇',beacon:'座',boat:'艘',star:'颗',gem:'颗'}
const sceneExamples=['集齐三把钥匙开门，限时 45 秒','点亮两座灯塔后出现救援船，限时 30 秒']
const sceneEdits=['限时 60 秒','目标改为 1 个','换成霓虹城市']
const isScene=c=>c?.mode==='scene'
const sceneGoal=c=>c.rules.find(r=>r.event==='count')
const sceneExit=c=>c.entities.find(e=>e.id===sceneGoal(c).target)
const sceneTask=c=>c.entities.filter(e=>e.id!==sceneGoal(c).target)
function sceneDescription(c){
 const group=sceneTask(c)
 const uniform=group.every(e=>e.kind===group[0].kind)
 const actions=c.rules.filter(r=>r.event==='tap'&&r.action!=='win')
 const how=actions.every(r=>r.action==='take')?'收集':actions.every(r=>r.action==='light')?'点亮':'点击'
 const kind=group[0].kind
 const target=uniform?sceneUnits[kind]+sceneNames[kind]:'个目标'
 return c.time+' 秒内'+how+' '+sceneGoal(c).value+' '+target+'，再点击'+sceneNames[sceneExit(c).kind]
}
function scenePaths(kind,active){
 const gold='#ffcc55',ivory='#fff3cf',coral='#fc8069',ocean='#368ac1',mint='#71f5cb',dark='#253150'
 const light=active?mint:gold
 switch(kind){
 case 'key':return [
  [gold,'M40 9a15 15 0 1 1-5 29L18 55H6V43l6-6h6v-6l8-7A15 15 0 0 1 40 9Z'],
  [ivory,'M46 17a5 5 0 1 1-.01 0Z'],[ivory,'M12 46 27 31 30 34 15 49Z',0]]
 case 'door':return [
  [active?mint:gold,'M10 56V26a22 22 0 0 1 44 0v30Z'],
  [active?dark:'#a35c46','M17 55V27a15 15 0 0 1 30 0v28Z'],
  [active?mint:ivory,active?'M22 35H34V28L43 38 34 48V41H22Z':'M32 23a6 6 0 0 1 3 11l2 9H27l2-9A6 6 0 0 1 32 23Z'],
  [ivory,'M6 54H58V60H6Z']]
 case 'beacon':return [
  [ivory,'M16 56 24 23H40L48 56Z'],[coral,'M19 44 21 36 42 29 44 37Z'],
  [active?gold:ocean,'M22 14H42V25H22Z'],[coral,'M16 15 32 4 48 15Z'],
  [active?mint:ivory,'M11 53H53V59H11Z'],[light,'M7 19H15M49 19H57',3,light]]
 case 'boat':return [
  [ivory,'M18 40V25H30V15H41V25H48L53 40Z'],[ocean,'M24 30H32V36H24ZM38 30H45V36H38Z'],
  [coral,'M5 38H59L48 53H17Z'],[mint,'M5 54Q13 61 22 54Q32 61 41 54Q50 61 59 54',4,mint]]
 case 'gem':return [[mint,'M5 25 18 10H46L59 25 32 56Z'],[ivory,'M5 25H59M19 25 32 10 45 25 32 56Z',2]]
 default:return [[light,'M32 4 40 22 60 24 45 38 49 58 32 48 15 58 19 38 4 24 24 22Z'],[ivory,'M23 28 32 13 31 29Z',0]]
 }
}
function sceneIcon(kind,active=false){
 const paths=scenePaths(kind,active).map(([fill,d,w=3,stroke='#253150'])=>
  '<path fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+w+'" d="'+d+'"/>').join('')
 return '<svg viewBox="0 0 64 64" aria-hidden="true" stroke-linejoin="round" stroke-linecap="round">'+paths+'</svg>'
}
const sceneShapes=new Map()
function paintScene(ctx,c,snapshot,reduce){
 for(const entity of c.entities){
  const current=snapshot.entities?.find(o=>o.id===entity.id)||entity
  if(!current.visible)continue
  const {kind,x,y}=entity,{active,enabled}=current
  const pulse=reduce?0:Math.sin(snapshot.time*4)
  ctx.save()
  ctx.translate(x,y)
  ctx.strokeStyle=active?'#86ffe0':enabled?'#ffe8a0':'#c1cce3'
  ctx.lineWidth=active?4:2
  ctx.fillStyle=active?'#064941d9':'#122142c9'
  ctx.shadowColor=ctx.strokeStyle
  ctx.shadowBlur=enabled?14+pulse*5:0
  ctx.beginPath();ctx.arc(0,0,39+(enabled?pulse:0),0,2*Math.PI);ctx.fill();ctx.stroke()
  ctx.shadowBlur=0
  ctx.translate(-32,-32)
  ctx.lineJoin=ctx.lineCap='round'
  const key=kind+!!active
  if(!sceneShapes.has(key))sceneShapes.set(key,scenePaths(kind,active).map(([color,d,w=3,edge='#253150'])=>[color,new Path2D(d),w,edge]))
  for(const [fill,path,width,line] of sceneShapes.get(key)){
   ctx.fillStyle=fill;ctx.fill(path)
   if(width){ctx.lineWidth=width;ctx.strokeStyle=line;ctx.stroke(path)}
  }
  if(active&&!enabled){
   ctx.fillStyle='#74ffd8';ctx.beginPath();ctx.arc(56,10,12,0,2*Math.PI);ctx.fill()
   ctx.strokeStyle='#16463e';ctx.lineWidth=4
   ctx.beginPath();ctx.moveTo(50,10);ctx.lineTo(55,15);ctx.lineTo(62,6);ctx.stroke()
  }
  ctx.restore()
 }
}
