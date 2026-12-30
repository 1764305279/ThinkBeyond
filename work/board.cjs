const fs=require('fs'),path=require('path'),pw=require('playwright'),{pathToFileURL}=require('url'),sharp=require('sharp')
const mark=fs.readFileSync(path.join(__dirname,'src/core.js'),'utf8').split('const mark=`')[1].split('`')[0]
const base=pathToFileURL(__dirname+path.sep).href
const items=[
 ['01','创作首页','用一句话开场','home'],
 ['02','实时创作台','边改边试玩','studio'],
 ['03','发布作品','选择二创权限','publish'],
 ['04','玩家与二创','从当前版本继续创作','remix']
]
let b
;(async()=>{
 b=await pw.chromium.launch({headless:true,executablePath:process.env.EDGE_PATH||undefined})
 const p=await b.newPage({viewport:{width:2200,height:1776}})
 const file=path.join(__dirname,'ui.html')
 fs.writeFileSync(file,`<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><style>
 *{box-sizing:border-box}body{margin:0;color:#f1f4ff;background:linear-gradient(135deg,#222c4c 0,#151b31 33%,#141b30 70%,#202b49);font:24px "Segoe UI","Noto Sans SC",sans-serif;padding:0 79px 0}
 header,section,footer,header strong{display:flex;align-items:center}
 header{height:163px;border-bottom:1px solid #435070;justify-content:space-between}
 header strong{gap:17px;font-size:49px;letter-spacing:-1px}header strong svg{width:75px}
 header div{text-align:right;color:#f1f3ff;font-size:32px;font-weight:550}header small{display:block;font-size:15px;letter-spacing:4px;color:#adbcf5;margin-bottom:7px}
 main{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:52px;row-gap:0}
 section{gap:17px;height:98px}section small{font:bold 21px "Segoe UI";color:#adbdff;letter-spacing:1px}
 section b{font-size:29px;font-weight:600}section span{margin-left:auto;font-size:22px;color:#b4bfda}
 img{display:block;width:100%;height:647px;object-fit:cover;object-position:top;border-radius:17px;box-shadow:0 16px 32px #060b202b;outline:1.5px solid #61719872}
 footer{height:114px;justify-content:space-between;color:#9eadd0;letter-spacing:1px;font-size:19px}
 </style></head><body><header><strong>${mark}境梭 WeftArc</strong><div><small>PRODUCT DESIGN &nbsp; / &nbsp; V1.0</small>AI 游戏创作引擎</div></header><main>${items.map(([i,t,s,n])=>`<article><section><small>${i}</small><b>${t}</b><span>${s}</span></section><img src="shots/${n}.png"></article>`).join('')}</main><footer><span>一句话，织出可玩的世界。</span><span>桌面端交互原型 &nbsp; / &nbsp; 本地演示</span></footer></body></html>`)
 await p.goto(pathToFileURL(file).href)
 await p.evaluate(()=>document.fonts.ready)
 let ok=await p.evaluate(()=>[document.body.scrollHeight,Array.from(document.images,x=>x.naturalWidth)])
 console.log('UI',ok)
 await p.screenshot({path:process.argv[2]||path.join(__dirname,'WeftArc-UI.png'),fullPage:true})
})().catch(e=>{console.log(e.message.slice(0,220));process.exitCode=1}).finally(async()=>b?.close())
