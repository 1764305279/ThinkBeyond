// Enemies share timing with the simulation. A wind-up is visible in the
// weapon pose as well as on the bridge, even when silhouettes overlap.
function fang(x,y,flip=1){
  at(x,y,1,0,flip)
  path('M-4 0 Q-4 -12 -14 -19 Q-11 -10 -12 -2 L-16 -4 Q-12 3 -2 6Z',ramp(-11,-14,-6,2,'#fff9cb','#bd9056'),ink,1.6)
  end()
}
function spiritFire(x,y,t,color){
  at(x,y,.9+.11*sin(t*9),sin(t*5)*.16)
  path('M0 -20 Q-2 -9 7 -7 L11 -15 C18 -7 20 8 9 12 Q17 11 19 6 Q18 21 0 20 Q-18 18 -17 4 L-12 8 Q-17 -5 0 -20Z',color)
  path('M-1 -7 Q3 4 8 6 L10 2 Q14 17 0 18 Q-12 16 -8 4 L-5 8Z',cream)
  end()
}
function hound(t,wind){
  const fur=ramp(0,-69,0,-23,'#a3b7c4','#617692','#443b61')
  path('M-10 -22 Q-33 -32 -28 -51 L-37 -41 L-42 -46 Q-45 -24 -27 -18 L-31 -16 Q-21 -13 -10 -16Z',fur,ink,2.2)
  path('M-41 -43 L-36 -37 L-31 -45 L-32 -35 L-37 -30Z','#efeac7')
  path('M-14 -46 L-26 -82 L-6 -68 L8 -69 L18 -81 L21 -50 L32 -47 L22 -37 L25 -33 L10 -34 L-6 -30 L-28 -34 L-21 -41 L-32 -49Z',fur,ink,2.3)
  path('M-18 -71 L-12 -61 L-6 -64 M12 -65 L17 -71 L17 -62','#ed735a')
  path('M-19 -52 L-7 -46 L13 -49 L29 -46 L25 -37 L7 -32 L-19 -39 L-10 -41Z','#e3e5cd',ink,1.6)
  path('M-10 -43 Q3 -38 22 -42 M-5 -39 L-1 -34 L1 -39 M16 -39 L19 -35 L21 -40',null,ink,2)
  path('M-13 -61 L6 -56 L-3 -50 L-9 -52Z M12 -55 L20 -61 L18 -51 L14 -51Z','#ff531c',ink,2)
  path('M-7 -57 L-1 -55 L-4 -53 M15 -55 L18 -57 L17 -54',cream)
  path('M18 -48 L32 -49 L27 -43 L23 -42Z',ink)
  path('M-20 -38 L9 -32 L14 -36 L14 -28 L-20 -27Z','#bd2041',ink,2)
  oval(4,-28,4,4,gold,ink)
  at(-13,-25,1,-wind*.93)
  path('M1 -4 L18 4 L30 0 L34 10 L24 16 L5 12 L-2 6Z',fur,ink,2)
  for(let i=0;i<3;i++)poly([24+i*5,3,26+i*5,-6,29+i*5,5],cream,ink,1.2)
  end()
}
function wisp(t,wind){
  const angle=.09*sin(t*4)
  at(0,-32,1,angle)
  oval(0,0,42,42,halo(0,0,42,'#81fbf8c9','#8559ff00'))
  for(let d of [-1,1]){
    at(d*13,10,.9,d*(.2+.27*cos(t*5)),d)
    path('M-4 0 Q-3 17 9 25 L3 26 L10 37 Q-9 31 -9 2Z','#693ea6',ink,1.5)
    path('M-4 6 Q-4 25 3 30',null,'#e692fb',2)
    end()
  }
  oval(0,0,23,24,ramp(-19,0,20,0,'#3d2680','#b753bc','#7d43b3','#2d275e'),ink,2)
  oval(0,0,16,23,null,'#e38edd',1.6)
  path('M-22 -10 Q-1 2 23 -10 Q24 9 7 15 Q-15 12 -22 -10Z','#1a2045',ink,1.2)
  path('M-13 -4 L3 2 Q-6 10 -13 -4 M10 2 L19 -4 Q18 8 10 2',wind?'#ff8456':'#8effeb')
  path('M-29 -14 L-20 -25 L1 -32 L19 -25 L28 -14 L4 -18Z','#1b2147',ink,2)
  path('M-26 -15 L3 -20 L23 -15',null,gold,2.6)
  path('M0 -19 L6 -19 L6 -9 L3 -5 L0 -8Z',gold)
  rect(-10,19,21,6,ink)
  at(1,-34,.61)
  spiritFire(0,0,t,wind?'#fc3b40':'#26e8de')
  end()
  end()
}
function crownHorn(x,y,s,dir,color){
  at(x,y,s,0,dir)
  path('M-4 0 Q-21 -8 -14 -37 Q-9 -18 11 -16 L10 -3Z',ramp(-16,-20,8,-8,cream,gold,color),ink,1.9)
  path('M-11 -21 L-5 -24 M-7 -13 L1 -19',null,'#774129',1.4)
  end()
}
function wings(t,mad,wind){
  at(-18,-60,1.25,.16*sin(t*4)-wind*.32)
  for(let j=0;j<9;j++){
    at(0,0,1-j*.044,-.07-j*.14)
    path('M0 -9 Q-53 -18 -77 -45 L-74 -36 L-85 -44 Q-65 -2 -20 8 L-12 5 L1 10Z',ramp(-60,-30,0,0,mad?'#fb2b19':'#a72f31','#431c3f','#1c2246'),ink,1.5)
    path('M-74 -34 Q-47 -10 -18 -9 Q-48 -11 -62 -20Z',gold)
    end()
  }
  end()
}
function guardian(kind,t,wind,mad){
  const bird=kind===5,dragon=kind===4,rhino=kind===3
  const trim=mad?'#ff7641':dragon?'#51eee5':gold
  const steel=dragon?'#28688c':bird?'#c13e22':rhino?'#494466':'#6f3460'
  const grad=ramp(-14,-68,8,-25,steel,ink)
  if(bird)wings(t,mad,wind)
  if(dragon)for(const d of [-1,1]){
    at(d*15,-62,.86,.1*sin(t*3),d)
    path('M0 0 Q-38 -10 -42 -48 L-32 -35 L-30 -54 Q-17 -32 2 -28 L7 -9Z','#007999',ink,1.6)
    path('M-33 -35 L-20 -21 L-29 -37 L-6 -21 L0 -11Z',trim)
    end()
  }
  // Backplates and lamellar skirt
  path('M-15 -59 L9 -58 L27 -41 L18 -32 L29 -13 L6 -16 L0 -10 L-32 -14 L-22 -36 L-33 -44Z',grad,ink,2.4)
  path('M-22 -42 L1 -32 L22 -40 M-20 -25 L3 -21 L22 -27 M-22 -19 L-4 -15 L18 -21',null,trim,1.9)
  path('M-30 -50 Q-16 -67 -3 -50 L-7 -32 L-24 -33 L-36 -39Z',steel,ink,1.6)
  path('M-31 -43 L-19 -38 L-10 -38 M-23 -48 L-19 -52 L-15 -47 L-20 -43Z',trim,trim,1)
  // Horned lacquer mask
  if(!bird)for(const d of [-1,1])crownHorn(d*17,-70,dragon?1.05:.78,-d,steel)
  else path('M-4 -73 L-35 -94 Q-16 -93 -9 -88 L-12 -97 Q9 -91 18 -79Z','#f54922',ink,2.1)
  path('M-25 -58 Q-29 -86 -3 -87 Q20 -88 23 -65 L28 -49 L18 -46 L7 -43 L-10 -48 L-24 -45Z',grad,ink,2.2)
  path('M-18 -71 L6 -62 L22 -71 L18 -51 L4 -47 L-14 -53Z',ink,trim,1.5)
  path('M-11 -65 L2 -60 L-2 -57 L-7 -58Z M12 -60 L19 -65 L17 -57Z',mad?'#fff9a0':'#ff6037','#ff301b',1)
  path('M-24 -65 L-17 -74 L-4 -71 L5 -86 L15 -72 L22 -75 L24 -67 L16 -70 L6 -63 L-14 -69Z',trim,ink,1.5)
  path('M2 -74 L6 -82 L10 -74 L6 -69Z',mad?'#ff3127':steel,ink)
  if(bird){
    path('M5 -61 Q29 -66 29 -49 L17 -53 L10 -46 L-2 -56Z',gold,ink,2)
  }else if(rhino){
    path('M-10 -56 L21 -61 L31 -55 L26 -47 L4 -46 L-8 -51Z','#847d93',ink,1.7)
    path('M17 -58 Q30 -61 32 -79 Q38 -48 17 -58Z',cream,ink,1.8)
    oval(24,-54,2,2,ink)
  }else{
    fang(-3,-49,-1);fang(22,-49,1)
    if(dragon){
      path('M4 -51 Q34 -59 39 -48 T52 -47 M2 -51 Q-12 -54 -25 -46 T-38 -54',null,gold,1.7)
      path('M0 -47 L11 -48 L17 -26 L8 -33 L6 -27Z',trim,ink,1.5)
    }
  }
  // Polearm tilts back during the tell.
  at(25,-34,1,-.22-1.2*wind)
  rect(-3,-46,6,76,ink)
  rect(-1,-41,2,69,'#e2822e')
  if(dragon){
    oval(0,-47,13,13,null,gold,3)
    spiritFire(0,-48,t,trim)
  }else{
    path('M-12 -40 L-8 -62 L21 -69 L16 -59 L25 -40 L18 -35 L11 -26 L6 -40Z',ramp(0,-63,21,-38,steel,ink,cream),ink,2)
    path('M-7 -51 L9 -59 L16 -41 L10 -44',null,trim,2)
  }
  oval(0,0,8,7,steel,ink,1.7)
  path('M-6 1 L6 1',null,gold,1.6)
  end()
}
function drawFoe(f,t,index){
  if(!f.hp)return
  const s=[1,1,1.03,1.64,1.55,1.73][f.kind]
  const wind=f.mode!=='idle' && f.mode!=='charge'?1-f.timer/f.wind:0
  const step=sin(t*12+index)*Number(f.moving || f.mode==='charge')
  at(f.x,f.y-(f.kind===1?5*sin(t*3+index):0),s,0,f.dir)
  if(f.mad){
    for(let i=-1;i<=1;i++) {
      c.globalAlpha=.7
      at(i*23,-59,1.9)
      spiritFire(0,-6+5*cos(t*6+i*2),t+i,'#fa3b0c')
      end()
    }
    c.globalAlpha=1
  }
  if(f.kind!==1){
    for(let d of [-1,1])boot(d*(14+6*step),-1-Math.max(0,d*step)*7,-d*step*.51,false)
  }
  at(0,-17+Math.abs(step)*2+sin(t*4+index)*1.5,1,f.mode==='charge'?.28:-wind*.1)
  c.translate(0,17)
  if(f.kind===0)hound(t,wind)
  else if(f.kind===1)wisp(t,wind)
  else guardian(f.kind,t,wind,f.mad)
  if(f.flash>1)oval(2,-46,57,57,halo(2,-46,57,'#fffddbc9','#ffb04000'))
  end()
  end()
  if(f.kind<3){
    const y=f.y-[95,96,118][f.kind]
    rect(f.x-26,y,52,6,'#1b2136')
    rect(f.x-25,y+1,50*f.hp/f.max,4,'#fc5543')
  }
}
