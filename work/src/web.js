// A public page only renders a catalogue or the selected release. No client scripts.
const app=document.querySelector('#app')
const single=JSON.parse(document.querySelector('#gift').textContent)
const records=single?[single]:catalog
const escapeText=value=>String(value).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]))
const filters=[...new Set(records.map(r=>r.kind))]
let term='',category=''
const guide=document.querySelector('dialog')
document.querySelector('#how').onclick=()=>guide.showModal()

function picture(r){
 const img=document.createElement('img')
 img.alt=''
 img.src=covers[r.cfg.theme]
 return img.outerHTML
}
function renderResults(){
 const items=records.filter(r=>(!category||r.kind===category)&&
  [r.author,r.title,r.intro,r.kind].join(' ').toLowerCase().includes(term.trim().toLowerCase()))
 document.querySelector('#results').innerHTML=items.length?items.map(r=>
  `<a class="tile" href="#game/${encodeURIComponent(r.id)}">
   <div class="image">${picture(r)}<span>${r.cfg.time} 秒</span></div>
   <h3>${escapeText(r.title)}<span aria-hidden="true">↗</span></h3>
   <p>${escapeText(r.author)} · ${escapeText(r.kind)}</p>
  </a>`).join(''):'<div class="empty">没有符合条件的作品。<button id="reset">查看全部</button></div>'
 const reset=document.querySelector('#reset')
 if(reset)reset.onclick=()=>{term=category='';browse()}
}
function browse(){
 document.title='发现游戏 · 思无界 ThinkBeyond'
 const pick=records[2]
 app.innerHTML=`<section class="spotlight">${picture(pick)}
  <div><small>本期精选　 /　 ${escapeText(pick.kind)}</small>
   <h1>${escapeText(pick.title)}</h1>
   <p>${escapeText(pick.intro)}</p>
   <a class="primary" href="#game/${encodeURIComponent(pick.id)}">查看详情　→</a>
  </div></section>
  <section class="bar"><h2>探索游戏</h2>
   <input type="search" aria-label="搜索游戏或作者" placeholder="搜索游戏或作者" value="${escapeText(term)}"></section>
  <div class="filters">${['',...filters].map(k=>`<button aria-pressed="${k===category}" data-category="${escapeText(k)}">${escapeText(k||'全部')}</button>`).join('')}</div>
  <div id="results" aria-live="polite"></div>
  <footer>思无界，造万物　 ·　 本地示例目录</footer>`
 app.querySelector('input').oninput=e=>{term=e.target.value;renderResults()}
 const buttons=app.querySelectorAll('[data-category]')
 for(const button of buttons)button.onclick=()=>{
  category=button.dataset.category
  for(const other of buttons)other.setAttribute('aria-pressed',String(other===button))
  renderResults()
 }
 renderResults()
}
function detail(r){
 document.title=r.title+' · 思无界 ThinkBeyond'
 app.innerHTML=`${single?'':'<a class="back" href="#">←　返回发现</a>'}
 <article><div class="cover">${picture(r)}</div>
 <div class="info"><small>${escapeText(r.kind)}　·　${r.cfg.time} 秒　·　v${r.v}</small>
 <h1>${escapeText(r.title)}</h1><p class="author">作者　${escapeText(r.author)}</p>
 <p>${escapeText(r.intro)}</p><p class="goal">${escapeText(r.goal)}</p>
 <p>${r.allow?'作者允许在 PC 客户端二创':'作者仅开放游玩'}</p>
 <button id="download" class="primary">下载作品文件　↓</button>
 <p class="note">请在 PC 或安卓客户端选择「打开作品」。网页仅供浏览。</p>
 </div></article>
 ${r.line.length?`<section class="credits"><h2>创作来源</h2>${r.line.map(a=>`<p>${escapeText(a.title)} · v${a.v}　${escapeText(a.author)}</p>`).join('')}</section>`:''}`
 document.querySelector('#download').onclick=()=>{
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([JSON.stringify({format:'ThinkBeyondRelease',version:1,release:r})],{type:'application/octet-stream'}))
  a.download='ThinkBeyond-'+r.title.replace(/[\\/:*?"<>|]/g,'_')+'-v'+r.v+'.tbgame'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),5000)
 }
}
function route(){
 const record=single||records.find(r=>location.hash==='#game/'+encodeURIComponent(r.id))
 if(record)detail(record)
 else if(location.hash)app.innerHTML='<h1>未找到这个版本</h1><a class="back" href="#">返回发现</a>'
 else browse()
 scrollTo(0,0)
}
if(single)document.querySelector('.section').textContent='作品详情'
window.addEventListener('hashchange',route)
route()
