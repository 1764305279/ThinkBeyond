// The native worker owns the timer. Renders, game restarts and page reloads
// only read its latest state, and exported games never subscribe.
const desktopUpdates=(()=>{
 const api=window.__TAURI__
 if(!projectFiles.enabled||!api.event?.listen)return teamBuild
 let status={phase:'checking'},announced='',revision=0
 const available=()=>status.phase==='available'&&status.latest&&status.current&&status.latest!==status.current
 const label=()=>available()?'有新版本':'检查更新'
 function button(){
  return btn('updates',icon('download',16)+'<span>'+label()+'</span>','history updates'+(available()?' available':''),'',label())
 }
 const messages={
  checking:'正在检查 GitHub 正式版…',
  current:'已是最新正式版。',
  available:'发现新版本。请先保存工程，再前往 GitHub 下载安装包。',
  local:'这是本地构建，可在 GitHub 查看最新正式版。',
  missingClient:'未找到 GitHub CLI 或 Git。请安装其中一个并登录有仓库权限的账号，或直接在浏览器中查看。',
  pending:'主线对应的正式版尚未就绪，稍后会自动重试。',
  unreachable:'暂时无法读取发布信息。请检查网络和 GitHub 仓库访问权限，稍后会自动重试。'
 }
 if(document.getElementById('buildInfo')&&JSON.parse(document.getElementById('buildInfo').textContent).channel==='develop'){
  Object.assign(messages,{
   checking:'正在核对团队体验版…',current:'已是最新体验版。',local:'这是本地构建。',
   available:'团队体验版已更新。请保存工程，关闭应用后安装同格式体验包。',
   pending:'体验版尚未就绪或无法核验，请查看最近成功的构建。'
  })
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
    status.latest&&('最近确认的版本 '+status.latest)
   ].filter(Boolean).join('\n')
   panel.querySelector('button').disabled=status.phase==='checking'
  }
  if(status.phase==='available'&&status.latest!==announced){
   announced=status.latest
   if(!game&&!$('dialog[open]'))toast('思无界有新版本，点击顶部「有新版本」查看。')
  }
 }
 function receive(value){
  revision++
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
  modal('版本与开发进度',teamBuild.panel()+'<div id="updateInfo" class="details"><strong role="status"></strong><p></p>'+
   '<div class="row">'+btn('refreshUpdate','立即检查','btn')+btn('releasePage','前往 GitHub 下载','btn primary')+'</div>'+
   '<p class="disclaimer">启动时和运行期间每 10 分钟自动检查。使用有权限的 GitHub 账号下载 EXE 或 MSI 安装包。体验版请在最近成功的构建中下载对应的 Artifacts 压缩包。安装前请保存工程并关闭思无界。</p></div>')
  paint()
 }
 function refreshUpdate(){
  if(status.phase==='checking')return
  receive({...status,phase:'checking'})
  read(true)
 }
 async function releasePage(){
  try{await api.core.invoke('open_release_page')}
  catch{$('#updateInfo strong').textContent='未能打开浏览器，请手动访问思无界的 GitHub Releases 页面。'}
 }
 return {button,actions:{updates,refreshUpdate,releasePage}}
})()
