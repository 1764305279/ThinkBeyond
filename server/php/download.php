<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="dark">
<title>下载客户端 · 思无界 ThinkBeyond</title>
<link rel="icon" href="/admin/ThinkBeyond.svg">
<style>
*{box-sizing:border-box}
:root{--muted:#b4bbd4;--line:#ffffff1c;--blue:#b4bcff;--green:#7ce6c4}
body{margin:0;min-height:100vh;color:#f7f8ff;background:radial-gradient(ellipse at 50% 15%,#212448,transparent 62%),#0c0e1c;font:16px/1.65 system-ui,"Microsoft YaHei",sans-serif}
a{color:inherit;text-decoration:none}
a:focus-visible,summary:focus-visible,button:focus-visible{outline:3px solid #80e9dc;outline-offset:4px}
header{border-bottom:1px solid var(--line);background:#0c0e1ca6}
.bar,.brand,nav,.actions,footer,h2,.meta{display:flex;align-items:center}
.bar,main{width:min(100% - 40px,1000px);margin:auto}
.bar,footer{justify-content:space-between}
.bar{height:76px}
.brand{gap:10px;font-size:21px;font-weight:750}
.brand span{font-size:15px;letter-spacing:-.03em;color:#c4cae1}
nav{gap:clamp(20px,4vw,46px);height:100%;font-weight:600;color:#bdc3db}
nav a{position:relative;display:grid;place-items:center;height:100%;min-width:44px}
nav a:hover,nav [aria-current],footer a:hover{color:white}
nav [aria-current]::after{content:"";position:absolute;inset:auto 0 0;height:3px;background:var(--blue);border-radius:3px}
.intro{text-align:center;margin:clamp(26px,5vh,56px) 0 30px}
h1,h2,p{margin:0}
h1{font-size:clamp(34px,5vw,50px);line-height:1.3;letter-spacing:-.04em}
.intro p{color:#c3c9e1;margin-top:8px}
#status{color:var(--muted);font-size:14px}
#status.ready{color:var(--green)}
button{border:0;cursor:pointer;font:inherit;color:var(--blue);text-decoration:underline;text-underline-offset:4px;background:transparent}
.state{margin-top:12px;min-height:26px}
#cards{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:22px}
article{--accent:var(--green);--ink:#102d2a;background:#181d30;border-radius:24px;overflow:hidden;border:1px solid var(--line);box-shadow:0 18px 48px #05061130;display:flex;flex-direction:column}
.pc{--accent:var(--blue);--ink:#141631;background:#1c2038}
.art{width:100%;height:clamp(135px,17vw,180px);display:block;background:radial-gradient(ellipse at 52% 75%,#277c77,#15383e 66%,#132b36)}
.pc .art{background:radial-gradient(ellipse at 52% 75%,#645cc4,#32336e 66%,#272955)}
.body{padding:22px clamp(20px,2.7vw,30px) 28px;display:flex;flex:1;flex-direction:column}
h2{gap:10px;font-size:26px;line-height:1.4;flex-wrap:wrap}
.badge{font-size:13px;font-weight:600;padding:2px 9px;border-radius:8px;color:var(--accent);background:#ffffff0e}
.meta{color:var(--accent);font-size:14px;gap:6px;flex-wrap:wrap;margin-top:6px}
.body p{font-size:15px;color:var(--muted);margin:14px 0 24px}
.actions{gap:10px;margin-top:auto}
.actions a{display:flex;align-items:center;justify-content:center;gap:8px;min-height:50px;background:var(--accent);color:var(--ink);font-weight:700;border-radius:13px;flex:1;white-space:nowrap}
.actions a+a{background:#353b61;color:#eff1ff}
.actions svg{width:19px;height:19px}
.actions a[href]:hover{filter:brightness(1.09)}
.actions a:not([href]){background:#ffffff0a;color:#9ca4be;box-shadow:inset 0 0 0 1px var(--line);cursor:default}
footer,details{font-size:14px;color:var(--muted)}
footer{flex-wrap:wrap;gap:10px;padding:24px 0 16px}
footer a{color:var(--blue);text-underline-offset:4px;text-decoration:underline}
details{border-top:1px solid var(--line);padding:16px 0 40px}
summary{cursor:pointer;color:#cdd2e7;margin-bottom:12px}
code{display:block;overflow-wrap:anywhere;color:#d5daf3;margin:4px 0 14px}
[hidden]{display:none!important}
@media(max-width:740px){
 .bar,main{width:min(100% - 32px,520px)}.bar{height:62px}.brand{font-size:18px;gap:6px}.brand img{width:30px;height:30px}.brand span{display:none}
 nav{font-size:15px;gap:clamp(10px,4vw,24px)}nav a{min-width:36px}
 #cards{grid-template-columns:1fr;gap:18px}.intro{margin:26px auto 22px}.intro p{font-size:15px}
 .body{padding:18px 20px 22px}.body p{margin:10px 0 18px;font-size:14px}
 h2{font-size:23px}.actions a{font-size:15px;gap:5px}.art{height:130px}
}
@media(max-width:360px){.actions a{font-size:14px}.body{padding:16px}.actions svg{width:16px}}
</style>
</head>
<body>
<header><div class="bar">
<a class="brand" href="/"><img src="/admin/ThinkBeyond.svg" width="36" height="36" alt="">思无界<span>ThinkBeyond</span></a>
<nav aria-label="主导航"><a href="/">排行榜</a><a href="/#create">创作</a><a href="/download" aria-current="page">下载</a></nav>
</div></header>
<svg aria-hidden="true" width="0" height="0" style="position:absolute">
<defs>
 <linearGradient id="sky" x2="0" y2="1"><stop stop-color="#6962e9"/><stop offset=".65" stop-color="#ffacaf"/><stop offset="1" stop-color="#ffdc98"/></linearGradient>
 <g id="scene">
  <path fill="url(#sky)" d="M0 0h180v100H0z"/>
  <circle fill="#ffe5ad" cx="112" cy="45" r="21"/>
  <path fill="#b06eac" d="M0 66 23 49 39 57 64 37 96 61 115 56 142 34 180 58v42H0"/>
  <path fill="#614c9e" d="M0 52 24 70 57 58 89 76 114 70 131 73 160 53 180 64v36H0"/>
  <path fill="#292861" d="M0 71h31v7h21v6h46v-6h29v-7h33v-9h20v38H0z"/>
  <path fill="#71efd4" d="M0 70h31v3H0zm31 7h21v3H31zm21 6h46v3H52zm46-6h29v3H98zm29-7h33v3h-33zm33-9h20v3h-20z"/>
  <path fill="#fff4f1" d="M23 21h8v-4h13v4h9v4H23zm119-6h9v-4h8v4h6v3h-23zM70 62h3v-6h4v6h5v-6h4v6h3v14h-4v5H74v-5h-4z"/>
  <path stroke="#332653" stroke-width="3" d="M81 67v3m5-3v3"/>
 </g>
 <g id="orbit" fill="none" stroke="currentColor">
  <ellipse cx="220" cy="90" rx="185" ry="51" transform="rotate(-12 220 90)" opacity=".28"/>
  <ellipse cx="220" cy="90" rx="163" ry="71" transform="rotate(12 220 90)" opacity=".14"/>
  <path fill="currentColor" stroke="none" d="m84 31 3 10 10 3-10 3-3 10-3-10-10-3 10-3zm280 68 2 8 8 2-8 2-2 8-2-8-8-2 8-2z"/>
  <circle cx="348" cy="45" r="4"/><circle cx="105" cy="130" r="3"/>
 </g>
 <path id="arrow" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none" d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>
</defs>
</svg>
<main>
<div class="intro">
<h1>下载思无界</h1>
<p>在电脑上创作，在手机上游玩。</p>
<div class="state"><span id="status" role="status">正在检查安装包…</span> <button id="retry" hidden>重新检查</button></div>
<noscript>请启用 JavaScript 检查安装包，或直接打开网页版。</noscript>
</div>
<div id="cards">
<article>
<svg class="art" aria-hidden="true" viewBox="0 0 440 180">
 <use href="#orbit" color="#7df5ce"/>
 <g transform="rotate(-10 220 90)">
  <rect x="179" y="13" width="84" height="158" rx="17" fill="#091e32"/>
  <rect x="178" y="9" width="84" height="158" rx="17" fill="#13223c" stroke="#adffec" stroke-width="3"/>
  <svg x="183" y="15" width="74" height="146" viewBox="55 0 51 100" overflow="hidden"><use href="#scene"/></svg>
  <rect x="206" y="16" width="28" height="6" rx="3" fill="#13223c"/>
  <path d="M207 156h26" stroke="white" stroke-width="3" stroke-linecap="round"/>
 </g>
 <g transform="translate(252 99) rotate(8)">
  <rect width="62" height="62" rx="18" fill="#92f3cc"/>
  <path d="M11 41a20 20 0 0 1 40 0z" fill="#113d39"/>
  <path d="m17 16 6 9m22-9-6 9" stroke="#113d39" stroke-width="2.5" stroke-linecap="round"/>
  <circle cx="22" cy="33" r="2" fill="#92f3cc"/><circle cx="40" cy="33" r="2" fill="#92f3cc"/>
 </g>
</svg>
<div class="body">
<h2>Android 安卓版 <span class="badge">测试版</span></h2>
<div class="meta">Android 8.0 及以上<span id="apk"></span></div>
<p>在手机上打开作品，随时试玩。测试版使用调试签名，安装前请先备份本机作品。</p>
<div class="actions"><a aria-disabled="true" download="ThinkBeyond-Player-debug.apk"><svg aria-hidden="true" viewBox="0 0 24 24"><use href="#arrow"/></svg>下载 APK</a></div>
</div>
</article>
<article class="pc">
<svg class="art" aria-hidden="true" viewBox="0 0 440 180">
 <use href="#orbit" color="#c0c6ff"/>
 <path fill="#a8acf8" d="M202 126h36l7 28h14v6h-78v-6h14z"/>
 <rect x="121" y="22" width="198" height="118" rx="10" fill="#151938" stroke="#c8d5ff" stroke-width="3"/>
 <use href="#scene" x="130" y="30"/>
 <g transform="translate(284 98) rotate(8)">
  <rect width="62" height="62" rx="18" fill="#b7c4ff"/>
  <path fill="#252c68" d="M15 15h15v15H15zm18 0h15v15H33zM15 33h15v15H15zm18 0h15v15H33z"/>
 </g>
</svg>
<div class="body">
<h2>Windows PC 版</h2>
<div class="meta">Windows x64<span id="windows"></span></div>
<p>在电脑上创作、试玩和保存工程。下载 EXE 安装程序，按提示完成安装。</p>
<div class="actions">
<a aria-disabled="true" download="ThinkBeyond.exe"><svg aria-hidden="true" viewBox="0 0 24 24"><use href="#arrow"/></svg>下载 EXE</a>
</div>
</div>
</article>
</div>
<footer><span id="version"></span><a href="/#create">打开网页版创作 ↗</a></footer>
<details hidden><summary>查看文件大小与 SHA-256</summary><div id="hashes"></div><a download="SHA256SUMS.txt">下载 SHA-256 校验清单</a></details>
</main>
<script>
const statusLine=document.querySelector('#status')
const retry=document.querySelector('#retry')
const options={cache:'no-store',credentials:'omit',redirect:'error'}
function sizeLabel(bytes){
 return bytes<1048576?Math.ceil(bytes/1024)+' KB':(bytes/1048576).toFixed(1)+' MB'
}
async function load(){
 retry.hidden=true
 statusLine.textContent='正在检查安装包…'
 const controller=new AbortController()
 const timer=setTimeout(()=>controller.abort(),15000)
 const request={...options,signal:controller.signal}
 try{
  const response=await fetch('/download/index.json',request)
  if(!response.ok)throw Error()
  const {tag,version,files}=await response.json()
  if(tag===null){
   statusLine.textContent='本站暂未提供安装包，可先使用网页版。'
   retry.hidden=false
   return
  }
  if(typeof tag!=='string'||!/^main-[a-f0-9]{12}$/.test(tag)||
     typeof version!=='string'||!/^(?:0|[1-9]\d{0,4})\.(?:0|[1-9]\d{0,4})\.[1-9]\d{0,4}$/.test(version))throw Error()
  const links=[...document.querySelectorAll('a[download]')]
  const url=link=>'/download/'+tag+'/'+link.download
  const hashes=document.createDocumentFragment()
  for(const link of document.querySelectorAll('.actions a')){
   const {size,sha256}=files[link.download]
   if(typeof sha256!=='string'||!/^[a-f0-9]{64}$/.test(sha256)||!Number.isSafeInteger(size)||size<1)throw Error()
   const hash=document.createElement('code')
   hash.textContent=sha256
   hashes.append(link.download+' · '+sizeLabel(size),hash)
  }
  // A front proxy can forward JSON while returning a static 404 for installer extensions.
  await Promise.all(links.map(async link=>{
   const result=await fetch(url(link),{...request,method:'HEAD'})
   const expected=link.download==='SHA256SUMS.txt'?'text/plain':'application/octet-stream'
   if(link.download!=='SHA256SUMS.txt'&&Number(result.headers.get('content-length'))!==files[link.download].size)throw Error()
   if(result.status!==200||result.headers.get('content-type')?.split(';')[0]!==expected)throw Error()
  }))
  for(const link of links){
   link.href=url(link)
   link.removeAttribute('aria-disabled')
  }
  document.querySelector('#apk').textContent=' · APK '+sizeLabel(files['ThinkBeyond-Player-debug.apk'].size)
  document.querySelector('#windows').textContent=' · v'+version
  document.querySelector('#version').textContent='发布版本 '+tag
  document.querySelector('#hashes').replaceChildren(hashes)
  document.querySelector('details').hidden=false
  statusLine.textContent='安装包已就绪，可直接下载。'
  statusLine.className='ready'
 }catch{
  controller.abort()
  statusLine.textContent='暂时无法确认安装包是否可用，请稍后重试。'
  retry.hidden=false
 }finally{clearTimeout(timer)}
}
retry.addEventListener('click',load)
load()
</script>
</body>
</html>
