// Each set of strokes is one letter in the title. Layer identical paths for
// shared outlines so overlapping strokes behave like a screen-printed logo.
const lettering = [
  [207,78,-.115,'M8 8H49V36H8Z M29 40 Q29 76 6 90 M8 58H48L44 89H30 M68 18V65 M89 4V89H74'],
  [320,56,-.07,'M13 12H62 M39 2V28 M4 28H92 M82 3Q62 33 4 52 M23 45V74H80V45H23 M25 59H78 M16 86L11 94 M37 86L39 94 M58 86L61 94 M80 86L86 94'],
  [438,47,-.03,'M8 15L40 6 M26 14V90H14 M4 36H91 M6 69L42 55 M55 4Q56 69 86 90L94 73 M79 10L86 18 M84 46 Q71 75 46 87'],
  [551,47,.045,'M14 8H80V48H14Z M33 51Q33 83 4 91 M62 51V82Q62 94 85 88L90 73'],
  [669,63,.112,'M25 1L34 14 M70 1L62 14 M9 22H83V43H15L10 63H88L85 84H71 M49 22V95 M44 65Q26 83 4 89'],
  [786,77,.23,'M11 5L12 59 M12 85L12 88']
]
function logo(){
  for(const [dy,w,fill] of [[8,45,ink],[5,39,paper],[5,32,ink],[8,25,'#db351c'],[0,24,ink],[0,15,'gold']]){
    lettering.forEach(([x,y,a,d],n)=>{
      group(x,y+dy,a)
      ctx.transform(1,0,-.058,1,0,0)
      const color=n===5?'#ff5d39':grad(7,83,'#fffab5','#ffda30','#ff9818')
      stroke(d,fill==='gold'?color:fill,w+(n===5?10:n===1?-5:0))
      end()
    })
  }
  for(const [x,y,r] of [[221,83,9],[433,64,11],[630,97,8],[735,156,10],[812,60,6]]){
    sparkle(x,y,r,r*1.5,'#fff')
  }
  group(480,192,-.026)
  path('M-121 -15H121L110 1L120 15H-120L-110 1Z','#dc2834',ink,3)
  line(-91,0,-76,0,yellow,2);line(76,0,91,0,yellow,2)
  label('鸳 鸯 锅 大 逃 亡',0,0,16,paper,ink,1000,'center',2.4)
  end()
}
function playerTag(i,x,y) {
  group(x,y,i?.065:-.065)
  rect(-57,-16,114,35,7,ink,ink,4)
  rect(-57,-18,114,33,7,paper,ink,3)
  rect(-54,-15,34,27,5,tones[i])
  label((i+1)+'P',-37,0,16,ink)
  label(names[i],18,-1,19,ink,ink,900,'center',.7)
  end()
}
function poster(t) {
  background(0)
  for(let i=0;i<14;i++) {
    const x=60+i*67,y=345-(i*187+t*45)%163
    const c=i<7?'#ff6c22':'#5dffff'
    dot(x+sin(i+t)*4,y,2+i%5,c,ink,1.6)
  }
  logo()
  for(let i=0;i<2;i++){
    const d=i?-1:1
    group(480-d*255,277+sin(t*3+i)*6)
    mascot(i,0,0,1.36,t,'air',d,-d*(.14+.045*sin(t*3+i)))
    group(0,0,0,d,1)
    path('M-97 -54L-113 -77 L-108 -47 L-132 -57 L-116 -35',null,'#ffdf29',6)
    sparkle(100,48,8,13,'#fff')
    sparkle(-10,98,6,12,yellow)
    end();end()
    playerTag(i,480-d*255,392)
    scallion(480-d*330,181+6*sin(t*2+i),t*d,1.25)
  }
  mushroom(846,235+5*cos(t*2),.78,.29*sin(t*1.8))
  for(const x of [127,303,637,833]) sparkle(x,465+5*cos(x),5,9,paper)
  group(16,15)
  path('M1 11L12 2L23 11L12 20Z M8 11L19 2L30 11L19 20Z',null,paper,2.8)
  label('思无界',65,12,18,paper)
  end()
}
