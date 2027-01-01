// The native worker owns the timer. Renders, game restarts and page reloads
// only read its latest state, and exported games never subscribe.
const desktopUpdates=(()=>{
 const api=window.__TAURI__
 if(!projectFiles.enabled||!api.event?.listen)return teamBuild
 let status={phase:'checking'},announced='',revision=0,downloading=false,feedback=''
 const available=()=>status.phase==='available'&&status.latest&&status.current&&status.latest!==status.current
 const label=()=>available()?'有新版本':'检查更新'
 function button(){
  return btn('updates',icon('download',16)+'<span>'+label()+'</span>','history updates'+(available()?' available':''),'',label())
 }
 const messages={
  checking:'正在从思无界平台检查更新…',
  current:'已是最新正式版。',
  available:'发现新版本。请先保存工程，选择与原安装方式相同的安装包。',
  local:'这是本地构建，可在思无界平台查看最新正式版。',
  pending:'平台安装包或版本清单尚未就绪，稍后会自动重试。',
  unreachable:'暂时无法连接思无界平台。请检查网络连接，稍后会自动重试。'
 }
 function paint(){
  const button=$('[data-a="updates"]')
  if(button){
   button.classList.toggle('available',!!available())
   button.title=label()
   button.setAttribute('aria-label',label())
   button.querySelector('span').textContent=label()
  }
  const panel=$('dialog[open] #updateInfo')
  if(panel){
   panel.querySelector('strong').textContent=messages[status.phase]||messages.unreachable
   panel.querySelector('p').textContent=[
    status.version&&('当前版本 v'+status.version+(status.current?' · '+status.current:'')),
    status.latest&&((['checking','pending','unreachable'].includes(status.phase)?'上次确认的版本 ':'平台版本 ')+(status.latest_version?'v'+status.latest_version+' · ':'')+status.latest)
   ].filter(Boolean).join('\n')
   panel.querySelector('[data-a="refreshUpdate"]').disabled=downloading||status.phase==='checking'
   const installers=panel.querySelector('.installers')
   installers.innerHTML=available()?btn('downloadInstaller','下载 EXE','btn primary','exe')+btn('downloadInstaller','下载 MSI','btn','msi'):''
   for(const b of installers.children)b.disabled=downloading
   panel.querySelector('.downloadResult').textContent=feedback
  }
  if(status.phase==='available'&&status.latest!==announced){
   announced=status.latest
   if(!game&&!$('dialog[open]'))toast('思无界有新版本，在「游戏」页顶部点「有新版本」查看。')
  }
 }
 function receive(value){
  revision++
  if(!downloading&&(value.latest!==status.latest||value.phase==='checking'))feedback=''
  status=value
  paint()
 }
 async function read(refresh){
  const before=revision
  try{
   const value=await api.core.invoke('update_status',{refresh})
   if(revision===before)receive(value)
  }catch{
   if(revision===before)receive({...status,phase:'unreachable'})
  }
 }
 api.event.listen('update-status',event=>receive(event.payload)).then(()=>read(false)).catch(()=>receive({phase:'unreachable'}))
 function updates(){
  modal('版本与开发进度','<div id="updateInfo" class="details"><strong role="status"></strong><p></p>'+
   '<div class="row installers"></div><p class="downloadResult" role="status"></p>'+
   '<div class="row">'+btn('refreshUpdate','立即检查','btn')+btn('releasePage','平台下载页','btn')+'</div>'+
   '<p class="disclaimer">启动时和运行期间每 10 分钟向 tb.jihutuku.cn 检查更新。下载后自动校验 SHA-256。请保存工程并退出思无界，再运行安装包。</p></div>'+teamBuild.panel())
  paint()
 }
 function refreshUpdate(){
  if(downloading||status.phase==='checking')return
  receive({...status,phase:'checking'})
  read(true)
 }
 async function downloadInstaller(format){
  if(downloading||!available()||!['exe','msi'].includes(format))return
  const tag=status.latest,name='v'+status.latest_version+' '+format.toUpperCase()
  downloading=true
  feedback='请选择保存位置，随后将从平台下载并校验 '+name+'。'
  paint()
  try{
   const saved=await api.core.invoke('download_installer',{format,tag})
   feedback=saved?name+' 已校验并保存。请保存工程并退出思无界，再运行安装包。':'已取消下载。'
  }catch(err){
   feedback=typeof err==='string'?err:'未能下载安装包，请重新检查更新。'
  }finally{
   downloading=false
   paint()
   if(!$('dialog[open] #updateInfo'))toast(feedback)
  }
 }
 async function releasePage(){
  try{await api.core.invoke('open_release_page')}
  catch{toast('未能打开浏览器，请手动访问 https://tb.jihutuku.cn/download。')}
 }
 return {button,actions:{updates,refreshUpdate,releasePage,downloadInstaller}}
})()
