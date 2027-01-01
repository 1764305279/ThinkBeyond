// Only the authoring tool needs the synthesizer. The GLBs contain standard glTF PBR maps.
import * as T from 'three'
import sharp from 'sharp'
import {execFileSync} from 'node:child_process'
import {resolve, join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {mkdir, readdir} from 'node:fs/promises'
import assert from 'node:assert/strict'

const root=fileURLToPath(new URL('../../',import.meta.url))
const width=128
const raw={width,height:width,channels:4}

// GLTFExporter and GLTFLoader expect browser image APIs even for raw DataTextures.
// This Node adapter only supports the lossless, unscaled RGBA path used below.
export function installImageIO(){
  // Keep PNG bufferViews in submission order so identical builds have identical hashes.
  let encoding=Promise.resolve()
  globalThis.self=globalThis
  globalThis.ImageData=class {
    constructor(data,w,h){this.data=data;this.width=w;this.height=h}
  }
  globalThis.OffscreenCanvas=class {
    getContext(){
      return {putImageData:image=>{
        assert.equal(image.width,width)
        assert.equal(image.height,width)
        this.pixels=image.data
      }}
    }
    convertToBlob({type}){
      assert.equal(type,'image/png')
      encoding=encoding.then(async()=>new Blob([await sharp(this.pixels,{raw}).png().toBuffer()],{type}))
      return encoding
    }
  }
  globalThis.createImageBitmap=async blob=>{
    const {data,info}=await sharp(Buffer.from(await blob.arrayBuffer())).ensureAlpha().raw()
      .toBuffer({resolveWithObject:true})
    return {data,width:info.width,height:info.height}
  }
}

export const recipes=[
  {version:3,preset:'cobblestone_floor_01',label:'青石小径',span:3,tint:0xb2c9d7},
  {version:4,preset:'forest_ground_04',label:'林间落叶',span:3,tint:0xd1dbbe},
  {version:5,preset:'coast_sand_01',label:'海岸细沙',span:4,tint:0xa9b4c0}
]

export function synthCompiler(dir){
  const target=join(root,'target','mapsynth')
  execFileSync('cargo',['build','--release','--locked','--bin','mapsynth','--manifest-path',
    resolve(dir,'Cargo.toml'),'--target-dir',target],{stdio:'inherit'})
  return join(target,'release',process.platform==='win32'?'mapsynth.exe':'mapsynth')
}

export async function grow(binary,recipe){
  const {preset}=recipe
  const out=join(root,'target','mapsynth','tiles',preset)
  await mkdir(out,{recursive:true})
  execFileSync(binary,['preset',preset,'--size','256','--out',out],{stdio:'inherit'})
  const files=await readdir(out)
  async function channel(suffix){
    const found=files.filter(name=>name.endsWith('_'+suffix+'_256.png'))
    assert.equal(found.length,1,'Missing or ambiguous MapSynth map: '+suffix)
    const img=sharp(join(out,found[0]),{limitInputPixels:256*256})
    const meta=await img.metadata()
    assert.ok(meta.width===256&&meta.height===256&&meta.format==='png')
    return img.resize(width,width,{kernel:'linear'}).toColourspace('srgb').ensureAlpha().raw().toBuffer()
  }
  const [color,normal,rough,height]=await Promise.all(['diff','nor_gl','rough','disp'].map(channel))
  const orm=Buffer.alloc(color.length,255)
  for(let i=0;i<color.length;i+=4){
    // Shallow cavities darken the material. Height never changes collision geometry.
    orm[i]=Math.round(172+83*height[i]/255)
    orm[i+1]=rough[i]
    orm[i+2]=0
  }
  return {...recipe,color,normal,orm}
}

// Repeatable control material for source-only builds, also exercises all channels in CI.
export function glaze(){
  const color=Buffer.alloc(width*width*4,255),normal=Buffer.from(color),orm=Buffer.from(color)
  for(let y=0;y<width;y++)for(let x=0;x<width;x++){
    const i=(x+y*width)*4
    const u=x%64-31.5,v=y%64-31.5
    const d=Math.max(Math.abs(u),Math.abs(v)),r=Math.abs(u)+Math.abs(v)
    const seam=d>30,edge=d>28
    const stripe=Math.abs(r-32)<1||Math.abs(r-27)<1||Math.abs(r-6)<1
    const base=seam?[25,49,64]:stripe?[89,159,161]:r<6?[167,162,102]:
      (x<64)===(y<64)?[51,109,131]:[45,97,119]
    color.set(base,i)
    normal.set([128+(edge&&Math.abs(u)===d?Math.sign(u)*52:0),
      128-(edge&&Math.abs(v)===d?Math.sign(v)*52:0),edge?244:255],i)
    orm.set([seam?180:255,stripe?66:165,0],i)
  }
  return {version:2,label:'菱花釉砖',span:2,tint:0xe1eef5,color,normal,orm}
}

export function paving(tile){
  const geo=new T.PlaneGeometry(12,8).rotateX(-Math.PI/2).toNonIndexed()
  const {position,uv}=geo.attributes
  for(let i=0;i<uv.count;i++)uv.setXY(i,(position.getX(i)+6)/tile.span,(position.getZ(i)+4)/tile.span)
  const texture=pixels=>{
    const map=new T.DataTexture(new Uint8Array(pixels),width,width)
    map.wrapS=map.wrapT=T.RepeatWrapping
    map.magFilter=map.minFilter=T.LinearFilter
    return map
  }
  const map=texture(tile.color),normalMap=texture(tile.normal),orm=texture(tile.orm)
  map.colorSpace=T.SRGBColorSpace
  const mat=new T.MeshStandardMaterial({color:tile.tint,metalness:0,roughness:0.96,map,normalMap,
    roughnessMap:orm,metalnessMap:orm,aoMap:orm})
  mat.name='paving'
  const mesh=new T.Mesh(geo,mat)
  mesh.name='floor-paving'
  return mesh
}

export function verifyMaps(mat,original){
  for(const key of ['map','normalMap','roughnessMap','metalnessMap','aoMap']){
    const tex=mat[key]
    assert.equal(tex.image.width,width)
    assert.equal(tex.image.height,width)
    assert.equal(tex.wrapS,T.RepeatWrapping)
    assert.equal(tex.wrapT,T.RepeatWrapping)
    assert.equal(tex.flipY,false)
    assert.deepEqual(new Uint8Array(tex.image.data),original[key].image.data)
  }
}
