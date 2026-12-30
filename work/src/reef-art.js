// Original artwork in the same 960 × 540 coordinates as the Rust snapshots.
// Paint the detailed reef once per canvas. Only the fish and bubbles move.
function paintReef(x,theme){
  const {oval,path,gradient,local}=arcadeArt(x)
  const [surface,water,deep,rock]={
    sea:['#56eedf','#107db8','#143c82','#123967'],
    sky:['#ffede4','#67bbdd','#596cb6','#474680'],
    wood:['#e2f697','#1aaba0','#0c5067','#103f54'],
    neon:['#f399ee','#764ec3','#251960','#291949']
  }[theme]
  x.save()
  x.lineCap=x.lineJoin='round'
  x.fillStyle=gradient(0,540,surface,water,deep)
  x.fillRect(0,0,960,540)
  const glow=x.createRadialGradient(360,-60,10,360,-60,480)
  glow.addColorStop(0,'#fffedfbd');glow.addColorStop(1,'#7cfff800')
  x.fillStyle=glow;x.fillRect(0,0,960,540)
  for(const [a,w,slant] of [[30,55,-160],[170,126,-150],[320,33,-120],[366,97,-110],[493,13,-80],[586,55,-47],[793,120,65],[928,28,105]]){
    local(a,0,()=>path('M0 0h'+w+'l'+(slant+w)+' 472h-'+w*2+'Z',gradient(0,472,'#ebfffb43','#beffff00')))
  }
  // Short ribbons of reflected light along the surface.
  for(let i=0;i<90;i++){
    const a=i*337%998,b=i*i*43%61
    local(a,b,()=>{x.scale(1,.34);path('M-72 0Q-31 -13 2 -3T57 -3Q33 10 -4 3T-72 0','#eaffff38')})
  }
  path('M0 130Q51 128 65 210T140 277Q232 282 228 389Q262 433 392 410Q608 456 652 383Q685 338 753 366Q835 361 815 247Q822 165 960 159V540H0Z',rock+'33')
  path('M0 276C124 248 122 397 221 391S333 450 480 439S633 398 717 408S856 273 960 273V540H0Z',rock+'66')
  for(let i=0;i<135;i++)oval((i*157)%960,60+(61*i*i%437),.6+i%4*.3,.7+i%4*.3,'#e1fffc44')
  path('M0 446Q142 420 297 483T681 471Q825 439 960 453V540H0Z',gradient(435,122,'#38d5d178','#9cf2d5ab'))
  path('M0 503Q184 459 429 504T960 472V540H0Z',gradient(471,80,'#fff1b1','#eaa97e'))
  for(let i=0;i<92;i++)oval(i*169%960,516+i*i*13%24,1+i%6,1+i%3,'#99537552')

  function kelp(a,b,s,color){
    local(a,b,()=>{
      x.scale(s,s)
      path('M0 0C18 -60 -55 -85 3 -158C-10 -95 26 -79 13 -5Z',color)
      path('M6 -5Q10 -76 48 -97C26 -52 50 -34 6 -5M7 -5Q-12 -66 -61 -66C-20 -41 -46 -30 7 -5',color)
      path('M3 -9Q12 -48 -6 -96M7 -9L30 -59M-3 -11L-28 -45',null,'#d6fff661',3)
    })
  }
  function fan(a,b,s,color){
    local(a,b,()=>{
      x.scale(s,s)
      const branch='M0 0Q-16 -50 10 -103M-5 -27Q-39 -28 -46 -74M-36 -45Q-30 -55 -33 -82M-3 -61Q-19 -70 -14 -98M-6 -19Q31 -37 28 -76M25 -44Q54 -47 49 -85M4 -80Q28 -88 25 -105'
      path(branch,null,'#55235d',17)
      path(branch,null,color,13)
      x.translate(-2,-2);path(branch,null,'#ffedc476',4)
    })
  }
  for(const side of [1,-1])local(side===1?0:960,0,()=>{
    x.scale(side,1)
    kelp(25,465,1.35,'#104d6c')
    kelp(96,507,.96,'#159a91')
    kelp(200,535,.52,'#198fad')
    fan(47,484,side===1?1.16:.84,side===1?'#ff6265':'#bb77fa')
    for(const [a,b,w,h] of [[15,489,99,54],[109,520,88,44],[177,549,95,32],[267,548,63,18]]){
      oval(a,b,w,h,gradient(b-h,2*h,'#4575aa',rock,'#101c51'),'#152960',3)
      oval(a-w*.23,b-h*.68,w*.46,h*.17,'#76d5d641')
    }
    for(const [a,b,s] of [[86,509,.67],[107,512,.43],[67,509,.49]]){
      local(a,b,()=>{
        x.scale(s,s)
        path('M-8 0L-19 -64H19L9 0Q0 8 -8 0',gradient(-65,66,'#ffdf6c','#f16a51'),'#762c52',4)
        oval(0,-64,18,8,'#d54e4d','#fff290',6)
      })
    }
    fan(164,531,.58,side===1?'#fe8c55':'#ff6187')
    kelp(20,557,.65,'#13b999')
    kelp(225,555,.4,'#51d1a7')
    for(let i=0;i<14;i++)oval(12+19*i,526+i*47%23,19-i*.58,10-i*.38,gradient(515,23,'#4e80af',rock),'#102e5d',2)
  })
  for(const [a,b,s] of [[303,516,.68],[683,511,.9],[645,535,.47]])local(a,b,()=>{
    x.scale(s,s);x.rotate(-.12)
    path('M0-18L7-6L25-5L10 3L16 14L0 8L-17 13L-10 2L-23-6L-6-6Z','#ff805e','#a94b50',2)
    oval(0,-2,4,3,'#ffdc84')
  })
  x.restore()
}

// Shared by the live board and cover painter. The size selects a drawing
// variant only. Rust supplies the danger flag for every encounter.
function reefIllustrations(x){
  const {oval,path,local,gradient,sparkle}=arcadeArt(x)
  function bubble(a,b,r){
    oval(a,b,r,r,'#9cfcff1a','#b8faff91',Math.max(1,r*.08))
    oval(a-r*.35,b-r*.44,r*.26,r*.15,'#f5ffffc4')
  }
  function swimmer(a,b,size,right,phase,hero=false,bite=0,angle=0){
    const shark=!hero&&size>=70
    const [ink,light,base,shade]=hero?['#703033','#fff27c','#ff9a19','#ee4929']
      :shark?['#221947','#86b4fa','#5353aa','#392972']
      :size>47?['#452059','#ffa2be','#ec538f','#99377c']
      :size>30?['#2b2262','#e4aeff','#9a72f7','#593aa8']
      :size>20?['#073668','#bcffff','#28e4d3','#0086ad']
      :['#104364','#f4ff97','#a2ed51','#27aa92']
    local(a,b,()=>{
      x.scale((right?1:-1)*size/100,size/100)
      x.rotate(angle+Math.sin(phase)*.045)
      const skin=gradient(-64,120,light,base,shade)
      const fin=gradient(-47,103,base,shade)
      // Forked tail, dorsal and ventral fins.
      local(-71,1,()=>{
        x.scale(.92+.12*Math.sin(phase*4),1)
        x.rotate(Math.sin(phase*4)*.14)
        path('M8 -9Q-8 -38 -62 -48Q-68 -28 -49 0Q-66 22 -63 46Q-23 48 8 10Z',fin,ink,6)
        path('M-50 -32L-14 -7M-51 31L-20 12',null,light,5)
      })
      path(shark?'M-53 -22Q-29 -42 -53 -97Q3 -88 17 -30Z':'M-58 -25C-65 -65 -49 -92 -18 -79Q21 -75 35 -29Z',fin,ink,6)
      path('M-51 28Q-71 80 -40 74Q-14 70 -6 45Z',fin,ink,5)
      const body=shark?'M-86 0C-46 -58 47 -76 100 -9Q106 14 73 29C23 56 -46 41 -86 0Z'
        :'M-90 0C-76 -34 -30 -69 17 -63C61 -61 92 -34 97 1C103 43 57 64 15 62Q-46 61 -90 0Z'
      if(hero)path(body,null,'#fffdeb',13)
      path(body,skin,ink,6)
      x.save();x.clip(new Path2D(body))
      if(hero){
        for(const z of [-49,9])local(z,0,()=>{
          path('M-14 -69Q-45 -4 -6 72H18Q-11 -3 21 -69Z',gradient(-56,125,'#fff','#fff6df','#ffbd8e'),'#a1472d',4)
        })
      }else if(!shark){
        path('M-42 -76L-20 -7L-10 -80M-4 -88L14 -21L25 -72',shade+'bb')
        for(const [u,v] of [[-48,-7],[-40,6],[-26,1]])oval(u,v,4,4,light)
      }
      path(shark?'M-81 5Q-3 21 20 6T105 4V76H-86Z':'M-78 12Q-16 52 44 23T110 7V86H-86Z',shark?'#d3eef8':'#fffbd89f')
      if(!shark)path('M-48 -36Q-19 -58 15 -54',null,'#fff9',7)
      x.restore()
      local(-8,8,()=>{
        x.rotate(Math.sin(phase*4)*.17)
        path('M4 -5C-35 -20 -55 7 -40 23Q-18 42 7 9',fin,ink,5)
        path('M-29 10L-9 5',null,light,4)
      })
      if(shark){
        path('M26 9Q58 16 94 3Q74 57 26 9Z','#582044',ink,4)
        path('M35 13L46 23L50 14L63 27L68 13L76 21L87 9Z','#fff')
        for(let i=0;i<3;i++)local(i*8-5,-14,()=>path('M0 0Q-6 6 0 14',null,ink,3))
      }else if(bite>0){
        oval(80,18,12,8+28*bite,'#762245',ink,4)
        oval(79,23,7,4,'#ff8991')
      }else{
        path('M62 14Q73 31 88 14',null,ink,5)
        oval(38,19,13,6,hero?'#ff6d59':'#ffabb4')
      }
      const r=shark?14:hero?22:19
      oval(51,-13,r,r*1.12,'#fffdf5',ink,4)
      oval(56,-12,r*.72,r*.9,'#151739')
      oval(53,-20,r*.28,r*.29,'white')
      if(hero)oval(61,-7,3,3,'#fff')
      if(shark)path('M31 -33L70 -18',null,ink,8)
    })
  }
  function cover(){
    const light=x.createRadialGradient(424,252,12,424,252,460)
    light.addColorStop(0,'#c9fffdb5');light.addColorStop(1,'#47efff00')
    x.fillStyle=light;x.fillRect(0,0,960,540)
    for(const [a,b,r] of [[97,198,21],[223,384,32],[905,230,19],[787,92,25],[123,295,9],[371,65,12],[628,415,13],[832,416,36]])bubble(a,b,r)
    // Scale the in-game art independently of species to compose the poster.
    local(754,165,()=>{x.scale(3.8,3.8);swimmer(0,0,21,true,1,false,0,-.18)})
    local(816,310,()=>{x.scale(3.1,3.1);swimmer(0,0,18,true,2,false,0,.18)})
    local(672,355,()=>{x.scale(2.5,2.5);swimmer(0,0,24,true,3,false,0,.26)})
    swimmer(398,252,219,true,.85,true,0,-.21)
    for(const [a,b,r] of [[128,111,18],[154,325,22],[532,78,25],[638,235,14],[879,360,25],[308,439,21]])sparkle(a,b,r)
  }
  return {swimmer,bubble,cover}
}

function reefPainter(x,theme,reduce){
  const background=document.createElement('canvas')
  background.width=960;background.height=540
  paintReef(background.getContext('2d'),theme)
  const {swimmer,bubble}=reefIllustrations(x)
  const {oval,path,local}=arcadeArt(x)
  return (reef,{player,time,inv})=>{
    x.drawImage(background,0,0)
    const t=reduce?0:time
    for(let i=0;i<27;i++){
      const height=(i*89+t*(23+i%5*6))%555
      bubble(18+(i*199)%922+9*Math.sin(t*1.6+i),548-height,2+(i%6))
    }
    for(const f of reef.school)swimmer(f.x,f.y,f.size,f.right,reduce?0:f.phase)
    for(const f of reef.school){
      if(!f.danger)continue
      local(f.x,Math.max(78,f.y-f.size*.94-17),()=>{
        oval(0,0,13,13,'#eb3154','#fff3da',2.6)
        path('M-2.6 -8H2.6L1.8 2H-1.8Z','#fff')
        oval(0,6,2.2,2.2,'white')
      })
    }
    const {x:a,y:b}=player
    const r=reef.size
    const aura=x.createRadialGradient(a,b,0,a,b,r*1.75)
    aura.addColorStop(0,'#fff797d6');aura.addColorStop(1,'#fff88300')
    oval(a,b,r*1.75,r*1.75,aura)
    if(inv>0)oval(a,b,r*1.4,r*1.15,'#8ae6ff59','#e5ffff',3)
    swimmer(a,b,r,reef.right,t*2,true,reef.bite)
    local(a,b-r*.88-12,()=>{
      path('M-12 -8H12L0 5Z','#ffe76b','#fff',3)
    })
  }
}
