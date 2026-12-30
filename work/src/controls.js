let noteTimer
function toast(s){let n=$('#notice');n.textContent=s;n.classList.add('visible');clearTimeout(noteTimer);noteTimer=setTimeout(()=>n.classList.remove('visible'),3200)}
const btn=(a,t,cls='',id='',title='')=>`<button type="button" class="${cls}" data-a="${a}" ${id?`data-id="${esc(id)}"`:''} ${title?`title="${esc(title)}" aria-label="${esc(title)}"`:''}>${t}</button>`
const ib=(a,i,title)=>btn(a,icon(i),'iconBtn','',title)
function modal(title,body,cls=''){
 game?.blur()
 const d=$('#dialog');d.className=cls
 d.innerHTML=`<div class="modalHead"><h2>${title}</h2>${ib('cancel','close','关闭')}</div>${body}`
 if(!d.open)d.showModal()
}
