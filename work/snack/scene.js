// Cache the landscape separately from the moving actors, trails and controls.
let scenery, backgroundKey
function geometry() {
  const r=canvas.clientWidth/canvas.clientHeight
  tall=r<1.1
  H=tall?max(895,540/r):max(540,960/r)
  W=H*r
  unit=min(window.devicePixelRatio||1,2.5,2300/canvas.clientWidth)*canvas.clientWidth/W
  canvas.width=Math.round(W*unit); canvas.height=Math.round(H*unit)
  c.setTransform(unit,0,0,unit,0,0)
  c.lineCap=c.lineJoin='round'
  backgroundKey=''
}
function sceneryLayer(key,draw) {
  if(key!==backgroundKey){
    const main=c
    scenery=document.createElement('canvas')
    scenery.width=canvas.width; scenery.height=canvas.height
    c=scenery.getContext('2d'); c.setTransform(unit,0,0,unit,0,0)
    c.lineCap=c.lineJoin='round'
    draw()
    c=main; backgroundKey=key
  }
  c.drawImage(scenery,0,0,W,H)
}
function cloud(x,y,s,f=white) {
  at(x,y,s,0,()=>{
    path('M-86 2 Q-89 -12 -59 -17 C-74 -51 -26 -50 -25 -32 C-21 -87 49 -73 42 -22 Q75 -37 77 -10 Q119 1 82 4 H-80Z',f,null)
    box(-68,10,70,5,3,f,null);box(13,9,20,4,2,f,null)
  })
}
function bunting(x,y,w,bend) {
  const yAt=i=>y+sin(i*PI/10)*bend
  for(let i=0;i<10;i++){
    const a=x+w*i/10,b=x+w*(i+1)/10
    line(a,yAt(i),b,yAt(i+1),'#63384c',2)
    poly([a+5,yAt(i)+1,b-5,yAt(i+1)+1,(a+b)/2-4,yAt(i+.5)+abs(w)*.047],
      ['#ff5052',gold,'#faf6d7','#42d6c0'][i%4],'#6c4147',1.6)
  }
}
function lantern(x,y,s){
  at(x,y,s,0,()=>{
    line(0,-48,0,-19,ink,2)
    line(0,20,0,32,'#ffae22',6)
    box(-10,-22,20,44,4,'#5a3247',ink,2)
    oval(0,0,18,18,'#ef3850')
    oval(0,0,10,17,'#ff6644','#c33240',1.6)
    for (const a of [-8,8])line(-14,a,14,a,'#ffc746',2.5)
    shine(-9,-5,5)
  })
}
function awning(x,y,s,base,light) {
  at(x,y,s,0,()=>{
    for(let i=0;i<6;i++){
      at(i*29-87,0,1,0,()=>{
        const f=i%2?cream:base
        path('M0 0 V11 Q14 29 29 11 V0Z',i%2?'#ffda96':light,'#613547',2.4)
        path('M0 -32 H29 V0 H0Z',f,'#613547',2)
        line(5,-26,24,-26,'#ffffff66',3)
      })
    }
    box(-90,-41,180,10,4,'#794459',ink,2.8)
  })
}
function stall(x,y,s,i) {
  at(x,y,s,0,()=>{
    box(-72,-12,144,131,4,'#934343')
    box(-62,0,124,80,0,'#5f3346')
    for(const side of [-1,1])box(63*side-5,-20,10,120,3,'#d88243')
    box(-76,75,152,72,3,'#ffb653')
    for(let j=-65;j<70;j+=27)line(j,80,j,139,'#ca663a',2)
    box(-82,70,164,13,4,'#e96e32')
    for(let j=-2;j<=2;j++){
      const f=['#ff5950','#90d735','#ffb42a'][i]
      if(i===1){
        line(j*24,70,j*24+7,23,'#ffdc86',3)
        for(let k=0;k<3;k++)dot(j*24+k*2,60-12*k,7,'#ff7846',ink,1.8)
      } else {
        dot(j*25,60-6*(j%2),15,f,ink,2)
        oval(j*25-6,56-6*(j%2),4,2,cream,null)
        oval(j*25+5,46-6*(j%2),7,4,'#98ed55',ink,2,-.6)
      }
    }
    awning(0,0,1,['#ff5653','#27bea7','#fe4862'][i],['#cb354a','#20818c','#c3314c'][i])
    box(-42,-57,84,30,8,'#ffe094')
    label(['鲜 果','烤 串','夜 宵'][i],0,-43,17)
  })
}
function sky(stage,horizon,poster) {
  const night=stage===2
  box(-1,-1,W+2,H+2,0,color(['#30beff','#fc7a8f','#393085'][stage],
    ['#a8f6ff','#ffdc8c','#e081b2'][stage],0,horizon),null)
  if(poster){
    rays(W*.65,horizon*.58,26,W+H,'#ffffff28')
    for(let j=0;j<10;j++)for(let i=-1;i<W/10;i++){
      dot((i+(j%2)*.5)*10,j*8,3.5-j*.35,'#088fdb48')
    }
  }else{
    dot(W*.7,38,29,night?'#fffdd8':'#ffea97')
    if(night)for(let i=1;i<33;i++)shine(W*((i*23)%53)/53,i*47%83,3)
  }
  for(let i=0;i<8;i++)cloud(W*(i/7),horizon-10-(i*53)%(horizon*.47),
    (poster?1.2:.64)+sin(i*4)*.32,['#fffef5','#fff0cb','#ad75c5'][stage])
  for(let i=0;i<13;i++) {
    const x=W*i/12, height=(poster?70:20)+17*sin(i*7)
    oval(x,horizon+15,W/9,height+20,['#71d696','#da8481','#6c5ea6'][stage],null)
    for(let j=-1;j<2;j++) dot(x+22*j,horizon+9,24+8*sin(i*8+j),['#30b58f','#b96876','#564580'][stage])
  }
}
function titleSky() {
  const y=H*.78
  sky(0,y,true)
  box(-1,y,W+2,H-y+2,0,color('#ffdf83','#fc9256',y,H-y),null)
  for(let i=0;i<=Math.ceil(W/172);i++){
    stall(i*172,y+14+(i%2)*12,1.07,i%3)
  }
  for(const side of [-1,1]){
    at(side===-1?0:W,0,-side,0,()=>{
      bunting(-20,-6,min(W*.38,390),65)
      lantern(28,44,.95)
      for(let i=0;i<8;i++){
        oval(i*24,H,41,35+20*cos(i*1.3),'#2eae84','#13676a',3)
        oval(i*24-6,H-5,29,20+17*cos(i*1.3),'#70d959',null)
      }
    },1)
  }
}
const center=()=>W/2, origin=()=>H-(tall?218:111)
const sx=()=>min(1.36,tall?(W-84)/704:(W-230)/730)
const sy=()=>(origin()-(tall?148:78))/351
const X=x=>W/2+(x-480)*sx(), Y=y=>origin()+(y-429)*sy()
const spriteSize=()=>clamp(Math.sqrt(sx()*sy()),.95,1.36)
function planks(y,h) {
  box(-2,y,W+4,h,0,color('#e89242','#ab4a31',y,h),ink,4)
  for(let j=0;j<h-4;j+=36){
    line(0,y+j,W,y+j,'#813e30',3); line(0,y+j+3,W,y+j+3,'#ffbe63',2)
    for(let i=-(j%5)*50;i<W;i+=226) {
      line(i,y+j,i,y+j+36,'#82352a',2.5)
      dot(i+7,y+j+9,2.8,'#82352a')
      line(i+57,y+j+21,i+112,y+j+21,'#84332d55',3)
      oval(i+40,y+j+14,11,3,null,'#84332d66',2)
    }
  }
}
function field(stage) {
  const fence=Y(364), top=Y(74), left=X(128), right=X(832)
  sky(stage,top,false)
  box(-2,top,W+4,H-top+2,0,['#90d956','#50bdd4','#8069a4'][stage],null)
  if(stage===1){
    for(let i=0;i<46;i++)line(i*107%W,top+i*63%(fence-top),i*107%W+20,top+i*63%(fence-top),'#bde9e9',3)
  }
  box(left,top,right-left,fence-top+10,0,color(['#f6bb6e','#ce8057','#9b7ba5'][stage],
    ['#ffea9d','#ffd993','#f6b58b'][stage],top,(fence-top)*.9),null)
  // Staggered paving or a wooden boardwalk.
  const row=stage===1?33:49
  for(let j=top;j<fence;j+=row){
    line(left,j,right,j,'#7d33421c',2)
    line(left,j+2,right,j+2,'#fffbea42',2)
    for(let x=left+((j-top)/row%2)*65+6;x<right;x+=stage===1?240:130){
      line(x,j,x,j+row,'#6a344a1c',2)
      line(x+6,j+7,x+17,j+7,'#fff5bb52',3)
    }
  }
  for(let i=1;i<70;i++){
    const x=left+15+i*97%(right-left-25),y=top+i*47%(fence-top)
    oval(x,y,2+i%4,1.5,i%2?'#6c27371a':'#fffbe477',null)
  }
  for(const side of [-1,1]){
    at(side<0?left:right,0,-side,0,()=>{
      for(let y=top-10;y<fence+25;y+=39) {
        box(-14,y,16,38,4,'#b76239','#733c36',2)
        box(-14,y,16,31,4,'#ffbb5d','#733c36',2)
        dot(-6,y+7,2.6,'#955137')
        if(stage!==1){
          for(let i=0;i<5;i++){
            oval(-25-22*i,y+12*sin(i),18,18,'#497f5c',null)
            oval(-28-22*i,y-6+12*sin(i),16,16,stage===0?'#72bc4e':'#416478',null)
          }
          if((y-top+10)%78===0)star(-29,y+7,8,'#fff7ce',null)
        }
      }
      if(!tall || left>85){
        for(let x=-88;x>-left-65;x-=145) {
          stall(x,top+39,.79,stage)
          stall(x,fence-85,.8,(stage+1)%3)
          lantern(x+47,top+75,.78)
        }
      }else for(let y=top+50;y<fence;y+=150)lantern(-29,y,.83)
    },1)
  }
  planks(fence+31,H-fence)
  for(let x=-15;x<W+55;x+=48){
    box(x-22,fence-1,44,58,7,'#903c36',ink,3)
    box(x-22,fence-5,44,55,7,'#f59345',ink,3)
    line(x-16,fence+1,x+16,fence+1,'#ffda88',4)
    dot(x,fence+9,3.6,'#733d3b')
    line(x-15,fence+17,x-15,fence+38,'#d96836',3)
  }
  box(-4,fence+18,W+8,18,5,'#a1472d')
  line(0,fence+21,W,fence+21,'#ffbc5f',4)
  // Kitchen counter and a chequered tea towel.
  const counter=H-(tall?128:80)
  box(-1,counter,W+2,H-counter+3,0,'#ee7851')
  for(let i=0;i<W;i+=36)box(i,counter,18,H-counter,0,'#ffebbd77',null)
  for(let j=counter;j<H;j+=36)box(0,j,W,18,0,'#ffebbd77',null)
  box(-6,counter-8,W+12,14,4,'#ffcf79')
}
