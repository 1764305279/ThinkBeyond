const $=s=>document.querySelector(s)
const $$=s=>[...document.querySelectorAll(s)]
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const pathData={
  pen:'M14 5l5 5M4 20l5-1L21 7a2 2 0 0 0 0-3l-1-1a2 2 0 0 0-3 0L5 15Z',
  star:'M11 3c1 6 2 8 8 9-6 1-7 3-8 9-1-6-2-8-8-9 6-1 7-3 8-9ZM19 2v5m-2.5-2.5h5',
  dice:'M8 3h8q5 0 5 5v8q0 5-5 5H8q-5 0-5-5V8q0-5 5-5Zm-.6 4.4h.2m4.3 4.6h.2m4.3 4.6h.2M7.4 16.6h.2m8.8-9.2h.2',
  down:'M6 9l6 6 6-6', back:'M20 12H4m7-7-7 7 7 7', arrow:'M4 12h16m-7-7 7 7-7 7',up:'M12 20V4m-7 7 7-7 7 7', right:'M9 5l7 7-7 7',close:'M5 5l14 14M5 19 19 5',plus:'M12 4v16M4 12h16',
  clock:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 7v5l3 2',
  history:'M3 10a9 9 0 1 1 1 7M3 4v6h6m3-3v5l3 2',
  undo:'M5 5v6h6M5 11Q13 3 19 10q5 9-9 9',
  play:'M7 4.4 20 12 7 19.6Z', pause:'M8 5v14M16 5v14',
  game:'M8 6h8c3 0 4 2 5 6l1 5c.5 4-3 4-5 1l-2-2H9l-2 2c-2 3-5.5 3-5-1l1-5c1-4 2-6 5-6ZM6 11h4M8 9v4m7-1h.1M18 10h.1',
  branch:'M7 7v10m0-3c0-5 10 0 10-7M9.5 4.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0ZM9.5 19.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0ZM19.5 4.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z',
  publish:'M12 15V3m-5 5 5-5 5 5M4 14v4q0 3 3 3h10q3 0 3-3v-4',
  download:'M12 3v12m-5-5 5 5 5-5M4 15v3q0 3 3 3h10q3 0 3-3v-3',
  settings:'M9 4l.6-2h4.8l.6 2 2 1.2 2-.4 2.4 4.1-1.4 1.6v3l1.4 1.6-2.4 4.1-2-.4-2 1.2-.6 2H9.6L9 20l-2-1.2-2 .4-2.4-4.1L4 13.5v-3L2.6 8.9 5 4.8l2 .4L9 4ZM15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0Z',
  sound:'M3 9h4l5-4v14l-5-4H3ZM16 8q4 4 0 8m3-11q6 7 0 14',
  palette:'M12 3a9 9 0 1 0 0 18c3 0 0-5 3-5h2a4 4 0 0 0 4-4 9 9 0 0 0-9-9ZM7 12v.2m2-4v.2m5-1v.2m3 3v.2',
  full:'M3 9V4h5M16 4h5v5M3 15v5h5M16 20h5v-5',
  check:'M4 13l5 5L20 6',
  help:'M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0ZM9 9c0-4 7-4 6 0-.2 2-3 2-3 4m0 4v.2',
  sliders:'M4 7h9m4 0h3M4 17h3m4 0h9M17 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM11 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
  folder:'M3 7q0-3 3-3h4l3 3h5q3 0 3 3v7q0 3-3 3H6q-3 0-3-3Z',
  search:'M18 10.5A7.5 7.5 0 1 1 3 10.5a7.5 7.5 0 1 1 15 0ZM16 16l5 5',
  lock:'M7 10V7a5 5 0 0 1 10 0v3M6 10h12q2 0 2 2v7q0 2-2 2H6q-2 0-2-2v-7q0-2 2-2ZM12 14v3',
  monitor:'M5 4h14q2 0 2 2v9q0 2-2 2H5q-2 0-2-2V6q0-2 2-2Zm7 13v3m-4 0h8',
  cloud:'M7 18a5 5 0 0 1-1-10 6 6 0 0 1 12 1 4.5 4.5 0 0 1 0 9ZM9 12l2 2 4-4',
  idea:'M9 17v-1C9 14 5 13 5 9a7 7 0 1 1 14 0c0 4-4 5-4 7v1Zm1 4h4',
  reset:'M3 10a9 9 0 1 1 1 7M3 4v6h6', heart:'M12 21 4 13C-2 6 6 0 12 6c6-6 14 0 8 7Z',
  tag:'M3 4v8l9 9 9-9-9-9H4ZM8 8h.01'
}
const icon=(key,size=18)=>`<svg aria-hidden="true" class="ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="${key==='play'?'currentColor':'none'}" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="${key==='dice'?2.5:1.8}"><path d="${pathData[key]}"/></svg>`
const mark=`<img alt="" class="mark" src="${$('#appIcon').href}">`
const avatar=(color=0)=>`<svg viewBox="0 0 16 16" aria-hidden="true" class="avatar" style="background:${['#939ef7','#f2b781','#cfa3dc','#69c4c1','#9cba79'][color]}"><path fill="#28233f" d="M3 8V4h2v1h2V4h3v1h2V4h2v8h-2v2H5v-2H3Z"/><path fill="#fff1db" d="M4 8h3V7h3v1h3v4h-2v1H6v-1H4z"/><path fill="#252540" d="M6 9h1v2H6zm4 0h1v2h-1z"/><path fill="#ee8868" d="M7 11h3v1H7z"/></svg>`
const opt=(value,label,current)=>`<option value="${value}" ${String(value)===String(current)?'selected':''}>${label}</option>`
const themes={sky:'云海',neon:'霓虹',wood:'森林',sea:'深海'}
const modes={collect:'飞行收集',avoid:'极限躲避',tap:'点选寻宝'}
const modeName=c=>isScene(c)?'互动场景':modes[c.mode]
const items={star:'星星',gem:'宝石',light:'萤火虫',mail:'信封'}
const names={sky:'云端信使',neon:'霓虹疾驰',wood:'萤火小径',sea:'深蓝回声'}
const speeds=['','舒缓','标准','快速']
const defaults=weft.defaults()
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8)
const copy=o=>JSON.parse(JSON.stringify(o))
const desc=c=>isScene(c)?sceneDescription(c):c.mode==='avoid'?`躲开红色尖刺，坚持 ${c.time} 秒`:`${c.time} 秒内${c.mode==='tap'?'点亮':'收集'} ${c.target} ${c.item==='light'?'只':c.item==='mail'?'封':'颗'}${items[c.item]}`
const guide=c=>isScene(c)?'点击光圈中的目标，达标后点击终点':c.mode==='tap'?'点击发光的目标，避开红色尖刺':'拖动或按方向键移动，避开红色尖刺'
function validate(c){
 return weft.validate(c)
}
