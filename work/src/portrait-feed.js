// Only bundled with the Android player. The native host serves this document offline.
const phoneFeed=(()=>{
 const storageKey='thinkbeyond.portrait.releases.1'
 const demos=[
  ['wood','tap','林间流萤','light',30,12,1,'mint'],
  ['sky','collect','穿云逐星','star',35,8,2,'peach'],
  ['neon','avoid','霓虹穿梭','gem',20,6,2,'lilac'],
  ['sea','collect','深海寻晶','gem',40,8,1,'blue']
 ].map(([theme,mode,title,item,time,target,speed,tone])=>({
  title,v:1,author:'思无界',cfg:{...defaults,theme,mode,item,time,target,speed},ui:{tone,loader:'off'}
 }))
 const key=r=>r.pid+'@'+r.v
 let index=0,list=[],pending=null
 const active=()=>!!$('.phoneFeed')
 function saved(){
  const records=JSON.parse(localStorage.getItem(storageKey)??'[]')
  if(!Array.isArray(records))throw new Error('无法读取竖屏游戏')
  return records.map(portraitRecord)
 }
 function banner(){
  return `<div class="phoneLaunch">
   <button data-a="feed" class="feedEntry">
    <span class="phonePosters" aria-hidden="true">${['neon','sky','wood'].map(k=>`<i style="background-image:url(${art[k]})"></i>`).join('')}${icon('play',23)}</span>
    <span><b>竖屏游戏</b><small>上下滑动，挑一局玩</small></span>${icon('right',22)}
   </button>
   ${btn('importPortrait',icon('plus',17)+'导入竖屏稿','importPortrait')}
  </div>`
 }
 function open(id){
  window.ThinkBeyondPlayer?.setImmersive(true)
  try{list=[...saved(),...demos]}
  catch{list=demos;toast('暂时无法读取已发布作品，先看看内置游戏。')}
  index=id?Math.max(0,list.findIndex(r=>key(r)===id)):0
  show()
 }
 // Keep the 540 × 960 world undistorted. A tap can reach within 19 world
 // units of either end (64 minus the 45 hit radius). Only add room if the
 // 44px controls and their 8px inset would cover that range.
 function feedView({width,height}){
  const edge=Math.min(52,height/4)
  const scale=Math.min(width/540,(height-2*edge)/(960-2*19))
  return {width:width/scale,height:height/scale}
 }
 function show(direction=0){
  game?.destroy()
  currentRelease=null
  const r=list[index]
  const root=$('#app')
  root.innerHTML=`<main class="phoneFeed">${board(r.cfg,false,true)}</main>`
  const sheet=$('.phoneBoard'),tap=r.cfg.mode==='tap'
  sheet.insertAdjacentHTML('beforeend',`
   <div class="feedTools">${ib('lobby','back','返回游戏列表')}${ib('importPortrait','plus','导入竖屏稿')}</div>
   <div class="swipeZone${tap?'':' dragGrip'}">
    <div class="feedInfo">
     <div class="feedCredit" aria-live="polite">${esc(r.author)} · v${r.v}</div>
     <div class="swipeHint">${icon('up',14)}${tap?'上下滑动换游戏':'从底部滑动换游戏'}</div>
    </div>
    <div class="feedNav">${ib('prevPortrait','up','上一款')}
     <span class="feedCounter">${index+1} / ${list.length}</span>
     ${ib('nextPortrait','down','下一款')}</div>
   </div>`)
  if(direction&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
   sheet.animate([{transform:'translateY('+direction*45+'%)',opacity:.5},{transform:'translateY(0)',opacity:1}],
    {duration:240,easing:'cubic-bezier(.2,.75,.25,1)'})
  }
  mountGame(r.cfg,r.title,{...r.ui,display:'inline'},null,null,feedView)
  game.enter()
  swipes(sheet,tap)
 }
 function move(delta){
  if(!active()||$('#dialog').open)return
  index=(index+delta+list.length)%list.length
  show(delta)
 }
 function swipes(sheet,tap){
  let start
  const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches
  function reset(){
   start=null
   sheet.style.transform=''
  }
  sheet.onpointerdown=e=>{
   if(!e.isPrimary){reset();return}
   if(e.button!==0||e.target.closest('button,input,select')||$('#dialog').open)return
   const running=e.target.closest('[data-state=run]')
   if(running&&!tap&&!e.target.closest('.dragGrip'))return
   start={id:e.pointerId,x:e.clientX,y:e.clientY}
   if(!running||e.target.id!=='surface')sheet.setPointerCapture(e.pointerId)
  }
  sheet.onpointermove=e=>{
   if(e.pointerId!==start?.id)return
   const dy=e.clientY-start.y
   if(!reduce&&Math.abs(dy)>12&&Math.abs(dy)>Math.abs(e.clientX-start.x)){
    sheet.style.transform='translateY('+Math.max(-85,Math.min(85,dy*.4))+'px)'
   }
  }
  sheet.onpointerup=e=>{
   if(e.pointerId!==start?.id)return
   const dy=e.clientY-start.y,dx=e.clientX-start.x
   reset()
   if(Math.abs(dy)>=Math.min(72,sheet.clientHeight*.12)&&Math.abs(dy)>Math.abs(dx)*1.4)move(dy<0?1:-1)
  }
  sheet.onlostpointercapture=sheet.onpointercancel=e=>{if(e.pointerId===start?.id)reset()}
 }
 function pick(){
  game?.blur()
  const input=document.createElement('input')
  input.type='file'
  input.accept='.tbportrait,application/octet-stream,application/json'
  input.onchange=async()=>{
   const file=input.files?.[0]
   if(!file)return
   if(file.size>portraitLimit)return toast('竖屏稿超过 32 KB，无法导入。')
   try{
    const record=portraitRecord(JSON.parse(await file.text()))
    pending=record
    modal('发布竖屏游戏',`<div class="phoneConfirm">
     <div class="portraitCover" style="background-image:url(${art[record.cfg.theme]})"></div>
     <div><b>${esc(record.title)}</b><p>${esc(record.author)} · v${record.v}</p><p>${desc(record.cfg)}</p></div>
    </div><p>仅发布到这台手机的 App。不会同步到网页、电脑或其他手机。</p><p id="phoneError" role="alert"></p>
    ${btn('publishPortrait','确认发布到本机','btn primary wide')}${btn('cancel','取消','btn wide')}`)
    $('#dialog').onclose=()=>{pending=null;$('#dialog').onclose=null}
   }catch{toast('请导入有效的 .tbportrait 竖屏稿，原作品已保留。')}
  }
  input.click()
 }
 function confirmPortrait(){
  if(!pending||!$('#dialog').open||!$('#phoneError'))return
  const fail=message=>{$('#phoneError').textContent=message}
  const id=key(pending)
  let exists
  try{
   const records=saved()
   exists=records.find(r=>key(r)===id)
   if(exists&&JSON.stringify(exists)!==JSON.stringify(pending))return fail('此版本已发布且内容不同，请在创作台生成新版本。')
   if(!exists)localStorage.setItem(storageKey,JSON.stringify([pending,...records]))
  }catch{return fail('无法保存，原作品已保留。请检查手机存储空间。')}
  $('#dialog').close()
  open(id)
  toast(exists?'已打开发布过的版本。':'已发布到本机竖屏游戏。')
 }
 return {banner,active,actions:{feed:()=>open(),importPortrait:pick,publishPortrait:confirmPortrait,
  prevPortrait:()=>move(-1),nextPortrait:()=>move(1)}}
})()
