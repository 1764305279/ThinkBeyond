// A short, silent capture of a disposable Rust session. Playback never advances
// a player's session, increments play counts, or grants a playtest credit.
function detailMedia(gallery,c,effects){
 const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)').matches
 const find=s=>gallery.querySelector(s),poster=find('.feature .poster'),canvas=find('canvas')
 const video=find('video'),tools=find('.clipTools'),toggle=tools.querySelector('button')
 const progress=tools.querySelector('progress'),stamp=tools.querySelector('span'),error=find('.mediaError')
 const buttons=[...gallery.querySelectorAll('[data-slide]')]
 const image=new Image()
 image.src=art[isBadminton(c)?'sky':isDuel(c)?'neon':c.theme]
 const ctx=canvas.getContext('2d'), spatial=isSpatial(c), bubble=c.mode==='bubble'
 const drawBubble=bubble?bubbleArt.paint(canvas,c):null
 const drawSprite=spritePainter(ctx),reef=c.mode==='fish'?reefPainter(ctx,c.theme,true):null
 let frame,session,state,tick=0,playing=false,request=0,stream,slide=0
 function release(){
  cancelAnimationFrame(frame)
  session?.free();session=null
  stream?.getTracks().forEach(track=>track.stop())
  stream=null;video.srcObject=null;playing=false
 }
 function reset(){
  session?.free()
  if(spatial)session=weft.spatial(c,spatialAssets())
  else if(supportsEffects(c)){
   try{session=weft.newGame(c,703,{effects,reducedMotion})}
   catch(err){
    if(effects===undefined)throw err
    session=weft.newGame(c,703,{reducedMotion})
   }
  }else session=weft.newGame(c,703)
  state=session.snapshot()
  tick=0
 }
 function advance(){
  // Recorded input gestures. All movement, collisions and scoring stay in WASM.
  const n=tick++,dt=1/60
  if(supportsEffects(c)&&state.outcome!=='running'){
   if(state.feedback)state.feedback=session.settle(dt)
   return
  }
  if(spatial)state=session.advance(dt,{dx:n>150?1:0,dz:n<150?-1:0,interact:n%48===0})
  else if(bubble)state=session.bubbleStep(dt,{dir:[2,3,4,1][Math.floor(n/72)%4],drop:n%96===30})
  else if(isBadminton(c))state=session.badminton([{dx:0,hit:n%24===0,smash:false},{}])
  else if(isDuel(c))state=session.duel([1,-1].map(dx=>({dx,jump:n===28,attack:n%30<12,guard:false,skill:n%110===90})))
  else if(isForestDuo(c)){
   const axis=c.level===1?1:-1
   state=session.stepDuo(dt,[axis,-axis],[n%60===38,n%60===38])
  }
  else if(isPlatform(c.mode))state=session.platformStep(dt,1,n%51===13,1,n%51===24)
  else{
   if(isWater(c)&&n===48)session.dig({x:250,y:110},{x:365,y:370})
   if(c.mode==='tap'&&n%42===25&&state.objects?.length){
    const o=state.objects[0];state=session.tap(o.x,o.y)
    if(state.outcome!=='running')return
   }
   state=session.step(dt,0,Math.round(Math.sin(n/36)),null)
  }
 }
 function paint(){
  if(spatial){
   const {width,height}=canvas
   ctx.putImageData(new ImageData(session.pixels(width,height),width,height),0,0)
  }else if(bubble)drawBubble(state,false,tick/60)
  else if(isBadminton(c))paintBadminton(ctx,state,false)
  else if(c.mode==='chop'){
   fishKitchen(ctx,{w:960,h:540},c.theme)
   const x=510+130*Math.cos(tick/34)
   drawFish(ctx,state.fish,tick/60,{x,y:175})
   fishCleaver(ctx,x,175,-.23,1,0)
  }else paintGameFrame(ctx,c,state,image,drawSprite,reef,false,0,[])
 }
 function status(){
  const done=tick>=480
  toggle.setAttribute('aria-label',playing?'暂停视频':done?'重新播放':'继续播放')
  toggle.innerHTML=icon(playing?'pause':done?'reset':'play',17)
  progress.value=tick/60
  stamp.textContent='0:0'+Math.floor(tick/60)+' / 0:08'
 }
 function failed(){
  release()
  video.hidden=tools.hidden=canvas.hidden=true;poster.hidden=false
  error.textContent='暂时无法生成预览，仍可开始游戏。'
 }
 function play(){
  if(tick>=480)reset()
  playing=true;status()
  let last=performance.now(),acc=0
  function update(now){
   if(!playing)return
   try{
    acc+=Math.min(100,now-last);last=now
    if(acc>=1000/24){
     while(acc>=1000/60&&tick<480){advance();acc-=1000/60}
     paint()
     if(tick>=480)playing=false
     progress.value=tick/60
     if(!playing||stamp.textContent[3]!==String(Math.floor(tick/60)))status()
    }
    if(playing)frame=requestAnimationFrame(update)
   }catch{failed()}
  }
  frame=requestAnimationFrame(update)
 }
 toggle.onclick=()=>{
  if(playing){playing=false;cancelAnimationFrame(frame);status()}else play()
 }
 async function select(i){
  const token=++request
  find('[data-a=previewFull]').hidden=i===2
  release();slide=i
  buttons.forEach((b,k)=>b.setAttribute('aria-pressed',String(i===k)))
  video.hidden=tools.hidden=canvas.hidden=true;poster.hidden=false;error.textContent=''
  if(!i)return
  try{
   await image.decode()
   if(token!==request)return
   reset()
   if(i===1)for(let j=0;j<45;j++)advance()
   paint()
   poster.hidden=true;canvas.hidden=false
   if(i===1){
    buttons[1].querySelector('img').src=canvas.toDataURL('image/webp',.8)
    release()
    return
   }
   tools.hidden=false
   // A canvas fallback keeps the clip usable in browsers without MediaStream.
   if(canvas.captureStream){
    stream=canvas.captureStream(24)
    video.srcObject=stream
    video.play().then(()=>{
     if(token===request){video.hidden=false;canvas.hidden=true}
    }).catch(()=>{})
   }
   play()
  }catch{if(token===request)failed()}
 }
 buttons.forEach((b,i)=>b.onclick=()=>select(i))
 function stop(){if(slide===2)select(0)}
 function onHide(){if(document.hidden&&playing)toggle.click()}
 document.addEventListener('visibilitychange',onHide)
 return {stop,close(){request++;release();document.removeEventListener('visibilitychange',onHide)}}
}
