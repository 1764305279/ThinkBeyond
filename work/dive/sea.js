// Scenery is baked once per viewport. The three parallax planes have different scroll rates.
function random(seed) {
  return () => ((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
}
function wash(y,h,colors) {
  const g=pen.createLinearGradient(0,y,0,y+h)
  colors.forEach((c,i)=>g.addColorStop(i/(colors.length-1),c))
  box(g,0,y,pen.canvas.width,h)
}
function reef(x,y,size,kind,rand) {
  const hues=[
    ['#641f69','#b52a74','#f34b79','#ffac83'],
    ['#063c65','#027387','#00b594','#64f1b7'],
    ['#392064','#812885','#bc55bb','#ff9fcf'],
    ['#743155','#ce4746','#ff782d','#ffc86a']
  ][kind]
  const paths=[]
  function twig(x,y,size,angle,n) {
    const xx=round(x+size*sin(angle)), yy=round(y-size*cos(angle))
    paths.push([n,x,y,xx,yy])
    if(n>0) {
      const tilt=rand()*.25-.12
      twig(xx,yy,size*(.64+rand()*.23),angle*.65+tilt-.45,n-1)
      twig(xx,yy,size*(.6+rand()*.27),angle*.65+tilt+.5,n-1)
      if(rand()>.58) twig(xx,yy,size*.76,angle*.4+tilt,n-1)
    }
  }
  twig(x,y,size,rand()*.6-.3,3)
  for(let j=0;j<3;j++) for(const [n,a,b,c,d] of paths) {
    line(hues[j],Math.max(1,n+4-j*2),a,b-j,c,d-j)
    if(!n && j===2) box(hues[3],c-1,d-3,3,2)
  }
}
function grass(x,y,len,rand,shade=false) {
  for(let j=-3;j<=3;j++) {
    const h=len*(.55+rand()*.6), side=rand()*6, w=1+rand()*3
    for(let i=0;i<h;i++) {
      const a=x+sin(i/7+side)*2.8+j*(i/h)*5
      const b=round(w*sin(Math.PI*i/h))
      box(shade?'#082456':'#065c75',a-b,y-i,b*2+1)
      if(b>0) box(shade?'#113c6d':'#0caa97',a-b+1,y-i,b+1)
      if(i>h*.65) box(shade?'#085577':'#62ddb3',a-b,y-i,1)
    }
  }
}
function rock(x,y,w,h,rand,dark=false) {
  const c=dark?['#060e32','#0b1849','#15275c','#1b3964','#235279']:
    ['#0b1746','#102769','#183a7b','#196294','#268eaa']
  const k=round(w*.6)
  poly(c[0],x-w,y-h*.35,x-k,y-h,x+k,y-h,x+w,y-h*.5,x+w,y+h,x-w,y+h)
  poly(c[1],x-w,y-h*.35,x-k,y-h,x+k,y-h,x+w,y-h*.5,x+4,y,x-5,y+h*.5,x-w,y+h*.25)
  poly(c[2],x-w,y-h*.35,x-k,y-h,x+k,y-h,x+w,y-h*.5,x+k,y-h*.32,x-k,y-h*.2)
  poly(c[3],x-w,y-h*.35,x-k,y-h,x+k,y-h,x+w,y-h*.5,x-4,y-h*.69)
  box(c[4],x-k,y-h,k*2,2)
  for(let i=0;i<w*.38;i++) {
    const a=x-k+rand()*k*2, b=y-h+rand()*h*.9
    box(c[rand()>.5?0:3],a,b,rand()*5+1,rand()*2+1)
  }
}
function sponge(x,y,rand) {
  for(let i=0;i<6;i++) {
    const h=rand()*14+6, a=x+rand()*19-9
    line('#521660',8,x,y,a,y-h)
    line('#a33899',6,x,y,a,y-h)
    line('#e35cb3',2,x-1,y,a-1,y-h)
    oval('#fa9ab8',a,y-h,4,2)
    oval('#63166d',a,y-h,2,1)
  }
}
function seafloor(w,h,edgeOnly) {
  const rand=random(66)
  for (let side=0;side<2;side++) {
    pen.save()
    if(side){pen.translate(w,0);pen.scale(-1,1)}
    const end=edgeOnly?Math.min(w*.39,180):w/2+30
    const base=x=>h-(edgeOnly?Math.max(0,68*(1-x/end)**2):15+8*sin(x/35+side))
    for(let x=-4;x<end;x+=12) {
      const y=base(x)
      grass(x,y,14+rand()*26,rand,true)
      rock(x,y+9,22,16,rand)
    }
    for(let x=3;x<end;x+=16+rand()*6) {
      const y=base(x)+5, n=rand()
      if(n<.3) grass(x,y,rand()*22+16,rand)
      else if(n<.46) sponge(x,y,rand)
      else reef(x,y,5+rand()*8,Math.floor(rand()*4),rand)
      rock(x,y+8,14,9,rand,true)
    }
    if(edgeOnly) {
      grass(3,h-68,56,rand)
      reef(14,h-48,18,side?3:0,rand)
      reef(39,h-24,16,side?0:3,rand)
      grass(70,h-9,43,rand)
      sponge(48,h-13,rand)
      rock(15,h-16,30,19,rand,true)
      reef(15,h+2,14,side?2:1,rand)
      reef(90,h+3,10,side?3:0,rand)
      grass(122,h+6,25,rand)
    }
    for(let x=-3;x<end;x+=19) {
      const y=base(x)+21
      rock(x,y,20,14,rand,true)
      if(rand()>.5) grass(x,y,19,rand,true)
    }
    pen.restore()
  }
}
function columns(w,h,rand) {
  for(let row=0;row<3;row++) {
    const palette=[['#167caa63','#1ca4bd60'],['#0c52868a','#126a9380'],['#0b357394','#104b8380']][row]
    for(let x=-30;x<w+60;x+=rand()*65+16) {
      const top=h*(.6+row*.09+rand()*.27)-cos(x/36)*13, r=rand()*27+9
      for(let y=top;y<h;y+=3) {
        const width=r*(1+Math.min(1,(y-top)/55)) + rand()*4
        box(palette[0],x-width,y,width*2,3)
        box(palette[1],x-width,y,width*.6,3)
      }
      for(let j=0;j<15;j++) {
        const a=x-r+rand()*r*2
        box(palette[0],a,top-rand()*6,4,8)
      }
      for(let j=0;j<3;j++) {
        const a=x+rand()*r, b=top-rand()*17
        line(palette[0],2,a,top,a-3,b+4,a,b)
        line(palette[0],2,a-2,b+7,a+4,b+5,a+4,b+1)
      }
    }
  }
}
function lightRays(w,h,rand) {
  pen.save()
  pen.globalCompositeOperation='screen'
  for(let i=0;i<38;i++) {
    const x=rand()*(w+120), a=rand()**3*27+1
    const g=pen.createLinearGradient(x,0,x,h*.85)
    g.addColorStop(0,'rgba(130,255,244,'+(rand()*.16+.035)+')')
    g.addColorStop(1,'rgba(10,122,225,0)')
    const dx=(x-w*.75)*.22-65
    poly(g,x,0,x+a,0,x+dx+a*1.65,h,x+dx,h)
  }
  pen.restore()
}
function ripples(w,h,rand) {
  const palette=['#098ebe','#14c5d7','#33dfe0','#76f4e7','#c7fff0']
  for(let i=0;i<w*1.5;i++) {
    const a=rand()*w, b=rand()**2, c=Math.min(4,Math.floor(rand()*4.8))
    const y=round((sin(a/17)*2+sin(a/5)*.7+3)+b*h)
    box(palette[c]+(b>.56?'4d':b>.27?'9c':'eb'),a-8,y,rand()*20+2,1+rand()*(2-b))
  }
  for(let x=0;x<w;x++) {
    const y=round(3+2*sin(x/17)+sin(x/4))
    box('#a3ffed',x,0,1,y)
    box('#edfff5',x,y,1,1+rand())
  }
}
function background(w,h,menu) {
  const rand=random(menu?32:51)
  return tile(w,h,()=>{
    wash(0,h,['#63fce7','#03bad8','#0088c6','#0765ac','#104490','#101e5b'])
    columns(w,h,rand)
    lightRays(w,h,rand)
    if(menu) {
      ripples(w,21,rand)
      seafloor(w,h,true)
    }
  })
}
function shimmer(w,h,t,seed=0) {
  const rand=random(103+seed)
  for(let i=0;i<w*h/550;i++) {
    const x=rand()*w+sin(t*.5+i)*4, y=(rand()*h+h-(t*(3+rand()*6))%h)%h
    box(i%5?'#cbffff66':'#fdfffcbb',x,y,i%8?1:2)
  }
  for(let i=0;i<6;i++) {
    const y=h*(.2+rand()*.73), start=rand()*(w+90)
    for(let j=0;j<8;j++) {
      const x=(start+t*(5+i*1.2)+rand()*48)%(w+90)-45
      const b=y+rand()*19+sin(t+j)*1.2
      const c=i%2?'#06387661':'#072d6555'
      oval(c,x,b,j%3+2,1)
      box(c,x-j%3-3,b-1,1,3)
    }
  }
}
function bubbles(w,h,t,seed=0) {
  const rand=random(480+seed)
  for(let i=0;i<30;i++) {
    const x=rand()*w+sin(t*.91+i)*6, y=h+6-(rand()*h+t*(4+rand()*12))%(h+12)
    bubble(x,y,i%5===0?4:i%3)
  }
}
function pier(w,h) {
  const rand=random(900)
  wash(0,h,['#19164f','#85387a','#ff655a','#ffa04f'])
  for(let i=0;i<w*.5;i++) box(paper,rand()*w,rand()*h*.65,1)
  oval('#ffdf81',w*.76,h*.42,24)
  for(let i=0;i<w;i+=8) {
    const a=h*.57-rand()*26
    box('#302158',i,a,9,h*.62-a)
    for(let j=0;j<5;j++) box('#ffad62',i+rand()*7,a+rand()*10,2,1)
  }
  wash(h*.57,h*.43,['#785185','#24255e','#151637'])
  for(let i=0;i<w;i++) {
    const a=rand()*w
    box(Math.abs(a-w*.76)<28?'#ffad6280':'#ce73a460',a,h*(.57+rand()*.4),rand()*10+2)
  }
  for(let i=0;i<14;i++) {
    const y=h*.07+sin(i/13*Math.PI)*11, x=w*i/13
    line(navy,1,x-w/13,y-2,x,y)
    box(navy,x,y,2,5)
    oval('#ef5241',x,y+7,4,5)
    box('#ffbd4e',x-1,y+3,3,8)
  }
}
