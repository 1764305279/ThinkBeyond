const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url'),{chromium}=require('playwright'),sharp=require('sharp')
const root=__dirname,src=path.join(root,'src'),read=f=>fs.readFileSync(path.join(src,f),'utf8')
const mark=read('core.js').split('const mark=`')[1].split('`')[0]
const pages=[],num=n=>('0'+n).slice(-2)
const brand=`<div class="brand">${mark}境梭 <b>WeftArc</b></div>`
const pic=(file,cls='')=>`<img class="${cls}" src="${file.startsWith('art/')?file:'print-images/'+file+'.jpg'}" alt="">`
const page=(section,title,desc,html,cls='')=>{
 const n=pages.length+1
 pages.push(`<section class="page ${cls}"><header>${brand}<div>${section}</div></header>
 <div class="heading"><h1>${title}</h1><p>${desc}</p></div><main>${html}</main>
 <footer><span>WEFTARC &nbsp; / &nbsp; 产品与交互设计 &nbsp; · &nbsp; V1.0</span><span>${num(n)} &nbsp; / &nbsp; XXTOTAL</span></footer></section>`)
}
const grid=(...arr)=>`<div class="grid" style="--cols:${arr.length}">${arr.join('')}</div>`
const block=(tag,title,p,cls='')=>`<article class="block ${cls}"><small>${tag}</small><h3>${title}</h3><p>${p}</p></article>`
const note=(s,caption='决策')=>`<div class="note"><b>${caption}</b><div>${s}</div></div>`
const list=(...arr)=>`<div class="list">${arr.map(([t,d],i)=>`<div><b>${num(i+1)}</b><article><h3>${t}</h3><p>${d}</p></article></div>`).join('')}</div>`
const table=(cols,rows,widths)=>`<table><colgroup>${widths.map(w=>`<col style="width:${w}%">`).join('')}</colgroup><thead><tr>${cols.map(c=>`<th>${c}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr>${row.map(c=>`<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`
const screen=(k,t,d,image,items,caption,extra='')=>page(k,t,d,`<div class="screen">${pic(image,'shot')}<div class="side">${list(...items)}<div class="sidefoot">${caption}</div></div></div>`,extra)
const kit={pages,page,pic,mark,brand,grid,block,note,list,table,screen}
for(const f of ['strategy','screens','technology','delivery'])require(path.join(src,f+'.cjs'))(kit)
let b
;(async()=>{
 const target=path.join(root,'print-images')
 fs.mkdirSync(target,{recursive:true})
 for(const file of fs.readdirSync(path.join(root,'shots')).filter(f=>f.endsWith('.png')&&!f.endsWith('-sm.png'))){
   await sharp(path.join(root,'shots',file)).jpeg({quality:94,chromaSubsampling:'4:4:4'}).toFile(path.join(target,file.replace('.png','.jpg')))
 }
 const css=read('paper.css'),html=`<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><title>境梭 WeftArc ｜产品规划与 UI 设计</title><style>${css}</style></head><body>${pages.join('').replaceAll('XXTOTAL',num(pages.length))}</body></html>`
 const url=path.join(root,'review.html')
 fs.writeFileSync(url,html)
 b=await chromium.launch({executablePath:process.env.EDGE_PATH||undefined,headless:true})
 const p=await b.newPage({viewport:{width:1320,height:870},locale:'zh-CN'})
 await p.goto(pathToFileURL(url).href)
 await p.emulateMedia({media:'print'})
 await p.evaluate(()=>document.fonts.ready)
 const status=await p.evaluate(()=>[...document.querySelectorAll('.page')].map((s,i)=>{
   const r=x=>x.getBoundingClientRect(),f=s.querySelector('footer'),m=s.querySelector('main'),issues=[]
   for(const el of s.querySelectorAll('h1,h2,h3,td,th,p,.block,.side,.screen,.note,pre,img,.brand,.grid,.sidefoot,.swatch,.list,.list>div,.quote')){
     if(el.tagName==='IMG'&&!el.naturalWidth)issues.push('image-load')
     if(el.scrollWidth>el.clientWidth+3&&el.clientWidth>0)issues.push(el.tagName+'.'+el.className+' width')
     if(r(el).bottom>r(f).top-8&&!s.classList.contains('cover'))issues.push(el.tagName+'.'+el.className+' bottom')
   }
   return {n:i+1,bottom:m?Math.round(r(f).top-Math.max(...Array.from(m.children,x=>r(x).bottom))):0,issues:[...new Set(issues)]}
 }))
 console.log('pages',pages.length,'bottom gaps',status.map(v=>v.bottom).join(','),'warnings',JSON.stringify(status.filter(s=>s.issues.length)))
 const dest=process.argv[2]||path.join(root,'WeftArc-Plan.pdf')
 await p.pdf({path:dest,printBackground:true,preferCSSPageSize:true,tagged:true})
 console.log('PDF',fs.statSync(dest).size,'bytes')
})().catch(e=>{console.log(e.message.slice(0,240));process.exitCode=1}).finally(async()=>b?.close())
