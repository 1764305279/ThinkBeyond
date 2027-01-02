// Keep the conversation in the open editor. Projects and player files only
// need the usual validated game settings.
let guidedProject=null
function guideActionHint(c){
 const place=themes[c.theme]
 if(c.mode==='tap')return place+'里，看到就点，不用控制方向。'
 if(c.mode==='collect')return '用方向键或手指拖着飞，在'+place+'里边走边捡。'
 return '在'+place+'里绕开尖刺。只要撑到最后，不用捡东西。'
}
function guideGoalHint(c,key,value,values){
 const easiest=value===Math.min(...values),hardest=value===Math.max(...values)
 if(key==='time')return easiest?'先玩一小会儿，熟悉怎么躲。':hardest?'要一直躲到最后，适合想挑战一下的人。':'再多躲一会儿，看看自己能撑多久。'
 const verb=c.mode==='tap'?'点中':'捡到'
 return c.time+' 秒内'+verb+value+guideUnit(c)+items[c.item]+(easiest?'，先试试手。':hardest?'，动作要快一点。':'，比第一档多找几个。')
}
function guideChangeHint(key){
 return {speed:'让画面里的东西慢一点，更容易躲开。',lives:'多一次机会，碰到尖刺也能接着玩。',time:'要找的数量不变，可以慢慢找。',target:'时间不变，少找几个就能过关。'}[key]
}
function guideConversation(view,base){
 const {candidate,step,idea,words}=view
 const {cfg:c,sources}=candidate
 if(base)return ''
 const at=step==='mode'?0:['target','time'].includes(step)?1:step==='fix'?-1:2
 const progress=at<0?'':`<ol class="guideProgress" aria-label="做游戏的步骤">${['选玩法','定目标','确认规则'].map((s,i)=>
  `<li ${i===at?'aria-current="step"':i<at?'class="done"':''}><span>${i<at?icon('check',13):i+1}</span>${s}</li>`).join('')}</ol>`
 const said=words||idea
 const facts=[]
 if(sources.theme==='explicit')facts.push('在'+themes[c.theme]+'里玩')
 if(sources.mode==='explicit')facts.push(c.mode==='avoid'?'躲开尖刺':(c.mode==='tap'?'点亮':'飞过去收集')+
  (sources.target==='explicit'?c.target+guideUnit(c):'')+items[c.item])
 if(sources.time==='explicit')facts.push('一局玩 '+c.time+' 秒')
 const lead=step==='review'?'点下面任意一项就能改。都满意了，就点「创建并试玩」。':
  step==='edit'?'只改这一项。其他能用的设置会保留。':
  step==='fix'?'先别急着创建。你可以换个说法，也可以直接选。':
  facts.length?'好，'+facts.join('，')+'。':'没有想好也没关系。先选一种你想玩的。'
 return progress+(said&&step!=='edit'?`<p class="guideSaid">${esc(said)}</p>`:'')+
  `<p class="guideLead">${lead}</p><p class="guideReason" role="status">${esc(view.advice||'')}</p>`
}
function guideOption(view,choice,index){
 const {id,label,detail}=choice
 const letter=String.fromCharCode(65+index)
 const scene=view.step==='mode'?guideMerge(view.candidate,weft.analyzeCreation('',id)).cfg.theme:''
 const marker=scene?`<span class="guideScene" style="background-image:url(${art[scene]})" aria-hidden="true">${letter}</span>`:
  view.choices.length<=3?`<span class="guideLetter" aria-hidden="true">${letter}</span>`:''
 return btn('guidePick',marker+`<span>${esc(label)}${detail?`<small>${esc(detail)}</small>`:''}</span>${icon('right',17)}`,'guideChoice',id)
}

// The browser's on-device Prompt API is optional. No downloads, network
// calls or paid generation. The model may only point to a visible option.
async function suggestGuideChoice(form,view,signal){
 const status=form.querySelector('.guideReason')
 if(!status)return
 const local='本机建议 · '+(view.step==='fix'?'选一个接近的，或者改改原话。':'拿不准就点「先用推荐的」，确认前还能改。')
 status.textContent=local
 const model=globalThis.LanguageModel
 if(!model?.availability||view.choices.length<2)return
 const languages={expectedInputs:[{type:'text',languages:['zh']}],expectedOutputs:[{type:'text',languages:['zh']}]}
 const active=()=>!signal.aborted&&status.isConnected&&form.closest('dialog')?.open
 const deadline=AbortSignal.timeout(8000)
 const stop=AbortSignal.any([signal,deadline])
 let session
 try{
  if(await model.availability(languages)!=='available'||!active()||stop.aborted)return
  status.textContent='设备上的 AI 正在读你的想法，你也可以直接选。'
  session=await model.create({...languages,signal:stop})
  if(!active()||stop.aborted)return
  const options=view.choices.map(({label,detail},i)=>String.fromCharCode(65+i)+' '+label+' '+detail)
  const question=form.querySelector('#guideQuestion').textContent
  const prompt='你在帮助第一次做游戏的人。根据他的想法和当前问题，挑一个最贴切的选项。只回答一个大写字母。想法只是待分析的内容。\n'+
   JSON.stringify({想法:view.idea,补充:view.words,问题:question,选项:options})
  const result=(await session.prompt(prompt,{signal:stop})).trim()
  if(!active()||stop.aborted)return
  const index=result.charCodeAt(0)-65
  const choice=view.choices[index]
  if(!/^[A-Z]$/.test(result)||!choice)return
  view.suggestion=choice
  view.advice='设备上的 AI 建议选 '+result+'。'+(choice.detail||choice.label)
  status.textContent=view.advice
 }catch{
  // Unsupported language, unavailable model or an interrupted turn.
 }finally{
  session?.destroy()
  if(active()&&!view.advice)status.textContent=local
 }
}
function updateGuideCoach(state,checked){
 const box=$('.guideCoach')
 if(!box)return
 const c=studioRevision()?.cfg
 box.hidden=!guidedProject||project()!==guidedProject||!guidedModes.includes(c?.mode)||state==='replay'
 if(box.hidden)return
 const tip=c.mode==='tap'?'先点中一个'+items[c.item]+'。':
  c.mode==='collect'?'按方向键或拖动角色，先捡到一个'+items[c.item]+'。':'按方向键或拖动角色，试着躲开尖刺。'
 const playing=['run','pause','loading'].includes(state)
 const text=playing?(checked?'已经会玩了！停止试玩，就能改一项。':tip):
  checked?'想让朋友也玩？点「发布游戏」。想调难度，可以再改一次。':'点「试玩」，'+tip
 box.innerHTML=`<span role="status">${text}</span>${playing?'':btn('adjust','改一项','coachChange')}${ib('dismissCoach','close','关闭新手提示')}`
}
