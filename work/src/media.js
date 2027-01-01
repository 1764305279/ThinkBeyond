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
 const durationMs=m.frames===1?650:Math.min(3000,Math.round(1000*m.frames/m.fps))
 return {style:m.id,name:m.name,group:m.pack,tags:m.tags,media:m,
  layer:{id:m.id,version:1,preset:'sprite',delayMs:0,
   params:{asset:m.id,frames:m.frames,radiusPx:96,durationMs}}}
}
