// Keep a pristine scaffold so only a single published snapshot travels in a shared file.
const shell=document.documentElement.cloneNode(true)
shell.removeAttribute('data-service')
function exportGame(r){
 const problem=verifySpatial(r.cfg)
 if(problem)return toast(problem)
 const documentCopy=shell.cloneNode(true)
 const assets=isSpatial(r.cfg)?spatialAssets():{}
 documentCopy.querySelector('#models').textContent=JSON.stringify(Object.fromEntries(
   [...modelRefs(r.cfg).keys()].map(name=>[name,assets[name]])))
 documentCopy.querySelector('#gift').textContent=JSON.stringify(r).replace(/</g,'\\u003c')
 documentCopy.querySelector('title').textContent=r.title+' · ThinkBeyond'
 const blob=new Blob(['<!DOCTYPE html>\n'+documentCopy.outerHTML],{type:'text/html;charset=utf-8'})
 const a=document.createElement('a')
 a.href=URL.createObjectURL(blob);a.download='ThinkBeyond-'+r.title.replace(/[\\/:*?"<>|]/g,'_')+'-v'+r.v+'.html'
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
