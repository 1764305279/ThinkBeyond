// The masthead is painted in successive silhouette passes to keep the
// outline continuous between different-sized glyphs.
function masthead(x,y,s) {
  at(x,y,s,-.085)
  c.transform(1,0,-.13,1,0,0)
  const letters=[
    ['鸡',-116,-77,211,-.035],['腿',92,-72,208,.03],
    ['长',-169,91,151,-.085],['脚',-13,95,153,.03],['了',128,87,148,.025],['!',232,83,178,.13]
  ]
  for(const [dy,width,color] of [[16,52,ink],[10,47,'#fffbdb'],[4,34,ink],[10,22,ink],[11,8,'#b32a27'],[4,4,'#f77527'],[0,2.5,'']]) {
    for(const [char,l,top,size,angle] of letters) {
      at(l,top+dy,1,angle)
      const fill=color || (top<0?gradient(-92,184,'white','#fffbe8','#ffe3b2'):gradient(-55,116,'#fff995','#ffe318','#ffb009'))
      label(char,0,0,size,fill,width,fill)
      end()
    }
  }
  end()
}
function burst(x,y,r,turn,color,points=19) {
  at(x,y,r,turn)
  const p=new Path2D()
  for(let i=0;i<points*2;i++){
    const angle=i*Math.PI/points
    const len=i%2?.63:1+sin(i*10)*.14
    p.lineTo(cos(angle)*len,sin(angle)*len)
  }
  p.closePath()
  paint(p,color)
  end()
}
function dots(x,y,r,color) {
  const p=new Path2D()
  for(let i=-9;i<=9;i++) for(let j=-9;j<=9;j++) {
    const a=(i+.5*(j%2))/9,b=j/9,k=(1-a*a-b*b)*r*.029
    if(k<=0)continue
    p.moveTo(x+a*r+k,y+b*r)
    p.arc(x+a*r,y+b*r,k,0,TAU)
  }
  paint(p,color)
}
let titleArt
function poster(t) {
  const {w,h,tall}=layout
  const y=h*.87
  skyline(w,h,y,t*27,t,0,true)
  pavement(0,w,y,h,t*50)
  const xTitle=w/2+(tall?0:-310),yTitle=h/2+(tall?-h*.267:-66)
  const xHero=w/2+(tall?0:274),yHero=h/2+(tall?64:-24)
  const scale=tall?1.22:1.34
  // A sunburst, loose ingredients and halftone motion lines.
  burst(xHero-43,yHero,440,.035*sin(t),milk)
  burst(xHero-43,yHero,419,.035*sin(t),'#ffab14')
  burst(xHero-43,yHero,372,.03*sin(t),'#ffe022')
  dots(xHero-144,yHero-84,205,'#ff9b299c')
  dots(xHero+181,yHero+81,191,'#ff780978')
  for(let i=0;i<32;i++){
    at(xHero-34,yHero,1,i*TAU/32)
    at(224+(i*71-t*82%146+146)%146,0,1)
    path('M0 0 L345 -7 L275 14Z',i%2?'#fff8bfaa':'#fff8bf68')
    end()
    end()
  }
  for(let i=0;i<8;i++){
    const x=xHero-273-i*36+sin(t*2+i)*16
    const y=yHero+149+i*15+cos(i*3+t)*15
    ellipse(x,y,70,49,milk,4,'#f2a053')
  }
  cloud(xHero-335,yHero+235,1.45,milk)
  at(xHero,yHero+15,scale,-.1)
  rooster(selected,t,'poster')
  end()
  at(xTitle,yTitle,tall?.92:1)
  titleArt??=tile(650,490,()=>masthead(325,245,1),2)
  c.drawImage(titleArt,-325,-245,650,490)
  // A little chicken drumstick shoots out of the top of the logo.
  at(230,-176,.81,.41+sin(t*4)*.06)
  path('M-30 3 L7 -22 Q5 -40 19 -41 Q31 -43 32 -30 Q49 -27 45 -14 Q41 -3 24 -7 L-4 19Z',milk,5)
  path('M-59 -3 Q-42 -24 -25 -14 Q-11 -20 -6 -2 Q7 4 -3 21 Q-3 51 -41 50 Q-86 41 -59 -3Z','#ef7021',6)
  path('M-53 -3 Q-38 -17 -23 -8 Q-10 -12 -10 6 Q-16 23 -41 29 Q-65 20 -53 -3Z','#ffb327')
  line('M-49 7 Q-43 -6 -34 -3',milk,6)
  ellipse(-28,13,4,4,'#d15b10')
  end()
  star(-241,-146,28,'#ffde22',-.31,6)
  star(238,-56,17,milk,.3,4)
  sparkle(-103,-162,20+5*sin(t*4),'#fff')
  sparkle(158,19,24+6*cos(t*6),'#fff')
  end()
  chili(xHero+235,yHero-190+sin(t*4)*14,1.15,.3+t*.25)
  egg(xHero-287,yHero-133+sin(4*t)*10,1.6,-.58)
  for(let i=0;i<9;i++){
    const a=TAU/9*i+t*.045
    sparkle(xHero+cos(a)*294,yHero+sin(a)*258,10+8*sin(t*4+i*12),'#fff',a)
  }
}
