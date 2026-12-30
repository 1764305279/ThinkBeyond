<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>安装管理后台 · 思无界 ThinkBeyond</title>
<link rel="icon" href="/admin/ThinkBeyond.svg">
<style nonce="<?= $nonce ?>">
*{box-sizing:border-box}
body{margin:0;background:#f4f6fb;color:#19233a;font:14px/1.6 "Segoe UI","Microsoft YaHei",sans-serif}
main{width:min(860px,92%);margin:clamp(24px,6vh,72px) auto}
header,footer,.brand,h2{display:flex;align-items:center;gap:10px}
header,footer{justify-content:space-between}
.brand{font-size:19px;font-weight:650;letter-spacing:-.4px}
header span,p,small{color:#65728a;font-size:13px}
form{margin:22px 0;background:white;border:1px solid #e1e6f0;border-radius:18px;box-shadow:0 12px 36px #22296608}
h1,h2,p{margin:0}
h1{font-size:25px;letter-spacing:-.6px;margin-bottom:3px}
h2{font-size:17px;margin-bottom:16px}
h2 b{background:#eeefff;color:#504cd7;border-radius:8px;font-size:13px;width:26px;text-align:center;line-height:26px}
section,footer{padding:24px 30px}
.owner,.details{border-bottom:1px solid #e4e8f1}
.owner,.details,.pair{display:grid;grid-template-columns:1fr 1fr;align-items:start}
.owner{align-items:center;gap:24px}
.details section+section{border-left:1px solid #e4e8f1}
.pair{grid-template-columns:minmax(0,1fr) 96px;gap:12px}
code{color:#504cd7;font-size:13px;overflow-wrap:anywhere}
section,label{min-width:0}
label{display:grid;gap:6px;font-size:13px;font-weight:600}
section>label,.pair{margin-top:13px}
.owner label{margin:0}
input,button{font:inherit;border-radius:8px;min-height:42px}
input{width:100%;min-width:0;border:1px solid #d5dbea;padding:9px 11px;color:inherit;font-size:14px;font-weight:400}
input::placeholder{color:#8590a6}
input:focus,button:focus-visible{outline:3px solid #e5e5ff;border-color:#635ee0}
button{border:0;background:#504cd7;color:white;cursor:pointer;font-weight:600;padding:10px 22px;flex-shrink:0}
button:hover{background:#403bc8}
button:disabled{cursor:wait;opacity:.65}
small{display:block;margin-top:11px}
[role=alert]{color:#af303a;font-weight:600}
@media(max-width:720px){
  main{max-width:500px}.owner,.details{grid-template-columns:1fr}.owner{gap:16px}
  .details section+section{border-left:0;border-top:1px solid #e4e8f1}
  section,footer{padding:20px}footer{display:grid;gap:14px}input{font-size:16px}
}
</style>
</head>
<body>
<main>
  <header><div class="brand"><img src="/admin/ThinkBeyond.svg" width="36" height="36" alt="">ThinkBeyond</div>
    <span>思无界 · 首次安装</span></header>
  <form method="post" action="/api/install" autocomplete="off">
    <section class="owner">
      <div><h1>安装管理后台</h1>
        <p>在主机文件管理器中打开站点目录下的 <code>private/install-code.txt</code>，复制安装码以确认管理权限。</p></div>
      <label>一次性安装码<input name="code" type="password" required maxlength="32" placeholder="粘贴 32 位安装码"></label>
    </section>
    <div class="details">
      <section>
        <h2><b>1</b>连接 MySQL</h2>
        <div class="pair">
          <label>数据库主机<input name="host" required maxlength="253" value="127.0.0.1"></label>
          <label>端口<input name="port" type="number" min="1" max="65535" required value="3306"></label>
        </div>
        <label>数据库名<input name="database" required maxlength="64" pattern="[a-zA-Z0-9_]+" value="thinkbeyond"></label>
        <label>数据库用户名<input name="user" required maxlength="32" placeholder="填写 MySQL 专用账号"></label>
        <label>数据库密码<input name="dbPassword" required type="password" placeholder="填写 MySQL 账号的密码"></label>
        <small>请使用空库。账号有建库权限时，可自动创建新库。</small>
      </section>
      <section>
        <h2><b>2</b>创建管理员</h2>
        <label>管理员账号<input name="name" required minlength="2" maxlength="24" autocomplete="username" placeholder="2 至 24 位中文、字母、数字、_ 或 -"></label>
        <label>管理员密码<input name="password" type="password" required minlength="10" maxlength="128" autocomplete="new-password" placeholder="10 至 128 个字符"></label>
        <label>确认管理员密码<input name="confirm" type="password" required minlength="10" maxlength="128" autocomplete="new-password" placeholder="再次输入管理员密码"></label>
        <small>请妥善保管管理员账号和密码，以后登录后台时使用。</small>
      </section>
    </div>
    <footer>
      <p id="status" aria-live="polite">安装完成后将关闭此入口，并自动进入后台。</p>
      <button type="submit">安装并进入后台</button>
    </footer>
    <noscript>请启用 JavaScript 后刷新页面继续安装。</noscript>
  </form>
</main>
<script nonce="<?= $nonce ?>">
const form = document.querySelector('form')
const button = form.querySelector('button')
const message = document.querySelector('#status')
form.addEventListener('submit', async event => {
  event.preventDefault()
  if (button.disabled) return
  button.disabled = true
  message.removeAttribute('role')
  message.textContent = '正在连接数据库并初始化后台，请稍候…'
  try {
    const response = await fetch('/api/install', {
      method:'POST', headers:{'Content-Type':'application/json'},
      body:JSON.stringify(Object.fromEntries(new FormData(form)))
    })
    const result = await response.json()
    if (response.ok && result.ok) {
      form.reset()
      location.replace('/admin/')
      return
    }
    message.textContent = result.error || '安装未完成，请检查后重试'
  } catch {
    message.textContent = '未收到安装结果，请刷新页面确认安装状态'
  }
  message.setAttribute('role','alert')
  button.disabled = false
})
</script>
</body>
</html>
