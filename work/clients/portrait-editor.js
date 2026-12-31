function preparePortrait(p){
 const c=newest(p)
 modal('发到手机 App',`<form id="portraitForm" data-id="${esc(p.id)}" data-v="${p.versions.length}">
  <div class="sourceCard"><div class="mini" style="background-image:url(${art[c.theme]})">${badgeArt(c)}</div>
   <div><b>竖屏游戏 · v${p.versions.length}</b><p>${desc(c)}</p></div></div>
  <label>游戏名称<input name="title" value="${esc(p.title)}" maxlength="24" required></label>
  <label>公开署名<input name="author" value="${esc(me)}" maxlength="36" required></label>
  <p>保存竖屏稿并传到手机，在思无界安卓 App 的「竖屏游戏」里点「导入竖屏稿」，确认后才会发布到这台手机。</p>
  <p class="disclaimer">电脑只保存 .tbportrait 数据文件。作品不会出现在常规发现页，也不会生成网页或 PC 游玩版。</p>
  <div id="err" class="error" role="alert"></div>
  <button type="submit" class="btn primary wide">${icon('download',17)}保存竖屏稿</button>
 </form>`)
}
function sendPortrait(form){
 const p=project()
 if(!isPortrait(p)||p.id!==form.dataset.id||p.versions.length!==Number(form.dataset.v)||!playtested.has(p.versions[0])){
  return error('请先试玩当前竖屏草稿。')
 }
 const fields=new FormData(form)
 let record
 try{
  record=portraitRecord({format:'ThinkBeyondPortrait',version:1,channel:'mobile-app',category:'portrait',
   pid:p.id,v:p.versions.length,title:fields.get('title'),author:fields.get('author'),
   cfg:newest(p),ui:p.versions[0].ui})
 }catch{return error('请检查名称、署名和玩法参数。')}
 const link=document.createElement('a')
 link.download='ThinkBeyond-'+record.title.replace(/[\\/:*?"<>|]/g,'_')+'-v'+record.v+'.tbportrait'
 link.href=URL.createObjectURL(new Blob([JSON.stringify(record)],{type:'application/octet-stream'}))
 link.click()
 setTimeout(()=>URL.revokeObjectURL(link.href),5000)
 p.title=record.title
 save()
 $('#dialog').close()
 render(false)
 toast('请将竖屏稿传到手机，在安卓 App 中导入并确认发布。')
}
