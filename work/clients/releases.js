// The release file contains data only. Never navigate to, insert or evaluate imported HTML.
const openReleaseButton=()=>btn('openRelease',icon('folder',17)+'<span>打开作品</span>','history openRelease','','打开作品')
const scriptJSON=value=>JSON.stringify(value).replace(/</g,'\\u003c')
function publicRelease(r){
 if(!standardRelease(r))throw new Error('竖屏游戏仅在手机 App 中发布。')
 const {id,pid,title,author,avatar,intro,cfg,v,allow,ui,plays,forks}=r
 const line=r.line.map(({id,title,author,v})=>({id,title,author,v}))
 return {id,pid,title,author,avatar,intro,cfg,v,allow,ui,plays,forks,line,kind:modeName(cfg),goal:desc(cfg)}
}
function decodeRelease(text){
 const fail=()=>{throw new Error('无效的思无界作品文件')}
 let r
 if(text.trimStart().startsWith('{')){
  const data=JSON.parse(text)
  if(data.format!=='ThinkBeyondRelease'||data.version!==1)fail()
  r=data.release
 }else{
  const match=/<script type="application\/json" id="gift">([^<]+)<\/script>/.exec(text)
  if(!match)fail()
  r=JSON.parse(match[1])
 }
 const id=s=>typeof s==='string'&&/^[a-zA-Z0-9_-]{1,96}$/.test(s)&&!Object.hasOwn(Object.prototype,s)&&s!=='prototype'
 const label=s=>typeof s==='string'&&s.trim()&&s.length<=256
 const credit=a=>a&&id(a.id)&&label(a.title)&&label(a.author)&&Number.isSafeInteger(a.v)&&a.v>0
 if(!standardRelease(r)||!credit(r)||!id(r.pid)||!label(r.intro)||typeof r.allow!=='boolean'||
    !Array.isArray(r.line)||r.line.length>256||!r.line.every(credit)||!r.cfg||validate(r.cfg))fail()
 // Drop unknown fields even from valid legacy data, including any private editor state.
 const fields=(object,keys)=>Object.fromEntries(keys.map(k=>[k,object[k]]).filter(([,v])=>v!==undefined))
 const c=r.cfg
 const cfg=isScene(c)?{
  ...fields(c,['version','mode','time','theme']),
  entities:c.entities.map(e=>fields(e,['id','kind','x','y','visible','enabled'])),
  rules:c.rules.map(rule=>fields(rule,['event','source','target','value','action']))
 }:fields(c,['theme','mode','time','target','lives','speed','item'])
 if(validate(cfg))fail()
 const count=n=>Number.isSafeInteger(n)&&n>=0?n:0
 return publicRelease({...r,cfg,ui:gameDesign(r.ui),avatar:count(r.avatar)%5,plays:count(r.plays),forks:count(r.forks)})
}
function chooseRelease(accept){
 const picker=document.createElement('input')
 picker.type='file'
 picker.accept='.tbgame,.html,application/octet-stream,text/html'
 picker.onchange=async()=>{
  const file=picker.files?.[0]
  if(!file)return
  if(file.size>12*1024*1024)return toast('作品文件超过 12 MB，请重新导出。')
  try{accept(decodeRelease(await file.text()))}
  catch{toast('无法打开该作品。请选择思无界作品文件或导出的详情页。')}
 }
 picker.click()
}
