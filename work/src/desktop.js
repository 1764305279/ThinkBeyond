// The standalone browser page, shared games and hosted editor stay independent
// of the native picker. Only a packaged, local editor gets file actions.
// Preserve visual settings from compatible desktop projects when saving their history.
const designOptions={
 skin:{glass:'柔光',pixel:'像素',clean:'简约'},
 tone:{mint:'薄荷绿',blue:'天蓝',lilac:'丁香紫',peach:'珊瑚橙',gold:'日光黄'},
 dock:{tr:'右上',tl:'左上',br:'右下',bl:'左下'},
 align:{center:'居中',left:'靠左',right:'靠右'},
 loader:{beam:'流光',dots:'跳动方块',off:'关闭动画'},
 display:{fill:'界面内全屏',inline:'嵌入页面'}
}
const designDefaults={skin:'glass',tone:'mint',dock:'tr',align:'center',loader:'beam',display:'fill'}
function gameDesign(value){
 const design={}
 for(const [key,choices] of Object.entries(designOptions)){
  const v=value?.[key]
  design[key]=typeof v==='string'&&Object.hasOwn(choices,v)?v:designDefaults[key]
 }
 return design
}
const projectFiles=(()=>{
 const native=!gift&&!document.documentElement.hasAttribute('data-service')&&window.__TAURI__?.core
 if(!native?.invoke)return {tools:()=>'',actions:{}}
 let busy=false
 function tools(studio=false){
  const open=btn('openProject',icon('folder',17)+'<span>打开工程</span>','history openFile','','打开工程 (Ctrl+O)')
  if(!studio)return open
  return open+btn('saveProject',icon('download',17)+'<span>保存工程</span>','history saveFile','','保存工程 (Ctrl+S)')
 }
 async function choose(action){
  if(busy||$('dialog[open]'))return
  busy=true
  game?.blur()
  try{await action()}
  catch(err){toast(typeof err==='string'?err:'工程操作失败，原有草稿已保留。')}
  finally{busy=false}
 }
 function saveProject(){
  if(screen!=='studio')return toast('请先进入要保存的创作台。')
  return choose(async()=>{
   const p=project()
   const data=JSON.stringify({
    format:'ThinkBeyond',version:1,title:p.title,
    line:p.line.map(({id,title,author,v})=>({id,title,author,v})),
    versions:p.versions.map(v=>v.cfg),
    designs:p.versions.map(v=>gameDesign(v.ui)),
    effects:p.versions.some(v=>v.effects!==undefined)?p.versions.map(v=>v.effects??null):undefined
   })
   if(await native.invoke('save_project',{data}))toast('已保存工程文件，包含全部草稿版本和来源署名。')
  })
 }
 function openProject(){
  return choose(async()=>{
   const file=await native.invoke('open_project')
   if(!file)return
   // The Rust reader checks the entire document before any draft is created.
   const versions=file.versions.map((cfg,i)=>({
    cfg,ui:gameDesign(file.designs?.[i]),q:'从工程文件恢复 v'+(file.versions.length-i),note:explain(cfg),
    ...(file.effects?.[i]?{effects:copy(file.effects[i])}:{})
   }))
   const p={id:uid(),title:file.title,avatar:0,line:file.line,versions}
   db.projects.unshift(p)
   save()
   go('studio',p.id)
   toast(volatile?'工程仅在本次会话打开，请另存文件保留修改。':'工程已作为独立草稿打开，原文件保持不变。')
  })
 }
 document.addEventListener('keydown',event=>{
  if(!event.ctrlKey||event.shiftKey||event.altKey||event.isComposing)return
  const key=event.key.toLowerCase()
  if(key!=='o'&&key!=='s')return
  event.preventDefault()
  event.stopPropagation()
  if(!event.repeat)(key==='o'?openProject:saveProject)()
 },true)
 return {tools,actions:{openProject,saveProject},enabled:true}
})()
