'use strict'
// Repaint the catalog covers using the same illustrations as the game.
// This optional art workflow is separate from the offline build and runtime.
const fs=require('node:fs')
const path=require('node:path')
const sharp=require('sharp')
const launchBrowser=require('./browser.cjs')

async function paint({mode,background}){
  const image=new Image()
  image.src=background
  await image.decode()
  const canvas=document.createElement('canvas')
  canvas.width=1440
  canvas.height=810
  const x=canvas.getContext('2d')
  x.scale(1.5,1.5)
  x.lineCap='round'
  x.lineJoin='round'
  if(mode==='fish'){
    paintReef(x,'sea')
    reefIllustrations(x).cover()
    return canvas.toDataURL('image/png').split(',')[1]
  }
  const scale=Math.max(960/image.width,540/image.height)
  const w=image.width*scale,h=image.height*scale
  x.drawImage(image,(960-w)/2,(540-h)/2,w,h)
  const board={}
  const {snake,bricks,memory,mole,local,sparkle,oval,path,gradient}=arcadeArt(x,board)
  const tint={snake:'#002d2f',bricks:'#190a3e',mole:'#712f21',memory:'#002453'}[mode]
  const glow={snake:'#d2ff59',bricks:'#fc3ac0',mole:'#ffda61',memory:'#40fafd'}[mode]
  const shade=x.createRadialGradient(480,255,65,480,255,590)
  shade.addColorStop(0,glow+'63')
  shade.addColorStop(.64,tint+'42')
  shade.addColorStop(1,tint+'d9')
  x.fillStyle=shade;x.fillRect(0,0,960,540)
  function place(a,b,angle,size,fn){
    local(a,b,()=>{x.rotate(angle);x.scale(size,size);fn()})
  }
  function halo(a,b,r,color){
    const light=x.createRadialGradient(a,b,0,a,b,r)
    light.addColorStop(0,color);light.addColorStop(1,color.slice(0,7)+'00')
    oval(a,b,r,r,light)
  }
  function burst(a,b,count){
    for(let i=0;i<count;i++){
      place(a,b,i*Math.PI*2/count,1,()=>{
        path('M0 0L780 -38V47Z',gradient(-50,100,'#fffed402','#fffed428'))
      })
    }
  }
  function shadow(){
    x.shadowColor=tint+'bd';x.shadowBlur=24;x.shadowOffsetY=13
  }
  function star(a,b,scale){
    halo(a,b,150*scale,'#ffdb53ed')
    place(a,b,.16,scale,()=>{
      path('M0-85L26-29L86-21L41 19L51 78L0 50L-53 78L-42 19L-86-21L-27-29Z',gradient(-70,155,'#fffdeb','#ffda37','#ff8a2f'),'#fff6b1',7)
      path('M-4-59L-17-17L-57-13L-14-6Z','#fff')
    })
  }
  if(mode==='snake'){
    burst(507,262,22)
    halo(375,276,300,'#67f990c2')
    board.direction=[1,0]
    board.food=[]
    board.body=[{x:0,y:0},{x:-37,y:17},{x:-73,y:17},{x:-97,y:-10},{x:-128,y:-25},{x:-158,y:-6},{x:-183,y:20}]
    place(508,267,-.24,5.1,()=>{shadow();snake()})
    star(786,196,.98)
    star(723,415,.34)
    star(160,176,.4)
  }else if(mode==='memory'){
    burst(492,240,20)
    halo(490,240,370,'#039affcd')
    for(const [a,b,angle,face] of [[260,293,-.34,0],[700,293,.34,0],[480,219,0,null]]){
      board.cards=[{x:0,y:0,face}]
      place(a,b,angle,1.94,()=>{shadow();memory()})
    }
    for(const [a,b,r] of [[103,171,30],[159,116,14],[867,354,25],[785,100,21],[83,418,15],[562,446,31]]){
      oval(a,b,r,r,'#56cfff38','#c4f7ffb8',4)
      oval(a-r*.35,b-r*.39,r*.28,r*.18,'#fff')
    }
  }else if(mode==='mole'){
    burst(485,267,21)
    halo(476,292,330,'#ffdd4edb')
    for(const [a,b,angle,size] of [[148,327,-.14,1.64],[820,267,.2,1.4],[480,247,-.08,3.46]]){
      board.holes=[{open:true,x:0,y:0}];board.remaining=board.period=1
      place(a,b,angle,size,()=>{
        // Crop the in-game countdown bar from the poster illustration.
        x.beginPath();x.rect(-120,-82,240,140);x.clip();mole()
      })
    }
    for(const [a,b,r] of [[85,220,10],[235,136,15],[711,133,20],[57,423,14],[785,405,10]]){
      place(a,b,.4,1,()=>{
        for(let i=0;i<6;i++)place(0,0,i*Math.PI/3,1,()=>oval(0,r,r*.56,r,'#fff9ce'))
        oval(0,0,r*.72,r*.72,'#ffb82d')
      })
    }
  }else if(mode==='bricks'){
    burst(528,229,25)
    board.wall=[]
    for(let i=-3;i<=3;i++)for(let j=-2;j<=0;j++){
      if(j===0&&i===0)continue
      board.wall.push({x:i*88,y:j*33,row:j+2+(i===1?1:0)})
    }
    // Compose a diagonal wall, paddle and ball from the drawing primitives.
    board.paddle=-105;board.ball={x:0,y:0}
    place(508,221,-.12,1.55,()=>{
      path('M-120 144L-23-3L6 9L-83 156Z',gradient(-10,165,'#fff','#67fffac2','#ff91db00'))
      x.save();x.beginPath();x.rect(-340,-125,680,172);x.clip();bricks();x.restore()
      x.translate(0,-333)
      x.beginPath();x.rect(-250,463,300,46);x.clip();bricks()
    })
    halo(507,215,146,'#ffdc45')
    oval(507,215,47,47,'#fffde7','#ffb548',6)
    for(let i=0;i<19;i++){
      const angle=i*2.399,r=75+(i*17)%165
      place(508+Math.cos(angle)*r,214+Math.sin(angle)*r,angle,.65+(i%3)*.4,()=>{
        path('M0-8L17 0L-8 9Z',['#75fffa','#fff37b','#ff75db'][i%3],'#fff8',2)
      })
    }
  }
  for(const [a,b,r] of [[82,285,14],[264,386,23],[636,115,21],[844,179,11],[852,373,28],[325,103,13],[565,421,17],[184,206,13]])sparkle(a,b,r)
  return canvas.toDataURL('image/png').split(',')[1]
}

async function build(){
  const browser=await launchBrowser()
  try{
    const page=await browser.newPage()
    await page.context().setOffline(true)
    for(const file of ['arcade-art.js','fish-art.js','arcade.js']){
      await page.addScriptTag({path:path.join(__dirname,'src',file)})
    }
    const seeds=await page.evaluate(()=>arcadeSeeds)
    for(const {id,cfg} of seeds){
      if(process.argv[2] && cfg.mode!==process.argv[2])continue
      const scene=fs.readFileSync(path.join(__dirname,'art',cfg.theme+'.webp'))
      const data=await page.evaluate(paint,{mode:cfg.mode,background:'data:image/webp;base64,'+scene.toString('base64')})
      const out=path.join(__dirname,'art',id+'.webp')
      const info=await sharp(Buffer.from(data,'base64')).resize(960,540).webp({quality:90}).toFile(out)
      console.log(id,info.width,info.height,info.size)
    }
  }finally{await browser.close()}
}
build().catch(err=>{console.error(err.message.slice(0,160));process.exitCode=1})
