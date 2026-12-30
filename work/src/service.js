// The desktop build intentionally stays local. This adapter keeps the editor
// contract independent from the optional HTTP service and can be replaced by
// a service-backed implementation without changing the editor actions.
const cloud=null
let generating=false
const serviceActions={
 async connectService(mode){
  try{await window.__TAURI__.core.invoke('open_service',{demo:mode==='demo'})}
  catch{toast('无法打开本机服务，请确认服务已启动。')}
 },
 onlineGuide(){
  modal('选择云端模型',`<div class="details">
   <p>当前使用免费的本地规则。切换至服务版后，可登录账号、选择模型并查看单价和积分余额。离线草稿保留在当前应用中。</p>
   <h3>本机体验</h3><p>运行 <code>pnpm demo</code> 后，可以用本地规则演练不同档位的计费。</p>
   ${btn('connectService','打开演示创作台','btn wide','demo')}
   <h3>正式服务</h3><p>运行 <code>pnpm start</code> 并在后台配置模型后，可调用云端算力。</p>
   ${btn('connectService','打开服务版','btn wide primary','live')}
   <p>管理后台请在浏览器访问 http://127.0.0.1:4173/admin。</p></div>`)
 }
}

function accountTools(){
 return `${btn('help','<i></i>本机离线','demo')}${ib('help','help','原型说明')}${btn('mine',avatar(),'user','','查看我的作品')}`
}

function modelBar(place){
 if(gift || place==='remix')return ''
 return place==='home'?`<div class="offlineModels">${icon('star',15)}本地规则 · 免费<div class="push"></div>${btn('onlineGuide','选择云端模型'+icon('right',14))}</div>`:
  btn('onlineGuide','本地规则 · 免费'+icon('down',13),'hint')+'<div class="push"></div>'
}

function authenticate(){error('桌面版使用本机离线模式，暂不需要账号登录。')}

function submitIdea(q,intent,source){
 const create=intent==='create'
 const base=create?defaults:intent==='remix'?(source?.cfg||defaults):newest(project())
 const {cfg,error:msg}=decode(q,base,create?$('#mode').value:'')
 if(msg)return error(msg)
 if(create)makeProject(q,cfg)
 else if(intent==='remix')makeProject(q,cfg,source)
 else change(q,cfg)
}

function startEditor(){render()}
