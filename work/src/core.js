const $=s=>document.querySelector(s)
const $$=s=>[...document.querySelectorAll(s)]
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const pathData={
  drop:'M12 2C10 6 5 10 5 15a7 7 0 0 0 14 0c0-5-5-9-7-13ZM9 15q0 3 3 3',
  pen:'M14 5l5 5M4 20l5-1L21 7a2 2 0 0 0 0-3l-1-1a2 2 0 0 0-3 0L5 15Z',
  star:'M11 3c1 6 2 8 8 9-6 1-7 3-8 9-1-6-2-8-8-9 6-1 7-3 8-9ZM19 2v5m-2.5-2.5h5',
  dice:'M8 3h8q5 0 5 5v8q0 5-5 5H8q-5 0-5-5V8q0-5 5-5Zm-.6 4.4h.2m4.3 4.6h.2m4.3 4.6h.2M7.4 16.6h.2m8.8-9.2h.2',
  down:'M6 9l6 6 6-6', back:'M20 12H4m7-7-7 7 7 7', arrow:'M4 12h16m-7-7 7 7-7 7',up:'M12 20V4m-7 7 7-7 7 7', right:'M9 5l7 7-7 7',close:'M5 5l14 14M5 19 19 5',plus:'M12 4v16M4 12h16',
  clock:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 7v5l3 2',
  history:'M3 10a9 9 0 1 1 1 7M3 4v6h6m3-3v5l3 2',
  undo:'M5 5v6h6M5 11Q13 3 19 10q5 9-9 9',
  play:'M7 4.4 20 12 7 19.6Z', pause:'M8 5v14M16 5v14',
  game:'M8 6h8c3 0 4 2 5 6l1 5c.5 4-3 4-5 1l-2-2H9l-2 2c-2 3-5.5 3-5-1l1-5c1-4 2-6 5-6ZM6 11h4M8 9v4m7-1h.1M18 10h.1',
  branch:'M7 7v10m0-3c0-5 10 0 10-7M9.5 4.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0ZM9.5 19.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0ZM19.5 4.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z',
  publish:'M12 15V3m-5 5 5-5 5 5M4 14v4q0 3 3 3h10q3 0 3-3v-4',
  download:'M12 3v12m-5-5 5 5 5-5M4 15v3q0 3 3 3h10q3 0 3-3v-3',
  settings:'M9 4l.6-2h4.8l.6 2 2 1.2 2-.4 2.4 4.1-1.4 1.6v3l1.4 1.6-2.4 4.1-2-.4-2 1.2-.6 2H9.6L9 20l-2-1.2-2 .4-2.4-4.1L4 13.5v-3L2.6 8.9 5 4.8l2 .4L9 4ZM15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0Z',
  sound:'M3 9h4l5-4v14l-5-4H3ZM16 8q4 4 0 8m3-11q6 7 0 14',
  palette:'M12 3a9 9 0 1 0 0 18c3 0 0-5 3-5h2a4 4 0 0 0 4-4 9 9 0 0 0-9-9ZM7 12v.2m2-4v.2m5-1v.2m3 3v.2',
  full:'M3 9V4h5M16 4h5v5M3 15v5h5M16 20h5v-5',
  check:'M4 13l5 5L20 6',
  help:'M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0ZM9 9c0-4 7-4 6 0-.2 2-3 2-3 4m0 4v.2',
  sliders:'M4 7h9m4 0h3M4 17h3m4 0h9M17 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM11 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
  folder:'M3 7q0-3 3-3h4l3 3h5q3 0 3 3v7q0 3-3 3H6q-3 0-3-3Z',
  search:'M18 10.5A7.5 7.5 0 1 1 3 10.5a7.5 7.5 0 1 1 15 0ZM16 16l5 5',
  lock:'M7 10V7a5 5 0 0 1 10 0v3M6 10h12q2 0 2 2v7q0 2-2 2H6q-2 0-2-2v-7q0-2 2-2ZM12 14v3',
  monitor:'M5 4h14q2 0 2 2v9q0 2-2 2H5q-2 0-2-2V6q0-2 2-2Zm7 13v3m-4 0h8',
  cloud:'M7 18a5 5 0 0 1-1-10 6 6 0 0 1 12 1 4.5 4.5 0 0 1 0 9ZM9 12l2 2 4-4',
  idea:'M9 17v-1C9 14 5 13 5 9a7 7 0 1 1 14 0c0 4-4 5-4 7v1Zm1 4h4',
  reset:'M3 10a9 9 0 1 1 1 7M3 4v6h6', heart:'M12 21 4 13C-2 6 6 0 12 6c6-6 14 0 8 7Z',
  tag:'M3 4v8l9 9 9-9-9-9H4ZM8 8h.01'
}
const icon=(key,size=18)=>`<svg aria-hidden="true" class="ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="${key==='play'?'currentColor':'none'}" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="${key==='dice'?2.5:1.8}"><path d="${pathData[key]}"/></svg>`
const mark=`<img alt="" class="mark" src="${$('#appIcon').href}">`
const avatar=(color=0)=>`<svg viewBox="0 0 16 16" aria-hidden="true" class="avatar" style="background:${['#939ef7','#f2b781','#cfa3dc','#69c4c1','#9cba79'][color]}"><path fill="#28233f" d="M3 8V4h2v1h2V4h3v1h2V4h2v8h-2v2H5v-2H3Z"/><path fill="#fff1db" d="M4 8h3V7h3v1h3v4h-2v1H6v-1H4z"/><path fill="#252540" d="M6 9h1v2H6zm4 0h1v2h-1z"/><path fill="#ee8868" d="M7 11h3v1H7z"/></svg>`
const opt=(value,label,current)=>`<option value="${value}" ${String(value)===String(current)?'selected':''}>${label}</option>`
const themes={
 sky:'云海',neon:'赛博朋克',wood:'森林',sea:'深海',hellas:'古希腊',modern:'后现代',palace:'古代宫廷',
 ink:'水墨江湖',orbit:'深空科幻',egypt:'古埃及',aurora:'极光雪境',gothic:'哥特古堡'
}
const isWater=c=>c?.mode==='water'
const waterTitle='小水獭泡温泉'
const waterIdea='挖土引水，帮小水獭泡温泉，每关 60 秒，接满 30 滴水。'
const waterEdits=['目标改为 20 滴','从第 2 关开始','每关 90 秒']
const isBadminton=c=>c?.mode==='badminton'
const badmintonPlayers={1:'单人对电脑',2:'双人同屏'}
const badmintonExample='打羽毛球，单人对电脑，先得 5 分获胜'
const badmintonEdits=c=>[c.players===1?'改为双人同屏':'改为单人对电脑',c.target===7?'目标改为 5 分':'目标改为 7 分']
const classicModes={collect:'飞行收集',avoid:'极限躲避',tap:'点选寻宝',jump:'横版跳跃',traps:'躲机关',duo:'双人闯关',chop:'剁鱼挑战',bubble:'泡泡对战',...arcadeModes}
const modes={...classicModes,water:'挖土引水',badminton:'羽毛球',duel:'双人对战'}
const isDuel=c=>c?.mode==='duel'
const themeName=c=>isBadminton(c)?'海滨':isDuel(c)?'霓虹擂台':themes[c.theme]
const adventures={
 jump:{title:'风铃云阶',prompt:'在云海做横版跳跃，收集星星，60 秒闯 3 关，5 条命。',intro:'沿浮岛一路向上，收齐三颗星星，穿过亮起的门。落空后可以再试，已经拾到的星星会保留。'},
 traps:{title:'霓虹险轨',prompt:'在霓虹城市躲机关，避开尖刺和锯轮，60 秒闯 3 关，5 条命。',intro:'尖刺挡住了去路，锯轮来回巡游。看准空当起跳，安全抵达每一关的出口。'},
 duo:{title:'双灯渡桥',prompt:'森林双人闯关，踩亮开关一起过桥，90 秒闯 3 关，6 条命。',intro:'和身边的朋友同屏合作。各自踩亮同色开关，等桥升起后一起在门口会合。两人共用生命。'}
}
const isPlatform=mode=>Object.hasOwn(adventures,mode)
const usesItem=mode=>['collect','tap','jump','snake'].includes(mode)
const stageGoal=c=>({
 jump:`每关集齐 3 ${c.item==='light'?'只':c.item==='mail'?'封':'颗'}${items[c.item]}再进门`,
 traps:'跳过尖刺和锯轮，到达出口',
 duo:'各踩同色开关搭桥，两人一起进门'
})[c.mode]
const isShooting=c=>c.mode==='tap'&&c.item==='bullseye'
const modeName=c=>isSpatial(c)?'3D 场景':isScene(c)?'互动场景':isShooting(c)?'限时打靶':modes[c.mode]
const items={star:'星星',gem:'宝石',light:'萤火虫',mail:'信封',bullseye:'标靶'}
const names={
 sky:'云端信使',neon:'霓虹疾驰',wood:'萤火小径',sea:'深蓝回声',hellas:'爱琴海神殿',modern:'几何幻境',
 palace:'朱阙灯影',ink:'烟雨行舟',orbit:'星环彼岸',egypt:'沙海遗迹',aurora:'极夜之光',gothic:'暮色城堡'
}
const speeds=['','舒缓','标准','快速']
const defaults=weft.defaults()
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8)
const copy=o=>JSON.parse(JSON.stringify(o))
const desc=c=>isWater(c)?`每关 ${c.time} 秒内，给温泉引入 ${c.target} 滴水`:isBadminton(c)?`${badmintonPlayers[c.players]}，先得 ${c.target} 分获胜`:isDuel(c)?`${c.time} 秒内击倒对手，超时血量高者胜`:c.mode==='bubble'?`${c.time} 秒对战，每人 ${c.lives} 条命，剩余生命多者胜`:c.mode==='garden'?c.lives+' 色花圃，'+c.time+' 秒内获得 '+c.target+' 分':c.mode==='chop'?`${c.time} 秒内命中 ${c.target} 刀`:isScene(c)?sceneDescription(c):isPlatform(c.mode)?`${c.time} 秒闯 ${c.target} 关，${stageGoal(c)}`:arcadeInfo[c.mode]?`${c.time} 秒内${actionVerb(c.mode)} ${c.target} ${targetUnit(c)}`:classicDescription(c)
function classicDescription(c){
 if(c.mode==='avoid')return `躲开红色尖刺，坚持 ${c.time} 秒`
 const unit={light:'只',mail:'封',bullseye:'个'}[c.item]||'颗'
 const noun=c.item==='mail'?'信':items[c.item]
 const action=isShooting(c)?'击中':c.mode==='tap'?'点亮':'收集'
 return `${c.time} 秒内${action} ${c.target} ${unit}${noun}`
}
function guide(c){
 if(isWater(c))return '拖动挖开泥土，绕过岩石，把水引到小水獭身边'
 if(isBadminton(c))return c.players===2?'左方 A/D 移动、F 击球、G 扣杀，右方 ←/→ 移动、K 击球、L 扣杀':'A/D 或 ←/→ 移动，F 或 K 发球和击球，G 或 L 扣杀'
 if(isDuel(c))return '1P  A/D 移动 W 跳 S 防 J 攻 K 技 · 2P  ←/→ 移动 ↑ 跳 ↓ 防 1 攻 2 技 · 触屏用双人按键'
 if(c.mode==='bubble')return '1P 用 WASD 和空格，2P 用方向键和回车，P 暂停'
 if(c.mode==='chop')return '瞄准后点击落刀，命中游动的鱼'
 if(isSpatial(c))return '方向键、WASD 或屏幕箭头移动，靠近后按 E 或点交互'
 if(arcadeInfo[c.mode])return arcadeInfo[c.mode].guide
 if(isScene(c))return '点击光圈中的目标，达标后点击终点'
 if(c.mode==='duo')return '1P 青色用 A D 移动、W 跳，2P 橙色用 ← → 移动、↑ 跳'
 if(isPlatform(c.mode))return '左右移动用 ← → 或 A D，跳跃用 ↑ 或 W'
 if(isShooting(c))return '瞄准圆靶点击射击，避开红色尖刺'
 return c.mode==='tap'?'点击发光的目标，避开红色尖刺':'拖动或按方向键移动，避开红色尖刺'
}
// Named examples also suggest a draft title. Rules always come from the editable prompt.
const inspirations=[
 {title:'星航采集',prompt:'在天空收集 10 颗星星，限时 45 秒'},
 {title:'深海穿流',prompt:'深海躲避挑战，30 秒，3 条命'},
 {title:'林间微光',prompt:'森林里点击 12 只萤火虫，限时 30 秒'},
 {title:arcadeInfo.fish.title,prompt:'珊瑚湾，目标吃掉 12 条鱼，限时 45 秒'},
 {title:'雾港信号室',prompt:'雾港信号室，集齐三枚信标后再点击出口，限时 45 秒'},
 adventures.jump,
 adventures.traps,
 adventures.duo,
 {label:'深海探险',prompt:'在深海中收集 8 颗宝石，速度慢一点，给我 5 条命。'},
 {title:arcadeInfo.mole.title,prompt:'云海打地鼠，25 秒内命中 16 只鼹鼠'},
 {title:arcadeInfo.memory.title,prompt:'深海翻牌配对，配成 6 对，6 条命，速度慢一点'},
 {title:arcadeInfo.snake.title,prompt:'森林贪吃蛇，吃 3 颗星星，限时 60 秒'},
 {title:arcadeInfo.bricks.title,prompt:'霓虹打砖块，击碎 12 块砖，限时 50 秒，4 条命'},
 {title:arcadeInfo.salvage.title,prompt:'做一局云港打捞，45 秒内收够 60 分'},
 {title:arcadeInfo.garden.title,prompt:'森林花圃连片，4 种颜色，45 秒内达到 120 分'},
 {title:arcadeInfo.link.title,prompt:'星图连线，45 秒内连成 12 对星标'}
]
const hints=inspirations.map(example=>example.prompt)
const examples=['改成夜晚的霓虹城市','速度慢一点，增加到 5 条命','改成 30 秒躲避挑战','换成森林，点击 12 只萤火虫','云海中收集 8 封信，限时 40 秒']
const pick=(c,t)=>({hp:c.hp+' 点',theme:themes[c.theme],mode:modes[c.mode],item:items[c.item],lives:c.lives+(c.mode==='garden'?' 种':' 条'),target:c.target+(isPlatform(c.mode)?' 关':c.mode==='chop'?' 刀':arcadeInfo[c.mode]?' '+targetUnit(c):' 个'),time:c.time+' 秒',speed:speeds[c.speed]})[t]
const labels={level:'起始关卡',players:'对战方式',theme:'场景',mode:'玩法',item:'目标物',time:'限时',target:'数量',lives:'生命',speed:'速度',hp:'每人生命值'}
function diff(a,b){
  if(isBadminton(a)||isBadminton(b))return ['mode','players','target'].filter(k=>a[k]!==b[k])
  if(isScene(a)||isScene(b))return JSON.stringify(a)===JSON.stringify(b)?[]:['mode']
  return Object.keys(labels).filter(k=>a[k]!==b[k]&&(k!=='item'||usesItem(b.mode))&&(k!=='target'||!['avoid','bubble'].includes(b.mode))&&(k!=='lives'||usesLives(b.mode)||b.mode==='garden'))
}
function explain(c,old){
 if(isWater(c))return `${themes[c.theme]} · 挖土引水，从第 ${c.level} 关开始。${desc(c)}。`
 if(isBadminton(c))return '海滨羽毛球 · '+desc(c)+'。'
 if(isDuel(c)&&!isDuel(old))return `本局由原创角色赤焰与霜影同屏对战，每人 ${c.hp} 点生命值。${desc(c)}，血量相同则平局。按住攻击可打出三连击，技能冷却 2 秒。`
 if(isScene(c))return themes[c.theme]+' · 互动场景，'+desc(c)+'。点击“编辑场景”移动对象或修改规则。'
 if(isScene(old)||isWater(old)||isBadminton(old)||isDuel(old)!==isDuel(c))old=null
 let d=old?diff(old,c):[]
 if(!old||d.length>3||d.includes('mode'))return `${themes[c.theme]} · ${modeName(c)}，${desc(c)}。`
 return d.map(k=>(k==='lives'?lifeLabel(c.mode):k==='target'&&boardPreview(c.mode)?targetLabel(c.mode):k==='target'&&isPlatform(c.mode)?'关数':labels[k])+' '+pick(old,k)+' → '+pick(c,k)).join('，')+'。'
}
function duelIntent(text,old,forced){
 if(isDuel(old)||forced==='duel')return true
 const q=text.normalize('NFKC').replace(/\s/g,'')
 if(/泡泡|水球|bubble|闯关|双人合作|跳跃|开关|机关|平台|横版|钥匙|灯塔|羽毛球|双打/i.test(q))return false
 return /1v1|格斗|对战|对打|对决|打斗|擂台/i.test(q)
}
function badmintonIntent(text,base,forced){
 return forced==='badminton'||isBadminton(base)||/羽毛?球|badminton/i.test(text.replace(/\s/g,''))
}
function decode(text,old=defaults,forced=''){
 if(!forced && old===defaults && /^(?:做一个)?(?:3D)?海岛逃生$/i.test(text.normalize('NFKC').replace(/\s/g,''))){
  const cfg=JSON.parse($('#kitData')?.textContent||'{}').example
  if(!cfg)return {error:'请在完整创作台中创建海岛逃生。'}
  return {cfg,error:weft.validate(cfg)}
 }
 if(old?.behaviors)return {error:'多步关卡请在编辑场景中调整物体、状态和事件，原稿未更改。'}
 if(isSpatial(old)||/3d|三维/i.test(text.normalize('NFKC'))){
  if(forced||(!isSpatial(old)&&old!==defaults))return {error:'请用自动玩法新建 3D 密室或 3D 灯塔救援，原稿未修改。'}
  return weft.decode3d(text.normalize('NFKC'),isSpatial(old)?old:null)
 }
 if(badmintonIntent(text,old,forced)){
  if(forced&&forced!=='badminton')return {error:'请选择“自动玩法”或“羽毛球”，再创建羽毛球游戏。'}
  if(sceneIntent(text,old))return {error:'羽毛球和互动场景请分别创建。'}
  return weft.decodeBadminton(text,isBadminton(old)?old:undefined)
 }
 if(duelIntent(text,old,forced)){
  if(forced&&forced!=='duel')return {error:'请切换到“双人对战”或“自动玩法”。'}
  if(sceneIntent(text,old))return {error:'双人对战和互动场景需分别创建。'}
  return weft.decodeDuel(text.normalize('NFKC'),isDuel(old)?old:duelSeed.cfg)
 }
 if(sceneIntent(text,old))return parseScene(text,old,forced)
 const water=weft.decodeWater(text,old,forced)
 if(water&&forced&&forced!=='water')return {error:'请切换到“自动玩法”或“挖土引水”再创建。'}
 return water||weft.decode(text,old,forced)
}
function validate(c){
 return weft.validate(c)
}
const featuredSeeds=seedData.map(([theme,mode,title,author,avatar,plays,forks,intro,time,target,item,speed,allow])=>({id:theme,pid:theme,title,author,avatar,plays,forks,intro,allow,cfg:{...defaults,theme,mode,time,target,item,speed},v:1,line:[]}))
const fishEdition={
 id:'chop',pid:'chop',title:fishTitle,author:'思无界',avatar:3,allow:true,v:1,line:[],
 intro:'一条不肯乖乖躺好的鱼！刀落下时才算命中。它翘头就瞄尾巴，蹦起来就等它落下。',
 cfg:decode('剁鱼').cfg
}
const fishEdits=['改成命中 8 刀','速度慢一点','限时 45 秒']

const bubbleEdition={
 id:'bubble',pid:'bubble',title:bubbleTitle,author:'思无界',avatar:1,allow:true,v:1,line:[],
 intro:'和青团、桃桃一起打水仗！用泡泡冲开木箱，捡道具，躲开连锁水花。可挑战电脑，也可在一台设备上和朋友对战。',
 cfg:decode('泡泡对战').cfg
}
const bubbleEdits=['换成森林，每人两条命','限时 60 秒','速度慢一点']

const duelExample='做一个双人对战游戏，限时 60 秒，每人 100 点生命值'
const duelEdits=['限时改为 30 秒','血量改为 150 点','限时 45 秒，血量 80 点']
const duelSeed={
 id:'duel',pid:'duel',title:'霓虹对决',author:'思无界',avatar:0,plays:0,forks:0,allow:true,
 intro:'赤焰与霜影同屏格斗。按住攻击打出三连击，也可以跳过对手，转身发射能量波。技能冷却 2 秒。',
 cfg:{mode:'duel',time:60,hp:100},v:1,line:[]
}
const badmintonSeed={
 id:'badminton',pid:'badminton',title:'海滨羽毛球',author:'思无界',avatar:3,
 intro:'在海边球场迎战电脑。向球网移动打向后场，后退击球吊到网前。',
 allow:true,cfg:{mode:'badminton',players:1,target:5},v:1,line:[]
}
