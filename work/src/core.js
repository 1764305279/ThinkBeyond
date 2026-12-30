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
const mark=`<svg aria-hidden="true" viewBox="0 0 42 36" class="mark"><path fill="#e3e9ff" d="M1 8h8l7 17-4 9z"/><path fill="#8396ff" d="M12 34 24 3h-8l-8 20z"/><path fill="#cbd6ff" d="M16 3h8l7 19-4 11z"/><path fill="#8c9fff" d="M23 23 31 4h9L27 33Z"/><path fill="#fff" d="M35 19q0 5-5 6 5 0 5 6 1-6 6-6-5-1-6-6"/></svg>`
const avatar=(color=0)=>`<svg viewBox="0 0 16 16" aria-hidden="true" class="avatar" style="background:${['#939ef7','#f2b781','#cfa3dc','#69c4c1','#9cba79'][color]}"><path fill="#28233f" d="M3 8V4h2v1h2V4h3v1h2V4h2v8h-2v2H5v-2H3Z"/><path fill="#fff1db" d="M4 8h3V7h3v1h3v4h-2v1H6v-1H4z"/><path fill="#252540" d="M6 9h1v2H6zm4 0h1v2h-1z"/><path fill="#ee8868" d="M7 11h3v1H7z"/></svg>`
const opt=(value,label,current)=>`<option value="${value}" ${String(value)===String(current)?'selected':''}>${label}</option>`
const themes={sky:'云海',neon:'霓虹',wood:'森林',sea:'深海'}
const modes={collect:'飞行收集',avoid:'极限躲避',tap:'点选寻宝'}
const items={star:'星星',gem:'宝石',light:'萤火虫',mail:'信封'}
const names={sky:'云端信使',neon:'霓虹疾驰',wood:'萤火小径',sea:'深蓝回声'}
const speeds=['','舒缓','标准','快速']
const defaults={theme:'sky',mode:'collect',time:45,target:10,lives:3,speed:2,item:'star'}
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8)
const copy=o=>JSON.parse(JSON.stringify(o))
const desc=c=> c.mode==='avoid'?`躲开红色尖刺，坚持 ${c.time} 秒`:`${c.time} 秒内${c.mode==='tap'?'点亮':'收集'} ${c.target} ${c.item==='light'?'只':c.item==='mail'?'封':'颗'}${items[c.item]}`
const guide=c=>c.mode==='tap'?'点击发光的目标，避开红色尖刺':'拖动或按方向键移动，避开红色尖刺'
const hints=['在云海中驾驶纸飞机，45 秒内收集 10 颗星星，有 3 条命。','把场景换成霓虹城市，做一个躲避游戏，坚持 30 秒。','做一个森林寻宝游戏，30 秒内点击 12 只萤火虫。','在深海中收集 8 颗宝石，速度慢一点，给我 5 条命。']
const examples=['改成夜晚的霓虹城市','速度慢一点，增加到 5 条命','改成 30 秒躲避挑战','换成森林，点击 12 只萤火虫','云海中收集 8 封信，限时 40 秒']
const pick=(c,t)=>({theme:themes[c.theme],mode:modes[c.mode],item:items[c.item],lives:c.lives+' 条',target:c.target+' 个',time:c.time+' 秒',speed:speeds[c.speed]})[t]
const labels={theme:'场景',mode:'玩法',item:'目标物',time:'限时',target:'数量',lives:'生命',speed:'速度'}
function diff(a,b){
  return Object.keys(labels).filter(k=>a[k]!==b[k]&&(b.mode!=='avoid'||!['item','target'].includes(k)))
}
const tips='试试“森林里点击 8 只萤火虫”或“改成霓虹城市，躲避 30 秒”。'
function explain(c,old){
 let d=old?diff(old,c):[]
 if(!old||d.length>3)return `${themes[c.theme]} · ${modes[c.mode]}，${desc(c)}。`
 return d.map(k=>labels[k]+' '+pick(old,k)+' → '+pick(c,k)).join('，')+'。'
}
function decode(text,old=defaults,forced=''){
 const c={...old}
 let q=text.toLowerCase().replace(/\s/g,'').replace(/[０-９]/g,v=>v.charCodeAt(0)-65296)
 q=q.replace(/(?:做|制作|生成|来|想要|设计|创建|开发|弄|打造|玩|要)(?:一|1)个/g,'').replace(/(?:从|把|将)([^，。；、,]{1,16}?)(?:替换成|换为|换成|改成|改为|变成|调到|修改为|改到)/g,(_,s)=>s.match(/^(目标|时间|时长|生命|数量|限时|速度)/)?.[1]||'')
 q=q.replace(/[零一二两三四五六七八九十百]+(?=秒|分钟|个|只|封|颗|条|次|点生命|条命|命|枚|分钟)/g,s=>{
   const n=t=>t==='两'?2:Math.max('零一二三四五六七八九'.indexOf(t),0)
   if(s.includes('百')||s.length>3)return '999'
   let [a,b]=s.split('十');return b===undefined?n(a):(a?n(a):1)*10+n(b)
 })
 let hits=0
 const set=(k,v)=>{c[k]=v;hits++}
 if(/赛博|霓虹|城市|都市|夜晚|夜景|夜空|neon/.test(q))set('theme','neon')
 else if(/海底|深海|水下|海洋|潜水|鲸|大海|海中(?!.*云海)|ocean/.test(q)&&!q.includes('云海'))set('theme','sea')
 else if(/森林|树林|林间|丛林|草地|萤火|forest/.test(q))set('theme','wood')
 else if(/云|天空|天际|飞岛|灯塔|白天|sky/.test(q))set('theme','sky')
 if(/萤火|萤光/.test(q))set('item','light')
 else if(/钻石|宝石|水晶/.test(q))set('item','gem')
 else if(/信封|封信|邮件|信件/.test(q))set('item','mail')
 else if(/星|star/.test(q))set('item','star')
 if(/点选|点击|点亮|点按|寻宝|tap/.test(q))set('mode','tap')
 else if(/躲避挑战|躲避游戏|生存|坚持|存活|只躲|活过|撑过|avoid/.test(q)&&!/收集|搜集/.test(q))set('mode','avoid')
 else if(/收集|搜集|接住|拾取|吃到|飞行|飞机|collect/.test(q))set('mode','collect')
 else if(/躲|避开|闪避/.test(q))set('mode','avoid')
 if(forced)c.mode=forced
 if(/慢一点|减速|减慢|速度降低|慢点/.test(q))set('speed',Math.max(1,c.speed-1))
 else if(/快一点|加速|加快|速度提高|快点/.test(q))set('speed',Math.min(3,c.speed+1))
 else if(/简单|舒缓|慢|轻松|容易|休闲|降低难度/.test(q))set('speed',1)
 else if(/快速|困难|快|极速|高难|更难/.test(q))set('speed',3)
 else if(/中等|标准|正常/.test(q))set('speed',2)
 const last=re=>Array.from(q.matchAll(re)).at(-1)
 const life=last(/(-?\d+)(?:条命|条生命|点生命|次机会|命)/g)||q.match(/(?:生命值?|血量|命数)(?:增加到|调为|为|改成|改为|设为|设成|到)?(-?\d+)/)
 const tm=last(/(-?\d+)(秒|分钟|s\b)/g)||q.match(/(?:限时|时间)(?:调为|设为|改为|为)?(-?\d+)/)
 const num=last(/(-?\d+)(?:个(?!游戏|玩法|场景|世界)|颗|只|枚|封|星|宝石|水晶)/g)||q.match(/(?:收集|数量|目标|点击)(?:改为|改成|设为|变成|为)?(-?\d+)(?![\d秒条分])/)
 if(life)set('lives',/(?:加|增加|额外给|多给|再给)\d+(?:条命|条生命|点生命|命)/.test(q)?old.lives+(+life[1]):/(?:减|减少|扣掉)\d+(?:条命|条生命|点生命|命)/.test(q)?old.lives-(+life[1]):+life[1])
 if(tm){const delta=+tm[1]*(tm[2]==='分钟'?60:1)
 set('time',/(?:增加|延长|加)\d+(秒|分钟)/.test(q)?old.time+delta:/(?:缩短|减少|减)\d+(秒|分钟)/.test(q)?old.time-delta:delta)}
 if(num)set('target',+num[1])
 if(!hits)return {error:'这条描述还无法用本地模板实现。'+tips}
 if(/多人|联网|联机|3d|射击|建造|跑酷|回合制|角色扮演|益智|消除|跳跃|跳台|闯关|太空|赛车|对战|攻击|打怪|音效|配乐|音乐|主角换|换成猫|小猫|小狗|皮肤|关卡|boss|鼠标速度|无敌|无限|不要|取消|移除|禁止|没有|去掉|删掉|别改|保持.*不变|\d+\.\d+/.test(q))return {error:'描述中含有当前演示还不支持的玩法、素材或限制。请使用下方示例或直接调节参数。'}
 return {cfg:c,error:validate(c)}
}
function validate(c){
 if(c.time<10||c.time>120)return '游戏时长需要在 10 到 120 秒之间。'
 if(c.lives<1||c.lives>9)return '生命数请设为 1 到 9 条。'
 if(c.mode!=='avoid'&&(c.target<1||c.target>50))return '收集数量请设为 1 到 50。'
 const cap=Math.floor((c.time-3)*(c.mode==='tap'?1.3:.75))
 if(c.mode!=='avoid'&&c.target>cap)return `时间太短。请增加时长，或将目标降至 ${cap} 个以内。`
 return ''
}
const seeds=[
 ['sky','collect','星屿邮差','阿洛',1,12840,86,'驾驶纸飞机，穿过落日的云海。把散落的星光送回远处的灯塔。',45,10,'star',2,true],
 ['neon','avoid','霓虹夜航','Kiro',2,9502,52,'霓虹熄灭前，躲过迎面而来的尖刺，在城市上空坚持到最后。',30,8,'gem',3,true],
 ['wood','tap','萤火森语','青栗',4,8149,36,'用指尖点亮林间的萤火虫，留心藏在暗处的红色尖刺。',30,12,'light',1,true],
 ['sea','collect','深蓝回声','澄空',3,6900,0,'跟随鲸群潜入古老遗迹，找回八颗失落的水晶。',40,8,'gem',1,false]
].map(([theme,mode,title,author,avatar,plays,forks,intro,time,target,item,speed,allow])=>({id:theme,pid:theme,title,author,avatar,plays,forks,intro,allow,cfg:{...defaults,theme,mode,time,target,item,speed},v:1,line:[]}))
