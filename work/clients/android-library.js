// Android stores only validated, public snapshots. History and favorites share one
// atomic write so a failed save cannot evict a working release or strand a pointer.
const phoneLibrary=(()=>{
 const key='thinkbeyond.android.library.1'
 const limits={favorites:50,recent:20}
 const empty=()=>({records:[],favorites:[],recent:[]})
 const normalize=release=>decodeRelease(JSON.stringify({format:'ThinkBeyondRelease',version:1,release}))
 let data=empty(),warning='',readOnly=false
 function retainListed(next){
  const keep=new Set([...next.favorites,...next.recent])
  next.records=next.records.filter(r=>keep.has(r.id))
 }
 function load(){
  let raw
  try{
   const text=localStorage.getItem(key)
   if(text===null)return
   raw=JSON.parse(text)
   if(!Array.isArray(raw?.records))throw Error()
  }catch{
   readOnly=true
   warning='暂时无法读取本机收藏和记录，已保留原数据。仍可打开作品游玩。'
   return
  }
  const seen=new Set()
  const skipped=()=>{warning='已跳过损坏的记录，其他作品仍可打开。'}
  for(const record of raw.records){
   try{
    const r=normalize(record)
    if(seen.has(r.id)){skipped();continue}
    seen.add(r.id)
    data.records.push(r)
   }catch{skipped()}
  }
  for(const name of Object.keys(limits)){
   if(!Array.isArray(raw[name])){
    readOnly=true
    continue
   }
   for(const id of raw[name]){
    if(!seen.has(id)){skipped();continue}
    if(!data[name].includes(id))data[name].push(id)
    if(data[name].length>=limits[name])break
   }
  }
  if(readOnly)warning='部分列表损坏，收藏和最近游玩暂时只读。已保留原数据，仍可打开其他作品。'
  retainListed(data)
 }
 load()
 const find=id=>data.records.find(r=>r.id===id)
 // Play counts can change without changing the version's content.
 const identity=({plays,forks,...snapshot})=>JSON.stringify(snapshot)
 const matches=r=>find(r.id)&&identity(find(r.id))===identity(normalize(r))
 const favorite=r=>data.favorites.includes(r.id)&&matches(r)
 function save(next){
  if(readOnly)return toast(warning)
  retainListed(next)
  try{localStorage.setItem(key,JSON.stringify(next))}
  catch{return toast('无法保存，请检查手机存储空间。原记录已保留。')}
  data=next
  return true
 }
 function update(r,name){
  if(readOnly)return toast(warning)
  const prior=find(r.id)
  if(prior&&!matches(r))return toast('本机已有同号的不同作品，原版本已保留。')
  const ids=data[name].filter(id=>id!==r.id)
  if(name==='recent'||!favorite(r))ids.unshift(r.id)
  if(name==='favorites'&&ids.length>limits.favorites)return toast('已收藏 50 个版本，请先取消部分收藏。')
  const records=prior?data.records:[...data.records,normalize(r)]
  return save({...data,records,[name]:ids.slice(0,limits[name])})
 }
 return {
  list:name=>name==='discover'?seeds:data[name].map(find),
  warning:()=>warning,
  favorite,toggle:r=>update(r,'favorites'),started:r=>update(r,'recent'),
  clear:()=>save({...data,recent:[]})
 }
})()
