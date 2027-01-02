// The native worker owns the timer. Renders, game restarts and page reloads
// only read its latest state, and exported games never subscribe.
const desktopUpdates=(()=>{
 const api=window.__TAURI__
 if(gift!==null||!projectFiles.enabled||!api?.event?.listen)return teamBuild
 let status={phase:'checking'},announced='',revision=0,downloading=false,feedback=''
 // A stale or incomplete event must not turn on any of the upgrade controls.
 function checkedPhase({phase,current,latest,version,latest_version}){
  if(phase!=='available')return phase
  if(!current)return 'local'
  const valid=v=>typeof v==='string'&&/^(?:0|[1-9]\d{0,4})\.(?:0|[1-9]\d{0,4})\.[1-9]\d{0,4}$/.test(v)
  if(!latest||!valid(version)||!valid(latest_version))return 'pending'
  if(current===latest)return 'current'
  const from=version.split('.').map(Number),to=latest_version.split('.').map(Number)
  const i=from.findIndex((part,i)=>part!==to[i])
  return i!==-1&&to[i]>from[i]?'available':'current'
 }
 const available=()=>status.phase==='available'
 const label=()=>status.phase==='installing'?'正在重启':available()?'有新版本':'检查更新'
 function button(){
  return btn('updates',icon('download',16)+'<span>'+label()+'</span>','history updates'+(available()?' available':''),'',label())
 }
 const messages={
  checking:'正在从思无界平台检查更新…',
  current:'已是最新正式版。',
  available:'请先保存工程。点击「更新并重启」后将下载并校验 EXE，确认后退出思无界，安装成功后自动重启。',
  installing:'正在退出思无界，请按 Windows 提示完成安装。安装成功后会自动重启。',
  installed:'已安装此版本或更高版本。请从开始菜单打开新版思无界。',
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
   installers.innerHTML=available()?btn('downloadInstaller',downloading?'正在更新…':'更新并重启','btn primary') : ''
   for(const b of installers.children)b.disabled=downloading
   panel.querySelector('.downloadResult').textContent=feedback
  }
  if(available()&&status.latest!==announced){
   announced=status.latest
   if(!game&&!$('dialog[open]'))toast('思无界有新版本，在「游戏」页顶部点「有新版本」查看。')
  }
 }
 function receive(value){
  if(status.phase==='installing')return
  revision++
  if(!downloading&&(value.latest!==status.latest||value.phase==='checking'))feedback=''
  status={...value,phase:checkedPhase(value)}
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
   '<p class="disclaimer">启动时和运行期间每 10 分钟向 tb.jihutuku.cn 检查更新。仅在点击更新后下载安装包并校验大小和 SHA-256。请留意思无界和 Windows 的确认提示。</p></div>'+teamBuild.panel())
  paint()
 }
 function refreshUpdate(){
  if(downloading||status.phase==='checking')return
  receive({...status,phase:'checking'})
  read(true)
 }
 async function downloadInstaller(){
  if(downloading||!available())return
  const tag=status.latest,name='v'+status.latest_version+' EXE'
  downloading=true
  feedback='正在从平台下载并校验 '+name+'，完成后请确认是否安装。'
  paint()
  try{
   const accepted=await api.core.invoke('download_installer',{tag})
   if(accepted)status={...status,phase:'installing'}
   feedback=accepted?name+' 已校验，正在启动安装。':'已取消更新，工程仍处于打开状态。'
  }catch(err){
   feedback=typeof err==='string'?err:'未能下载安装包，请重新检查更新。'
  }finally{
   downloading=status.phase==='installing'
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
