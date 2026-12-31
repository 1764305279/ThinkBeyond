// Offline builds and exported games never fetch a team catalog or submit jobs.
const cloud=null
let generating=false
const serviceActions={}

function accountTools(){
 return `${btn('help','<i></i>本机离线','demo')}${ib('help','help','原型说明')}${btn('mine',avatar(),'user','','查看我的作品')}`
}

function modelBar(){return ''}

function authenticate(){error('桌面版使用本机离线模式，暂不需要账号登录。')}

const requestGame=localGame

function startEditor(){render()}
