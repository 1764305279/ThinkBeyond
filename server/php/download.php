<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>下载客户端 · 思无界 ThinkBeyond</title>
<link rel="icon" href="/admin/ThinkBeyond.svg">
<style>
*{box-sizing:border-box}
body{margin:0;background:radial-gradient(ellipse at 50% 0,#212443,transparent 65%),#0a0c18;color:#f6f7ff;min-height:100vh;font:16px/1.65 system-ui,"Microsoft YaHei",sans-serif}
a{color:#bfc5ff;text-underline-offset:4px}
a:hover{color:white}
a:focus-visible,summary:focus-visible{outline:3px solid #80e9dc;outline-offset:5px}
header,main{width:min(914px,90%);margin:auto}
header,.brand,.actions,footer{display:flex;align-items:center;gap:12px}
header,footer{justify-content:space-between;flex-wrap:wrap;padding:24px 0}
.brand{font-size:20px;font-weight:700;color:white;text-decoration:none;gap:9px}
h1{font-size:clamp(34px,5vw,54px);line-height:1.2;letter-spacing:-.03em;margin:16px 0}
h2{font-size:25px;margin:16px 0 6px}
p{color:#b7bdd3;margin:0 0 24px}
.intro{text-align:center;margin:clamp(28px,7vh,90px) auto 42px}
#cards{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px}
article{border:1px solid #323755;border-radius:24px;padding:clamp(22px,3vw,34px);background:#171a2dee;display:flex;flex-direction:column}
svg{width:42px;height:42px;fill:#aab3ff}
article+article svg{fill:#72e2c5}
small{vertical-align:middle;color:#83e7cf;font-size:13px;background:#183735;padding:4px 9px;border-radius:14px}
.actions{margin-top:auto;flex-wrap:wrap}
.actions a{background:#b4bcff;color:#141631;font-weight:700;padding:12px 20px;border-radius:12px;text-decoration:none;text-align:center;flex:1;white-space:nowrap}
.actions a+a{background:#2a2e49;color:white}
article+article .actions a{background:#85e6cc}
.actions a:hover{filter:brightness(1.12)}
footer,details{font-size:14px;color:#afb5cb}
details{border-top:1px solid #30344c;padding:18px 0 32px}
summary{cursor:pointer;color:#d6daef}
code{display:block;overflow-wrap:anywhere;color:#b7bdd3;margin:.3em 0 1em}
[hidden]{display:none!important}
@media(max-width:700px){#cards{grid-template-columns:1fr}.intro{margin:24px auto}.actions a{padding:12px 9px}header{padding:16px 0}}
</style>
</head>
<body>
<header><a class="brand" href="/"><img src="/admin/ThinkBeyond.svg" width="36" height="36" alt="">思无界</a><a href="/">打开网页版 ↗</a></header>
<main>
<div class="intro"><h1>下载思无界</h1><p id="status" role="status">正在获取本站安装包…</p><noscript>请启用 JavaScript 查看下载，或直接使用网页版。</noscript></div>
<div id="release" hidden>
<div id="cards">
<article>
<svg aria-hidden="true" viewBox="0 0 34 34"><path d="M1 5l13-2v13H1zm15-2.3L33 0v16H16zM1 18h13v13L1 29zm15 0h17v16l-17-2.7z"/></svg>
<h2>Windows</h2><p>在电脑上创作、试玩和保存工程。下载 EXE 安装程序，按提示完成安装。</p>
<div class="actions"><a download="ThinkBeyond.exe">下载 EXE</a><a download="ThinkBeyond.msi">下载 MSI</a></div>
</article>
<article>
<svg aria-hidden="true" viewBox="0 0 40 40"><path fill-rule="evenodd" d="M1 31a19 19 0 0 1 38 0H1zm9-8a2 2 0 1 0 4 0 2 2 0 0 0-4 0zm16 0a2 2 0 1 0 4 0 2 2 0 0 0-4 0z"/><path stroke="#72e2c5" stroke-width="2" stroke-linecap="round" d="m6 6 6 10m22-10-6 10"/></svg>
<h2>Android <small>测试版</small></h2><p>适用于 Android 8.0 及以上。每次构建使用不同的测试签名，无法覆盖安装。卸载会清除本机数据，请先备份作品。</p>
<div class="actions"><a download="ThinkBeyond-Player-debug.apk">下载 APK</a></div>
</article>
</div>
<footer><span id="version"></span><a download="SHA256SUMS.txt">下载 SHA-256 校验清单</a></footer>
<details><summary>查看文件大小与 SHA-256</summary><div id="hashes"></div></details>
</div>
</main>
<script>
async function load(){
 const status=document.getElementById('status')
 try{
  const response=await fetch('/download/index.json',{cache:'no-store',credentials:'omit'})
  if(!response.ok)throw Error()
  const {tag,version,files}=await response.json()
  if(!tag){status.textContent='本站暂未提供安装包。你可以先打开网页版创作和试玩。';return}
  if(!/^main-[a-f0-9]{12}$/.test(tag))throw Error()
  for(const link of document.querySelectorAll('a[download]')){
   const name=link.download
   if(name==='ThinkBeyond.msi'&&!(name in files)){link.remove();continue}
   link.href='/download/'+tag+'/'+name
   if(name==='SHA256SUMS.txt')continue
   const {size,sha256}=files[name]
   if(!/^[a-f0-9]{64}$/.test(sha256)||!(size>0))throw Error()
   const hash=document.createElement('code')
   hash.textContent=sha256
   document.getElementById('hashes').append(name+' · '+(size/1048576).toFixed(1)+' MB',hash)
  }
  document.getElementById('version').textContent='Windows '+version+' · '+tag
  status.textContent='在电脑上创作，在手机上游玩。选择你的设备，直接从本站下载。'
  document.getElementById('release').hidden=false
 }catch{status.textContent='暂时无法获取安装包。请刷新页面重试，或先使用网页版。'}
}
load()
</script>
</body>
</html>
