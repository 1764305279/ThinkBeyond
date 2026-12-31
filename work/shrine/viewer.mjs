import {createViewport} from './gpu.mjs'
const $=id=>document.getElementById(id)
const canvas=$('world')
let timer
function notify(msg,ms=2200) {
  clearTimeout(timer)
  $('status').textContent=msg
  $('status').hidden=false
  if(ms) timer=setTimeout(()=>$('status').hidden=true,ms)
}
function bytes(id){return Uint8Array.from(atob($(id).textContent),s=>s.charCodeAt(0))}
function download(blob,name) {
  const a=document.createElement('a')
  a.href=URL.createObjectURL(blob);a.download=name;a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),15000)
}
async function main() {
  const stream=new Blob([bytes('asset')]).stream().pipeThrough(new DecompressionStream('gzip'))
  const gpu=await createViewport(canvas,bytes('engine'),new Uint8Array(await new Response(stream).arrayBuffer()))
  let dark=false,grid=false,zoom=false,night=0,last=0
  const initial={...gpu.get(),aperture:1.8,scale:38}
  const presets=[
    ['全景',initial],
    ['参道',{...initial,target:[-2.8,2.25,3.9],yaw:4,pitch:6,radius:15,focus:11,lens:34,scale:5}],
    ['镜池',{...initial,target:[2.5,1.9,2.3],yaw:29,pitch:9,radius:16,focus:16,lens:32,scale:5}],
    ['比翼',{...initial,target:[-2.6,4.8,-4.7],yaw:65,pitch:29,radius:24,focus:24,lens:48,scale:10}]
  ]
  const controls=[]
  const setActive=label=>{for(const b of $('presets').children)b.classList.toggle('active',label===b.textContent)}
  function sync(c,label) {
    if(!c) return false
    setActive(label)
    for(const {key,range,value,unit,dp} of controls) {
      range.value=c[key]
      value.textContent=c[key].toFixed(dp)+unit
    }
    $('readout').textContent=c.lens.toFixed(0)+' mm　 ƒ/'+c.aperture.toFixed(1)+'　 '+c.focus.toFixed(2)+' m　 '+(c.ev>=0?'+':'')+c.ev.toFixed(1)+' EV'
    return true
  }
  for(const [key,text,min,max,step,unit,section='lens'] of [
    ['lens','焦距',14,200,1,' mm'],['aperture','光圈',.7,22,.1,' ƒ'],['focus','焦点',.25,220,.01,' m'],
    ['scale','微缩',1,64,1,' ×'],['ev','曝光',-4,4,.1,' EV'],
    ['tilt','俯仰倾斜',-75,75,.5,'°','shift'],['swing','左右摇摆',-75,75,.5,'°','shift'],
    ['shiftX','水平移轴',-12,12,.1,' mm','shift'],['shiftY','垂直移轴',-12,12,.1,' mm','shift'],
    ['roll','横滚',-90,90,.5,'°','shift']
  ]) {
    const label=document.createElement('label'),range=document.createElement('input'),value=document.createElement('output')
    Object.assign(range,{type:'range',min,max,step,id:key})
    range.oninput=()=>sync(gpu.set({...gpu.get(),[key]:range.valueAsNumber}))
    label.append(text,range,value); $(section).append(label)
    controls.push({key,range,value,unit,dp:step===1?0:step===.01?2:1})
  }
  for(const [label,c] of presets) {
    const button=document.createElement('button')
    button.textContent=label; button.onclick=()=>sync(gpu.set(c),label)
    $('presets').append(button)
  }
  $('reset').onclick=()=>sync(gpu.set(initial),'全景')
  $('panel').onclick=()=>{
    $('settings').hidden=!$('settings').hidden
    $('panel').setAttribute('aria-expanded',String(!$('settings').hidden))
  }
  $('close').onclick=()=>$('panel').click()
  function toggle(id,fn) {
    const b=$(id)
    b.onclick=()=>{
      const on=b.getAttribute('aria-pressed')!=='true'
      b.setAttribute('aria-pressed',String(on));fn(on)
    }
  }
  toggle('grid',on=>{grid=on;if(on)notify('青色网格为焦平面，绿色标出合焦表面')})
  toggle('zoom',on=>{zoom=on})
  toggle('night',on=>{dark=on;$('night').textContent=dark?'天明':'入夜'})
  $('clean').onclick=()=>{$('clean').textContent=document.body.classList.toggle('clean')?'返回':'净屏'}
  $('capture').onclick=()=>{
    gpu.render(performance.now()/1000,night,false)
    canvas.toBlob(b=>b&&download(b,'ThinkBeyond-Shrine-'+Date.now()+'.png'))
  }
  window.addEventListener('keydown',e=>{
    if(e.target.tagName==='INPUT') return
    if(e.key.toLowerCase()==='h'||(e.key==='Escape'&&document.body.classList.contains('clean'))) $('clean').click()
    else if(e.key==='Escape'&&!$('settings').hidden) $('close').click()
  })
  const touches=new Map()
  let moved=false,start,mark
  const distance=()=>{const [a,b]=touches.values();return Math.hypot(a.x-b.x,a.y-b.y)}
  canvas.oncontextmenu=e=>e.preventDefault()
  canvas.onwheel=e=>{e.preventDefault();sync(gpu.dolly(Math.exp(Math.max(-1,Math.min(1,e.deltaY*.001)))))}
  canvas.onpointerdown=e=>{
    canvas.setPointerCapture(e.pointerId)
    touches.set(e.pointerId,e)
    moved=touches.size>1
    start=e
  }
  canvas.onpointermove=e=>{
    const prev=touches.get(e.pointerId)
    if(!prev) return
    if(!moved&&Math.hypot(e.x-start.x,e.y-start.y)<4)return
    moved=true
    const dx=(e.x-prev.x)/canvas.clientWidth,dy=(e.y-prev.y)/canvas.clientHeight
    const old=touches.size===2?distance():0
    touches.set(e.pointerId,e)
    if(old) {
      gpu.pan(dx*.5,dy*.5)
      sync(gpu.dolly(old/Math.max(1,distance())))
    } else sync((e.buttons!==1||e.shiftKey?gpu.pan:gpu.orbit)(dx,dy))
  }
  canvas.onlostpointercapture=canvas.onpointercancel=e=>touches.delete(e.pointerId)
  canvas.onpointerup=e=>{
    if(!touches.delete(e.pointerId)||moved||e.button!==0) return
    const hit=gpu.focus(2*e.x/canvas.clientWidth-1,1-2*e.y/canvas.clientHeight,zoom)
    if(!sync(hit)) return notify('未命中可合焦的表面')
    const r=$('reticle')
    r.hidden=false; r.style.left=zoom?'50%':e.x+'px'; r.style.top=zoom?'50%':e.y+'px'
    clearTimeout(mark);mark=setTimeout(()=>r.hidden=true,700)
  }
  const key='thinkbeyond.camera.shrine.v1'
  let slots=[]
  try{
    const saved=JSON.parse(localStorage.getItem(key))
    if(Array.isArray(saved)) slots=saved.filter(s=>typeof s?.name==='string'&&s.camera).slice(0,24)
  }catch{}
  function save() {
    try{localStorage.setItem(key,JSON.stringify(slots))}
    catch{notify('存储不可用，请导出机位文件')}
    list()
  }
  function list() {
    $('slots').replaceChildren()
    for(const slot of slots) {
      const row=document.createElement('div'),load=document.createElement('button'),del=document.createElement('button')
      row.className='row';load.textContent=slot.name;del.textContent='删除'
      load.onclick=()=>{if(!sync(gpu.set(slot.camera)))notify('机位无效')}
      del.onclick=()=>{slots=slots.filter(s=>s!==slot);save()}
      row.append(load,del);$('slots').append(row)
    }
  }
  $('save').onclick=()=>{
    if(slots.length>=24) return notify('已保存 24 个机位，请先删除旧机位')
    slots.push({name:$('name').value.trim()||'机位 '+(slots.length+1),camera:gpu.get()})
    $('name').value='';save()
  }
  $('export').onclick=()=>download(new Blob([JSON.stringify({version:1,camera:gpu.get()})],{type:'application/json'}),'ThinkBeyond-Camera.json')
  $('import').onclick=()=>$('file').click()
  $('file').onchange=async()=>{
    const file=$('file').files[0];$('file').value=''
    if(!file)return
    try{
      if(file.size>4096)throw Error()
      const data=JSON.parse(await file.text())
      if(data.version!==1||!sync(gpu.set(data.camera)))throw Error()
    }catch{notify('机位格式或参数无效')}
  }
  list()
  $('reset').click()
  function resize() {
    const ratio=Math.min(devicePixelRatio,2048/innerWidth,1728/innerHeight,Math.sqrt(2457600/(innerWidth*innerHeight)))
    canvas.width=Math.max(1,Math.round(innerWidth*ratio))
    canvas.height=Math.max(1,Math.round(innerHeight*ratio))
  }
  resize()
  window.addEventListener('resize',resize)
  let request
  function render(t) {
    const dt=Math.min(.1,(t-last)/1000);last=t
    night=dark?Math.min(1,night+dt):Math.max(0,night-dt)
    gpu.render(t/1000,night,grid)
    request=requestAnimationFrame(render)
  }
  render(performance.now())
  document.body.dataset.ready='true'
  notify('拖动环绕 · 滚轮推拉 · 点选对焦',3200)
  window.addEventListener('pagehide',e=>{if(!e.persisted){cancelAnimationFrame(request);gpu.dispose()}})
}
main().catch(e=>{console.error(e);notify(e.message,0)})
