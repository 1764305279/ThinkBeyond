const $=s=>document.querySelector(s)
const $$=s=>[...document.querySelectorAll(s)]
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const pathData={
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
const themes={sky:'云海',neon:'霓虹',wood:'森林',sea:'深海'}
const classicModes={collect:'飞行收集',avoid:'极限躲避',tap:'点选寻宝'}
const modes={...classicModes,duel:'双人对战'}
const isDuel=c=>c?.mode==='duel'
const themeName=c=>isSpatial(c)?place(c).name:isDuel(c)?'霓虹擂台':themes[c.theme]
const modeName=c=>isSpatial(c)?'3D 冒险':isScene(c)?'互动场景':modes[c.mode]
const items={star:'星星',gem:'宝石',light:'萤火虫',mail:'信封'}
const names={sky:'云端信使',neon:'霓虹疾驰',wood:'萤火小径',sea:'深蓝回声'}
const speeds=['','舒缓','标准','快速']
const defaults=weft.defaults()
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8)
const copy=o=>JSON.parse(JSON.stringify(o))
function desc(c){
 if(isSpatial(c))return spatialGoal(c)
 if(isDuel(c))return `${c.time} 秒内击倒对手，超时血量高者胜`
 if(isScene(c))return sceneDescription(c)
 if(c.mode==='avoid')return `躲开红色尖刺，坚持 ${c.time} 秒`
 return `${c.time} 秒内${c.mode==='tap'?'点亮':'收集'} ${c.target} ${c.item==='light'?'只':c.item==='mail'?'封':'颗'}${items[c.item]}`
}
function guide(c){
 if(isSpatial(c))return 'WASD 移动 · 拖动或 ← → 转向 · E 交互 · 空格跳跃 · Shift 冲刺 · P 暂停 · 触屏用摇杆和按键'
 if(isDuel(c))return '1P  A/D 移动 W 跳 S 防 J 攻 K 技 · 2P  ←/→ 移动 ↑ 跳 ↓ 防 1 攻 2 技 · 触屏用双人按键'
 if(isScene(c))return '点击光圈中的目标，达标后点击终点'
 return c.mode==='tap'?'点击发光的目标，避开红色尖刺':'拖动或按方向键移动，避开红色尖刺'
}
const duelExample='做一个双人对战游戏，限时 60 秒，每人 100 点生命值'
const duelEdits=['限时改为 30 秒','血量改为 150 点','限时 45 秒，血量 80 点']
const hints=['在云海中驾驶纸飞机，45 秒内收集 10 颗星星，有 3 条命。','把场景换成霓虹城市，做一个躲避游戏，坚持 30 秒。','做一个森林寻宝游戏，30 秒内点击 12 只萤火虫。','在深海中收集 8 颗宝石，速度慢一点，给我 5 条命。']
const examples=['改成夜晚的霓虹城市','速度慢一点，增加到 5 条命','改成 30 秒躲避挑战','换成森林，点击 12 只萤火虫','云海中收集 8 封信，限时 40 秒']
const pick=(c,t)=>({theme:themes[c.theme],mode:modes[c.mode],item:items[c.item],lives:c.lives+' 条',target:c.target+' 个',time:c.time+' 秒',speed:speeds[c.speed],hp:c.hp+' 点'})[t]
const labels={theme:'场景',mode:'玩法',item:'目标物',time:'限时',target:'数量',lives:'生命',speed:'速度',hp:'每人生命值'}
function diff(a,b){
  if(isSpatial(a)||isSpatial(b)||isScene(a)||isScene(b))return JSON.stringify(a)===JSON.stringify(b)?[]:['mode']
  return Object.keys(labels).filter(k=>a[k]!==b[k]&&(b.mode!=='avoid'||!['item','target'].includes(k)))
}
function explain(c,old){
 if(isSpatial(c))return place(c).name+' · '+desc(c)+'。点“编辑关卡”移动物件、围墙和出生点。绕开围墙，踩亮圆盘可保存复位点。'
 if(isSpatial(old))old=null
 if(isScene(c))return themes[c.theme]+' · 互动场景，'+desc(c)+'。点击“编辑场景”移动对象或修改规则。'
 if(isDuel(c)&&!isDuel(old))return `本局由原创角色赤焰与霜影同屏对战，每人 ${c.hp} 点生命值。${desc(c)}，血量相同则平局。按住攻击可打出三连击，技能冷却 2 秒。`
 if(isScene(old)||isDuel(old)!==isDuel(c))old=null
 let d=old?diff(old,c):[]
 if(!old||d.length>3)return `${themes[c.theme]} · ${modes[c.mode]}，${desc(c)}。`
 return d.map(k=>labels[k]+' '+pick(old,k)+' → '+pick(c,k)).join('，')+'。'
}
function duelIntent(text,old,forced){
 return isDuel(old)||forced==='duel'||/双人|两人|二人|2人|1v1|格斗|对战|对打|对决|打斗|死神vs火影/i.test(text.normalize('NFKC').replace(/\s/g,''))
}
function decode(text,old=defaults,forced=''){
 if(spatialIntent(text,old,forced)){
  if(forced&&forced!=='scene3d')return {error:'请先选择 3D 游戏开发。'}
  if(old!==defaults&&!isSpatial(old))return {error:'请从首页新建 3D 游戏，当前作品保持不变。'}
  const result=weft.decodeSpatial(text.normalize('NFKC'),isSpatial(old)?old:null)
  return result
 }
 if(duelIntent(text,old,forced)){
  if(forced&&forced!=='duel')return {error:'请切换到“双人对战”或“自动玩法”。'}
  if(sceneIntent(text,old))return {error:'双人对战和互动场景需分别创建。'}
  return weft.decodeDuel(text.normalize('NFKC'),isDuel(old)?old:duelSeed.cfg)
 }
 if(sceneIntent(text,old))return parseScene(text,old,forced)
 return weft.decode(text,old,forced)
}
function validate(c){
 return weft.validate(c)
}
const duelSeed={
 id:'duel',pid:'duel',title:'霓虹对决',author:'思无界',avatar:0,plays:0,forks:0,allow:true,
 intro:'赤焰与霜影同屏格斗。按住攻击打出三连击，也可以跳过对手，转身发射能量波。技能冷却 2 秒。',
 cfg:{mode:'duel',time:60,hp:100},v:1,line:[]
}
const seeds=[
 ['sky','collect','星屿邮差','阿洛',1,12840,86,'驾驶纸飞机，穿过落日的云海。把散落的星光送回远处的灯塔。',45,10,'star',2,true],
 ['neon','avoid','霓虹夜航','Kiro',2,9502,52,'霓虹熄灭前，躲过迎面而来的尖刺，在城市上空坚持到最后。',30,8,'gem',3,true],
 ['wood','tap','萤火森语','青栗',4,8149,36,'用指尖点亮林间的萤火虫，留心藏在暗处的红色尖刺。',30,12,'light',1,true],
 ['sea','collect','深蓝回声','澄空',3,6900,0,'跟随鲸群潜入古老遗迹，找回八颗失落的水晶。',40,8,'gem',1,false]
].map(([theme,mode,title,author,avatar,plays,forks,intro,time,target,item,speed,allow])=>({id:theme,pid:theme,title,author,avatar,plays,forks,intro,allow,cfg:{...defaults,theme,mode,time,target,item,speed},v:1,line:[]}))
const featured=[duelSeed,...seeds]
