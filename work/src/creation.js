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
function setupCreation(){
 const form=$('#creation')
 function preview(){
  const genre=form.elements.genre.value
  const theme=form.elements.theme.value
  const cfg=creationPreset(genre,theme)
  const scene=isScene(cfg)
  $('.creationPreview').innerHTML=`<div class="poster" style="background-image:url(${art[theme]})">${badgeArt(cfg)}</div>
   <h2>${themes[theme]} · ${genres[genre].action}</h2>
   <p>${desc(cfg)}${scene?'。互动场景使用本地规则。':''}</p>`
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
 const preset=creationPrompt(genre,theme)
 const message=`${genres[genre].name} · ${preset}。${extra}`
 // Scenes use the local editor. Only a supplement needs to modify the preset.
 const prompt=extra
 const forced=isScene(base)?'':base.mode
 requestGame({kind:'create',prompt,base,forced,guided:true},(cfg,receipt,text=prompt)=>{
  makeProject(text===prompt?message:message.slice(0,-prompt.length)+text,cfg,null,receipt)
 })
}
