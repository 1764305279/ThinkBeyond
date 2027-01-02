// The local key is the only asset reference in projects. Never load a URL from a draft.
const mediaKinds={vfx:'图集特效',sprites:'2D 动作',motions:'3D 动作'}
let mediaIndex
function mediaEntries(){
 if(!mediaIndex){
  const entries=JSON.parse(document.getElementById('mediaLibrary').textContent)
  mediaIndex=new Map(entries.map(m=>[m.id,m]))
 }
 return mediaIndex
}
function spatialDefaults(cfg){
 const template=weft.decode3d(sceneExit(cfg).kind==='boat'?'3D 灯塔救援':'3D 密室')
 if(template.error)throw new Error(template.error)
 return template.cfg.fx3d
}
function spatialMedia(cfg){
 if(!isSpatial(cfg)||!cfg.fx3d)return []
 const {interact,unlock}=cfg.fx3d
 return [...new Set([interact,unlock].filter(Boolean).map(fx=>fx.asset))].map(id=>{
  const entry=mediaEntries().get(id)
  if(entry?.kind!=='vfx')throw new Error('缺少三维特效图集，请在完整版素材库重新选择。')
  return entry
 })
}
// A retry must decode the bundled source again. A late failure must not
// remove a newer image cached for the same ID by another preview.
function discardSpatialImage(id,image){
 if(mediaImages.get(id)===image)mediaImages.delete(id)
}
// Decode only selected sheets, before starting the clock. The game owns the
// resulting pixels for restarts. No frame timing or placement is done here.
async function decodeSpatialEffects(cfg){
 return Promise.all(spatialMedia(cfg).map(async entry=>{
  const image=mediaImage(entry)
  try{
   await image.decode()
   const width=image.naturalWidth,height=image.naturalHeight
   if(!width||!height||width*height*4>5*1024*1024)throw new Error('三维特效图集尺寸无效。')
   const canvas=document.createElement('canvas')
   canvas.width=width;canvas.height=height
   const ctx=canvas.getContext('2d')
   ctx.drawImage(image,0,0)
   return {id:entry.id,image,width,rgba:ctx.getImageData(0,0,width,height).data}
  }catch(err){
   discardSpatialImage(entry.id,image)
   throw err
  }
 }))
}
function installSpatialEffects(session,sheets){
 session.setReducedMotion(matchMedia('(prefers-reduced-motion: reduce)').matches)
 for(const {id,image,width,rgba} of sheets){
  try{session.installEffect(id,width,rgba)}
  catch(err){
   discardSpatialImage(id,image)
   throw err
  }
 }
}
async function loadSpatialEffects(session,cfg){
 installSpatialEffects(session,await decodeSpatialEffects(cfg))
}
function mediaSelection(effects){
 const selected=new Map()
 for(const key of ['pickup','damage','win','loss']){
  for(const layer of effects?.[key]||[]){
   if(layer.preset!=='sprite')continue
   const {asset,frames}=layer.params
   const entry=mediaEntries().get(asset)
   if(!entry||entry.frames!==frames)throw new Error('缺少匹配的图集，请在完整版素材库重新选择。')
   selected.set(asset,entry)
  }
 }
 return [...selected.values()]
}
// Bound decoded image references when paging through large collections.
const mediaImages=new Map()
function mediaImage(entry){
 let image=mediaImages.get(entry.id)
 if(!image){
  image=new Image()
  image.src=entry.src
  if(mediaImages.size>=64)mediaImages.delete(mediaImages.keys().next().value)
 }else mediaImages.delete(entry.id)
 mediaImages.set(entry.id,image)
 return image
}
function drawSprite(x,{asset,center,radius,frame,alpha}){
 const entry=mediaEntries().get(asset)
 if(!entry||frame>=entry.frames)return
 const image=mediaImage(entry)
 if(!image.naturalWidth)return
 const size=image.naturalWidth/entry.cols
 x.globalAlpha=alpha
 x.drawImage(image,frame%entry.cols*size,Math.floor(frame/entry.cols)*size,size,size,
  center.x-radius,center.y-radius,radius*2,radius*2)
}
function mediaItem(m){
 const pose=m.frames===1||m.pose===true
 const durationMs=pose?650:Math.min(3000,Math.round(1000*m.frames/m.fps))
 // The catalog labels use “角色 · 动作” in 3D and “角色·动作” in 2D.
 const actor=m.kind==='vfx'?'':m.name.split('·',1)[0].trim()
 return {style:m.id,name:m.name,group:m.pack,tags:m.tags,media:m,actor,pose,
  layer:{id:m.id,version:1,preset:'sprite',delayMs:0,
   params:{asset:m.id,frames:m.frames,radiusPx:96,durationMs}}}
}
