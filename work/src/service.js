// Offline builds and exported games never fetch a team catalog or submit jobs.
const cloud=null
let generating=false
const serviceActions={}
const webClientLink='<a href="https://tb.jihutuku.cn/download">下载</a>'

function accountTools(){
 return `${desktopCreation?.accountHelp()||''}${btn('mine',avatar(),'user','','查看我的作品')}`
}

function modelBar(){return ''}

function authenticate(){error('桌面版使用本机离线模式，暂不需要账号登录。')}

const requestGame=localGame

function startEditor(){render()}
