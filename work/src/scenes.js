// These are data presets. The runtime executes tap and count rules independently of artwork.
const sceneNames={key:'钥匙',starlight:'星芒钥匙',door:'大门',beacon:'灯塔',boat:'救援船',star:'星星',gem:'宝石'}
const sceneUnits={key:'把',door:'扇',beacon:'座',boat:'艘',star:'颗',gem:'颗'}
const sceneExamples=['集齐三把钥匙开门，限时 45 秒','点亮两座灯塔后出现救援船，限时 30 秒','做一个 3D 密室，30 秒内找齐三把钥匙，开门逃出去','3D 灯塔救援，限时 30 秒']
function sceneEdits(c){
 if(!isSpatial(c))return ['限时 60 秒','目标改为 1 个','换成霓虹城市']
 const hints=[60,45,30].filter(t=>t!==c.time).map(t=>'限时 '+t+' 秒')
 const tasks=sceneTask(c),goal=sceneGoal(c).value
 if(!c.behaviors&&!c.secondary&&tasks.length>1){
  const kind=tasks[0].kind
  const unit=['key','beacon'].includes(kind)&&tasks.every(e=>e.kind===kind)?sceneUnits[kind]+sceneNames[kind]:'个'
  hints.splice(1,0,`目标改为 ${goal>1?goal-1:2} ${unit}`)
 }
 return hints.slice(0,3)
}
const isSpatial=c=>c?.mode==='scene3d'
const isScene=c=>c?.mode==='scene'||isSpatial(c)
const sceneGoal=c=>c.behaviors?workshopGoal(c):c.rules.find(r=>r.event==='count')
const sceneExit=c=>c.entities.find(e=>e.id===sceneGoal(c).target)
const sceneTask=c=>c.entities.filter(e=>e.id!==sceneGoal(c).target)
// The port uses the existing v2 beacon and door artwork. IDs survive scene edits and export.
const isHarbor=c=>c.mode==='scene'&&sceneGoal(c).target==='harbor-exit'
const harborNames={...sceneNames,beacon:'信标',door:'出口'}
const sceneLabels=c=>isHarbor(c)?harborNames:sceneNames
const sceneTitle=c=>c.behaviors?'海岛逃生':isHarbor(c)?'雾港信号室':(isSpatial(c)?'3D ':'')+(sceneExit(c).kind==='boat'?'灯塔救援':'钥匙密室')
function sceneDescription(c){
 if(c.behaviors)return workshopInfo(c)
 if(c.secondary)return c.time+' 秒内完成第一组 '+sceneGoal(c).value+' 个目标和第二组 '+c.secondary.value+' 个目标，再靠近并使用'+sceneNames[sceneExit(c).kind]
 const group=sceneTask(c)
 const uniform=group.every(e=>e.kind===group[0].kind)
 const actions=c.rules.filter(r=>r.event==='tap'&&r.action!=='win')
 const how=actions.every(r=>r.action==='take')?'收集':actions.every(r=>r.action==='light')?'点亮':'点击'
 const kind=group[0].kind
 const labels=sceneLabels(c)
 const unit=isHarbor(c)&&kind==='beacon'?'枚':sceneUnits[kind]
 const target=uniform?unit+labels[kind]:'个目标'
 return c.time+' 秒内'+how+' '+sceneGoal(c).value+' '+target+(isSpatial(c)?'，再靠近并使用':'，再点击')+labels[sceneExit(c).kind]
}
function scenePreset(template,n,time,theme){
 const island=template==='island',harbor=template==='harbor'
 const kind=island||harbor?'beacon':'key',end=island?'boat':'door'
 const exitId=harbor?'harbor-exit':end
 const points=n===3?[[186,212],[398,370],[558,166]]:n===2?[[238,310],[568,166]]:n===1?[[300,250]]:null
 const columns=Math.min(4,Math.ceil(Math.sqrt(n*1.25))),rows=Math.ceil(n/columns)
 const entities=Array.from({length:n},(_,i)=>{
  const [x,y]=points?points[i]:[135+(i%columns)*Math.round(500/(columns-1)),154+Math.floor(i/columns)*Math.round(266/(rows-1))]
  return {id:(harbor?'signal':kind)+'-'+(i+1),kind,x,y,visible:true,enabled:true}
 })
 const rules=entities.map(e=>({event:'tap',source:e.id,action:island?'light':'take'}))
 entities.push({id:exitId,kind:end,x:803,y:282,visible:!island,enabled:false})
 rules.push({event:'count',value:n,target:exitId,action:'activate'},{event:'tap',source:exitId,action:'win'})
 return {version:2,mode:'scene',theme:theme||(island||harbor?'sea':'wood'),time,entities,rules}
}
const sceneNumber=s=>/^\d+$/.test(s)?Number(s):s==='两'?2:s==='十一'?11:'零一二三四五六七八九十'.indexOf(s)
function sceneIntent(text,base){
 return isScene(base)||/钥匙|灯塔|救援船|密室|海岛救援|海岛逃生|雾港信号室|信标/.test(text)
}
// Only consume fully understood instructions. No fallback to v1 for a scene revision.
function parseScene(text,base,forced){
 const failure=error=>({error})
 const help=isScene(base)?'有些修改无法识别，整条描述未应用。可调整限时、主题和目标，其他修改请用“编辑场景”。':'未应用这条描述。试试“集齐三把钥匙开门”或“点亮两座灯塔后出现救援船”。'
 if(forced)return failure('请先切换到“自动玩法”，再创建互动场景。')
 const normalized=text.normalize('NFKC')
 if(/\d[.,]\d/.test(normalized))return failure('请使用整数，未修改场景。')
 if(/怪物|敌人|联机|多人|双人|加时|扣时|扣命/.test(normalized))return failure('互动场景暂不支持敌人、联机或动态增减时间和生命，整条描述未应用。')
 let q=normalized.replace(/[\s，。,.！!、；;]/g,'')
 const placement=q.match(/(?:把|将)?第(\d+|十一|[一二两三四五六七八九十])(?:把钥匙|座灯塔|枚信标)(?:移到|藏到|放到|放在|移至)(左上|右上|左下|右下)角$/)
 if(placement)q=q.slice(0,placement.index)
 const times=[...q.matchAll(/(?:限时|时间|时长)?(?:调整为|设置为|改为|改成|为)?(\d+|[一二三四五六七八九]?十[一二三四五六七八九]?)秒(?:内)?/g)]
 if(times.length>1)return failure(help)
 let time=isScene(base)?base.time:45
 if(times.length){
  const raw=times[0][1]
  const [t,u]=raw.split('十')
  time=u===undefined?Number(raw):(t?sceneNumber(t):1)*10+(u?sceneNumber(u):0)
  q=q.replace(times[0][0],'')
 }
 const location=q.match(/(?:把场景|将场景|场景|主题|背景)?(?:换成|改成|改为|设为|在)?(森林|深海|云海|霓虹城市|霓虹|赛博朋克|古希腊|后现代|古代宫廷|水墨江湖|深空科幻|古埃及|极光雪境|哥特古堡)(?:风格)?(?:中|里)?/)
 const theme=location&&weft.decode(location[1],weft.defaults()).cfg?.theme
 if(location)q=q.replace(location[0],'')
 let cfg
 if(isScene(base)){
  cfg=copy(base)
  cfg.time=time
  if(theme)cfg.theme=theme
  const target=q.match(/^(?:把|将)?(?:目标|目标数量|达标数量)(?:改为|改成|设为|调整为|设置为)?(\d+|十一|[一二两三四五六七八九十])个?$/)
   ||(isHarbor(base)&&q.match(/^(?:目标)?(?:改为|改成|设为|调整为|设置为)(\d+|十一|[一二两三四五六七八九十])枚(?:信标)?$/))
  if(target)sceneGoal(cfg).value=sceneNumber(target[1])
  else if(q||(!times.length&&!theme&&!placement))return failure(help)
 }else{
  q=q.replace(/^(?:请)?(?:做|创建|生成|制作|设计)?(?:一个|一款)?/,'').replace(/(?:小游戏|游戏)$/,'')
  const room=/^(?:钥匙密室|密室逃脱|密室)$/.test(q)
  const rescue=/^(?:海岛救援|灯塔救援)$/.test(q)
  const keys=q.match(/^(?:钥匙密室|密室逃脱|密室)?(?:加一扇门)?(?:收集|集齐|拿到|找到|捡到|拾取|点击|点)?(\d+|十一|[一二两三四五六七八九十])?把?钥匙(?:之?后|才能|就能|然后)?(?:(?:打开|开启|开)(?:一扇)?大?门|大?门就?打开)(?:点(?:击)?门过关)?$/)
  const lights=q.match(/^(?:海岛救援|灯塔救援)?点亮(\d+|十一|[一二两三四五六七八九十])?座?灯塔(?:之?后|就会|然后)?(?:出现救援船|救援船出现|召唤救援船)(?:点(?:击)?船获救)?$/)
  const signals=q.match(/^(?:雾港信号室)?(?:收集|集齐|找到)(\d+|十一|[一二两三四五六七八九十])枚信标(?:后)?(?:再)?(?:点击|操作|打开)出口$/)
  const harbor=!!signals||q==='雾港信号室'
  if(!keys&&!lights&&!room&&!rescue&&!harbor)return failure(help)
  const island=!!lights||rescue
  const raw=(lights||keys||signals)?.[1]
  const count=raw?sceneNumber(raw):island?2:room||harbor?3:1
  if(count<1||count>11)return failure('每个场景可放置 1 至 11 个目标，另有 1 个终点。')
  cfg=scenePreset(harbor?'harbor':island?'island':'room',count,time,theme)
 }
 if(placement){
  const kind=placement[0].includes('钥匙')?'key':'beacon'
  if(!placement[0].includes(sceneLabels(cfg)[kind]))return failure(help)
  const entity=sceneTask(cfg).filter(e=>e.kind===kind)[sceneNumber(placement[1])-1]
  if(!entity)return failure('没有找到指定序号的目标，整条描述未应用。')
  entity.x=placement[2][0]==='左'?120:840
  entity.y=placement[2][1]==='上'?132:410
 }
 const error=weft.validate(cfg)
 return error?failure(error):{cfg,error:''}
}

// SVG previews and Canvas gameplay share the same paths, in a 64 × 64 view box.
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
