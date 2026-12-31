// A hand-off to the app is data only. It is never a published game or a generic release.
const isPortrait=r=>r?.category==='portrait'
const standardRelease=r=>!!r&&!isPortrait(r)&&r.channel!=='mobile-app'&&r.format!=='ThinkBeyondPortrait'
const portraitLimit=32*1024
function portraitRecord(input){
 const fail=()=>{throw new Error('竖屏稿格式或游戏参数无效。')}
 const label=(s,max)=>typeof s==='string'&&s.trim()&&s.length<=max&&!/[\u0000-\u001f]/.test(s)
 if(!isPortrait(input)||input.format!=='ThinkBeyondPortrait'||input.version!==1||
    input.channel!=='mobile-app'||!label(input.pid,64)||!/^[a-zA-Z0-9_-]+$/.test(input.pid)||
    !Number.isSafeInteger(input.v)||input.v<1||!label(input.title,24)||!label(input.author,128)||
    !input.cfg||!Object.hasOwn(modes,input.cfg.mode))fail()
 const {theme,mode,time,target,lives,speed,item}=input.cfg
 const cfg={theme,mode,time,target,lives,speed,item}
 if(validate(cfg))fail()
 return {
  format:'ThinkBeyondPortrait',version:1,category:'portrait',channel:'mobile-app',
  pid:input.pid,v:input.v,title:input.title.trim(),author:input.author.trim(),cfg,ui:gameDesign(input.ui)
 }
}
