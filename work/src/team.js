// This snapshot describes the app, never the creator's project or exported game.
const teamBuild=(()=>{
 const source=document.getElementById('buildInfo')
 if(!source||gift)return {button:()=>'',panel:()=>'',actions:{}}
 const info=JSON.parse(source.textContent)
 const title=info.channel==='main'?'正式版':'本地构建'
 const identity=[info.channel,info.revision&&'r'+info.revision,info.sha?.slice(0,12)].filter(Boolean).join(' · ')
 function panel(){
  const rows=info.features.map(([name,included])=>'<li><span>'+esc(name)+'</span><b class="'+(included?'included':'waiting')+'">'+(included?'已集成':'未包含')+'</b></li>').join('')
  return '<section class="teamBuild"><div class="teamIdentity"><b>'+title+'</b><code>'+esc(identity)+'</code></div>'+
   (info.dirty?'<p>此副本含未提交修改，内容可能与标注的提交不同。</p>':'')+
   (rows?'<h3>功能集成情况</h3><ul>'+rows+'</ul>':'<p>当前副本没有完整的构建记录。</p>')+
   '<p class="disclaimer">按构建时的代码记录显示。可选服务需要单独运行。比对版本时，请核对提交号，草稿仍保存在本机。</p></section>'
 }
 function button(){return btn('teamVersion',icon('history',16)+'<span>'+(info.revision?'r'+info.revision:'版本')+(info.dirty?' *':'')+'</span>','history teamButton','','版本与开发进度')}
 function teamVersion(){
  modal('版本与开发进度','<div class="details">'+panel()+
   '<p><a class="teamLink" href="https://github.com/1764305279/ThinkBeyond/releases/latest" target="_blank" rel="noopener noreferrer">查看最新发布 ↗</a></p></div>')
 }
 return {button,panel,actions:{teamVersion}}
})()
