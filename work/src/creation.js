// Each choice is an editable example in the existing classic or scene editor.
const genres={
 shooting:{name:'射击',action:'限时打靶',art:'bullseye',prompt:'30 秒内点击 8 个标靶'},
 puzzle:{name:'解谜',action:'集钥匙开门',art:'key',prompt:sceneExamples[0]},
 adventure:{name:'冒险',action:'点灯塔求救',art:'beacon',prompt:sceneExamples[1]},
 flight:{name:'飞行',action:'飞行摘星',art:'plane',prompt:'45 秒内收集 10 颗星星'},
 treasure:{name:'寻宝',action:'点击宝石',art:'gem',prompt:'30 秒内点击 12 颗宝石'},
 survival:{name:'生存',action:'躲避尖刺',art:'trap',prompt:'躲避尖刺，坚持 30 秒'},
 delivery:{name:'速递',action:'接住信封',art:'mail',prompt:'40 秒内收集 8 封信'},
 mining:{name:'采集',action:'高速采宝石',art:'gem',prompt:'45 秒内收集 15 颗宝石，速度快速'},
 casual:{name:'休闲',action:'点亮萤火虫',art:'light',prompt:'40 秒内点亮 6 只萤火虫，速度舒缓'}
}
const styleOrder=['hellas','modern','palace','neon','ink','orbit','egypt','aurora','gothic','sky','wood','sea']
const creationPrompt=(genre,theme)=>themes[theme]+'，'+genres[genre].prompt
function creationPreset(genre,theme){
 return decode(creationPrompt(genre,theme)).cfg
}
function genreChoice([id,genre]){
 const image=genre.art==='key'||genre.art==='beacon'?sceneIcon(genre.art,true):sprite(genre.art)
 return `<label class="genreChoice">
  <input type="radio" name="genre" value="${id}" ${id==='shooting'?'checked':''}>
  <span class="genreArt">${image}</span><span><b>${genre.name}</b><small>${genre.action}</small></span>
  ${icon('check',15)}
 </label>`
}
function styleChoice(id){
 return `<label class="styleChoice">
  <input type="radio" name="theme" value="${id}" ${id==='hellas'?'checked':''}>
  <img src="${art[id]}" alt=""><b>${themes[id]}</b>${icon('check',14)}
 </label>`
}
function creation(){
 return `${nav()}<main class="wrap creationPage">
  <div class="creationTitle">${ib('home','back','返回创作首页')}<h1>AI 创作</h1></div>
  <form id="creation">
   <div class="creationChoices">
    <fieldset><legend>游戏分类</legend><div class="genreGrid">${Object.entries(genres).map(genreChoice).join('')}</div></fieldset>
    <fieldset><legend>游戏风格</legend><div class="styleGrid">${styleOrder.map(styleChoice).join('')}</div></fieldset>
   </div>
   <aside class="creationSummary">
    <div class="creationPreview" aria-live="polite"></div>
    <label for="idea">补充想法 <small>选填</small></label>
    <textarea id="idea" rows="3" maxlength="240" spellcheck="false"></textarea>
    ${modelBar('creation')}
    <div class="error" id="err" role="alert"></div>
    <button type="submit" class="btn primary wide">${icon('star',18)}生成游戏</button>
   </aside>
  </form>
 </main>`
}
// A guest signing in from this form gets a new library. Keep just the
// unfinished selection for this render, never a previous account's draft.
function signingInSelection(){
 const form=$('#creation')
 if(!cloud?.user||screen!=='home'||form?.homeInput?.dbkey!==guestKey||
    dbkey===guestKey||!$('#dialog[open] #accountForm'))return null
 const {genre,theme,idea}=form.elements
 return {genre:genre.value,theme:theme.value,idea:idea.value,model:form.querySelector('.modelSelector')?.value}
}
function setupCreation(selection){
 const form=$('#creation')
 if(selection){
  form.elements.genre.value=selection.genre
  form.elements.theme.value=selection.theme
  form.elements.idea.value=selection.idea
  const models=form.querySelector('.modelSelector')
  if(models)models.value=Array.from(models.options).some(o=>o.value===selection.model&&!o.disabled)?selection.model:''
 }
 function preview(){
  const genre=form.elements.genre.value
  const theme=form.elements.theme.value
  const cfg=creationPreset(genre,theme)
  const scene=isScene(cfg)
  $('.creationPreview').innerHTML=`<div class="poster" style="background-image:url(${art[theme]})">${badgeArt(cfg)}</div>
   <h2>${themes[theme]} · ${genres[genre].action}</h2>
   <p>${desc(cfg)}${scene?'。互动场景可直接试玩。':''}</p>`
  $('#idea').placeholder=scene?'例如，限时 60 秒，目标改为 1 个':cfg.mode==='avoid'?'例如，坚持 45 秒，给我 5 条命':'例如，限时 60 秒，目标改为 6 个'
 }
 form.addEventListener('change',event=>{
  if(event.target.type==='radio')preview()
 })
 preview()
}
function createSelection(form){
 const genre=form.elements.genre.value
 const theme=form.elements.theme.value
 const base=creationPreset(genre,theme)
 const extra=form.elements.idea.value.trim()
 // Signing in must not submit a paid preset with a stale quote. The user
 // reviews the restored choices before requesting generation.
 if(cloud&&!cloud.user&&!isScene(base)&&form.querySelector('.modelSelector')?.value){
  return actions.account()
 }
 const preset=creationPrompt(genre,theme)
 const message=`${genres[genre].name} · ${preset}。${extra}`
 // Scenes use the local editor. Only a supplement needs to modify the preset.
 const prompt=extra
 const forced=isScene(base)?'':base.mode
 requestGame({kind:'create',prompt,base,forced,guided:true},(cfg,receipt,text=prompt)=>{
  makeProject(text===prompt?message:message.slice(0,-prompt.length)+text,cfg,null,receipt)
 })
}

function firstCreation(){return !db.projects.length&&!db.releases.length}
function guideEntry(){
 const start=btn('guided',icon('idea',18)+'带我做一局'+icon('right',15),'guideStart')
 if(!firstCreation())return start
 return `<div class="firstGuide"><div><b>第一次做游戏？</b>
  <span>在上面写一句想法，我来出选择题。选好就能玩。</span></div>${start}</div>`
}

function help(){
 modal('原型体验指南',`<div class="details"><h3>挖土引水</h3><p>试试“帮小水獭泡温泉，每关 60 秒，接满 30 滴水”。拖动挖开泥土，绕过岩石，连通水源与温泉。</p><h3>海滨羽毛球</h3><p>用“羽毛球，抢 7 分”创作。用 A、D 移动，F 发球或回球，G 扣杀。双人时右方用方向键和 K、L。</p><h3>泡泡对战</h3><p>用“泡泡对战，60 秒，每人两条命”创作，或在首页点《泡泡岛大作战》。1P 用 WASD 和空格，2P 用方向键和回车，P 暂停。手机可用方向盘和彩色泡泡键。</p><h3>从一句话开始</h3><p>选一个灵感示例，或描述场景、操作、时长和数量。创作台可继续用自然语言修改，也可直接调整参数。</p><h3>可识别的规则</h3><p>${Object.values(themes).join("、")}。飞行收集、极限躲避、点选寻宝、贪吃蛇、打砖块、翻牌配对、打地鼠、大鱼吃小鱼和剁鱼挑战。目标物包括${Object.values(items).join("、")}。</p><p>经典玩法支持 10 至 120 秒、1 至 9 条生命，收集和寻宝目标为 1 至 50 个。云港打捞可设 1 至 90 分，点按或按空格出钩，回站才计分。花圃连片可设 2 至 6 种颜色，目标 1 至 360 分。星图连线可设 1 至 16 对，同图案之间沿空格或一圈外沿连接，最多转两次弯。示例“森林里点击 8 只萤火虫，限时 30 秒”。</p> <h3>横版闯关</h3><p>输入“横版跳跃”“躲机关”或“双人闯关”，也可以在首页直接打开模板。每局可挑战 1 至 3 关，时限与生命整局共用。试试“森林双人闯关，60 秒过两关，5 条命”。</p>
 <p>单人用方向键或 A、D、W 移动和跳跃。双人共用一台设备，青色用 A、D、W，橙色用方向键。触屏可同时按住方向和跳跃键。空格暂停。</p>
<h3>互动场景</h3><p>试试“钥匙密室”或“灯塔救援”。在“编辑场景”里摆放 1 至 11 个目标和 1 个终点，设置点击行为、达标数量和限时。</p><h3>发布与二创</h3><p>先试玩当前版本，点中一个目标或操作角色移动。发布到本机发现页后，可导出游玩文件，桌面版可分享 .tbgame 游戏包。允许二创时，接收者能从发布快照建立副本。编辑不会覆盖原作。</p><p class="disclaimer">${cloud?'选择 Agent 团队并明确要求平衡难度后，才会提交描述和必要规则。整单成功按团队标价扣一次积分。失败、修改无变化和直接复制不收费。':'当前为离线模式，仅匹配部分中文关键词。通过服务版可登录并选择创作团队。'} ${projectFiles.enabled?'草稿自动保存在本机。用 Ctrl+S 将标题、版本参数和来源署名另存为 .thinkbeyond 工程，对话不会写入文件。用 Ctrl+O 打开为独立草稿，编辑后请重新保存工程。':'草稿仅保存在当前浏览器，清除数据可能导致丢失。'}</p></div>`)
}

let closeModeler
function modeling(){return nav()+'<main id="modeling" class="wrap" aria-label="3D 建模"></main>'}
function openModeler(){
 const root=$('#modeling')
 try{
  if(!window.ThinkBeyondModeler){
   const script=document.createElement('script')
   script.textContent=$('#modelScript').textContent
   document.head.append(script)
   script.remove()
  }
  const key='ThinkBeyond.model.v1'+dbkey.slice(guestKey.length)
  closeModeler=window.ThinkBeyondModeler.mount(root,$('#modelWasm').textContent,toast,icon,key)
 }catch{
  root.textContent='建模工具加载失败。请使用完整的思无界创作台重新打开。'
 }
}

const desktopCreation=gift?null:{
 pages:{creation,modeling},
 actions:{
  help,
  guided(){guideStart()},
  aiCreate(){
   const homeInput={dbkey,idea:$('#idea').value}
   go('creation')
   $('#creation').homeInput=homeInput
   $('#idea').value=homeInput.idea
  },
  modeling(){if(screen!=='modeling'&&!gift&&$('#modelScript'))go('modeling')},
 },
 guideTitle:'带我做一局',
 firstCreation,guideEntry,signingInSelection,setupCreation,createSelection,openModeler,
 closeModeler(){closeModeler?.();closeModeler=null},
 entry(pc){
  return pc?btn('aiCreate',icon('star',16)+'AI 创作','chooseStyle','','AI 创作'):
   btn('aiCreate',icon('star',19)+'AI 创作<span>选择分类和风格</span>'+icon('right',15),'kicker creationEntry','','AI 创作')
 },
 helpButton(){return btn('help',icon('help',16)+'使用说明')},
 accountHelp(){return btn('help','<i></i>本机离线','demo')+ib('help','help','原型说明')},
 menuGuide(){return firstCreation()?'':btn('guided',icon('idea',16)+'带我做一局')}
}
