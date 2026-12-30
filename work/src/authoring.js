const hints=['在云海中驾驶纸飞机，45 秒内收集 10 颗星星，有 3 条命。','把场景换成霓虹城市，做一个躲避游戏，坚持 30 秒。','做一个森林寻宝游戏，30 秒内点击 12 只萤火虫。','在深海中收集 8 颗宝石，速度慢一点，给我 5 条命。']
const examples=['改成夜晚的霓虹城市','速度慢一点，增加到 5 条命','改成 30 秒躲避挑战','换成森林，点击 12 只萤火虫','云海中收集 8 封信，限时 40 秒']
const pick=(c,t)=>({theme:themes[c.theme],mode:modes[c.mode],item:items[c.item],lives:c.lives+' 条',target:c.target+' 个',time:c.time+' 秒',speed:speeds[c.speed]})[t]
const labels={theme:'场景',mode:'玩法',item:'目标物',time:'限时',target:'数量',lives:'生命',speed:'速度'}
function diff(a,b){
  if(isScene(a)||isScene(b))return JSON.stringify(a)===JSON.stringify(b)?[]:['mode']
  return Object.keys(labels).filter(k=>a[k]!==b[k]&&(b.mode!=='avoid'||!['item','target'].includes(k)))
}
function explain(c,old){
 if(isScene(c))return themes[c.theme]+' · 互动场景，'+desc(c)+'。点击“编辑场景”移动对象或修改规则。'
 if(isScene(old))old=null
 let d=old?diff(old,c):[]
 if(!old||d.length>3)return `${themes[c.theme]} · ${modes[c.mode]}，${desc(c)}。`
 return d.map(k=>labels[k]+' '+pick(old,k)+' → '+pick(c,k)).join('，')+'。'
}
function decode(text,old=defaults,forced=''){
 if(sceneIntent(text,old))return parseScene(text,old,forced)
 return weft.decode(text,old,forced)
}

function scenePreset(island,n,time,theme){
 const kind=island?'beacon':'key',end=island?'boat':'door'
 const points=n===3?[[186,212],[398,370],[558,166]]:n===2?[[238,310],[568,166]]:n===1?[[300,250]]:null
 const columns=Math.min(4,Math.ceil(Math.sqrt(n*1.25))),rows=Math.ceil(n/columns)
 const entities=Array.from({length:n},(_,i)=>{
  const [x,y]=points?points[i]:[135+(i%columns)*Math.round(500/(columns-1)),154+Math.floor(i/columns)*Math.round(266/(rows-1))]
  return {id:kind+'-'+(i+1),kind,x,y,visible:true,enabled:true}
 })
 const rules=entities.map(e=>({event:'tap',source:e.id,action:island?'light':'take'}))
 entities.push({id:end,kind:end,x:803,y:282,visible:!island,enabled:false})
 rules.push({event:'count',value:n,target:end,action:'activate'},{event:'tap',source:end,action:'win'})
 return {version:2,mode:'scene',theme:theme||(island?'sea':'wood'),time,entities,rules}
}
const sceneNumber=s=>/^\d+$/.test(s)?Number(s):s==='两'?2:s==='十一'?11:'零一二三四五六七八九十'.indexOf(s)
function sceneIntent(text,base){
 return isScene(base)||/钥匙|灯塔|救援船|密室|海岛救援/.test(text)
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
 const placement=q.match(/(?:把|将)?第(\d+|十一|[一二两三四五六七八九十])(?:把钥匙|座灯塔)(?:移到|藏到|放到|放在|移至)(左上|右上|左下|右下)角$/)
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
 const location=q.match(/(?:把场景|将场景|场景|主题|背景)?(?:换成|改成|改为|设为|在)?(森林|深海|云海|霓虹城市|霓虹)(?:中|里)?/)
 const theme=location&&({森林:'wood',深海:'sea',云海:'sky',霓虹城市:'neon',霓虹:'neon'})[location[1]]
 if(location)q=q.replace(location[0],'')
 let cfg
 if(isScene(base)){
  cfg=copy(base)
  cfg.time=time
  if(theme)cfg.theme=theme
  const target=q.match(/^(?:把|将)?(?:目标|目标数量|达标数量)(?:改为|改成|设为|调整为|设置为)?(\d+|十一|[一二两三四五六七八九十])个?$/)
  if(target)sceneGoal(cfg).value=sceneNumber(target[1])
  else if(q||(!times.length&&!theme&&!placement))return failure(help)
 }else{
  q=q.replace(/^(?:请)?(?:做|创建|生成|制作|设计)?(?:一个|一款)?/,'').replace(/(?:小游戏|游戏)$/,'')
  const room=/^(?:钥匙密室|密室逃脱|密室)$/.test(q)
  const rescue=/^(?:海岛救援|灯塔救援)$/.test(q)
  const keys=q.match(/^(?:钥匙密室|密室逃脱|密室)?(?:加一扇门)?(?:收集|集齐|拿到|找到|捡到|拾取|点击|点)?(\d+|十一|[一二两三四五六七八九十])?把?钥匙(?:之?后|才能|就能|然后)?(?:(?:打开|开启|开)(?:一扇)?大?门|大?门就?打开)(?:点(?:击)?门过关)?$/)
  const lights=q.match(/^(?:海岛救援|灯塔救援)?点亮(\d+|十一|[一二两三四五六七八九十])?座?灯塔(?:之?后|就会|然后)?(?:出现救援船|救援船出现|召唤救援船)(?:点(?:击)?船获救)?$/)
  if(!keys&&!lights&&!room&&!rescue)return failure(help)
  const island=!!lights||rescue
  const raw=(lights||keys)?.[1]
  const count=raw?sceneNumber(raw):island?2:room?3:1
  if(count<1||count>11)return failure('每个场景可放置 1 至 11 个目标，另有 1 个终点。')
  cfg=scenePreset(island,count,time,theme)
 }
 if(placement){
  const kind=placement[0].includes('钥匙')?'key':'beacon'
  const entity=sceneTask(cfg).filter(e=>e.kind===kind)[sceneNumber(placement[1])-1]
  if(!entity)return failure('没有找到指定序号的目标，整条描述未应用。')
  entity.x=placement[2][0]==='左'?120:840
  entity.y=placement[2][1]==='上'?132:410
 }
 const error=weft.validate(cfg)
 return error?failure(error):{cfg,error:''}
}

// SVG previews and Canvas gameplay share the same paths, in a 64 × 64 view box.

function designForm(design){
 const selected=gameDesign(design)
 function group(name,label){
  return `<fieldset class="pickGroup"><legend>${label}</legend><div>${Object.entries(designOptions[name]).map(([k,v])=>
   `<label title="${v}"><input type="radio" name="${name}" value="${k}" ${selected[name]===k?'checked':''}>
   ${name==='tone'?`<span data-tone="${k}"><i>${icon('check',15)}</i><span>${v}</span></span>`:`<span>${v}</span>`}</label>`
  ).join('')}</div></fieldset>`
 }
 return `<form id="design">
  <div class="row designTop"><b>游戏界面</b><div class="push"></div>${btn('resetDesign',icon('reset',15)+'恢复默认')}</div>
  ${group('skin','界面风格') }${group('tone','主题色')}
  ${group('pad','手机虚拟按键样式')}
  ${padPreview(selected.pad,'left',selected.tone)}
  <p>飞行收集与极限躲避可用方向键移动，按住 A 加速，B 微调。</p>
  ${group('dock','设置与暂停按钮位置') }${group('align','标题、加载与开始按钮位置')}
  ${group('loader','加载动画') }${group('display','进入游戏时')}
  <p>玩家的音量和画质设置只保存在本机。</p>
  <div class="designBottom">
  <small id="designState" role="status">当前界面已应用到草稿</small>
  <div class="error" id="err" role="alert"></div>
  <div class="row">${btn('previewIntro',icon('play',15)+'预览开场','btn')}<button class="btn primary" type="submit">应用到草稿</button></div>
  </div>
 </form>`
}
const readDesign=form=>gameDesign(Object.fromEntries(new FormData(form)))
function previewDesign(form){
 const design=readDesign(form),saved=gameDesign(project().versions[0].ui)
 const dirty=Object.keys(design).some(k=>design[k]!==saved[k])
 const status=$('#designState')
 status.textContent=dirty?'预览中，应用到草稿后才会随作品发布':'当前界面已应用到草稿'
 status.classList.toggle('pending',dirty)
 const sample=form.querySelector('.padSample')
 sample.dataset.pad=design.pad
 sample.dataset.tone=design.tone
 game.setDesign(design)
}
