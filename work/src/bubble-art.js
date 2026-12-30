// Original vector artwork. Geometry is in a 1200 x 750 design space.
// The same puppets, props and paint functions are used on the title and in play.
const bubbleArt = (() => {
  const tau = Math.PI * 2, sin = Math.sin, cos = Math.cos
  const ink = '#13496f', cream = '#fff8dc'
  let c
  function gradient(g, stops) {
    stops.forEach((v,i) => g.addColorStop(i/(stops.length-1), v))
    return g
  }
  const down = (a,b,...colors) => gradient(c.createLinearGradient(0,a,0,b), colors)
  const glow = (x,y,r,...colors) => gradient(c.createRadialGradient(x,y,0,x,y,r), colors)
  function at(x,y,s,angle,paint,sy=s) {
    c.save()
    c.translate(x,y)
    c.rotate(angle)
    c.scale(s,sy)
    paint()
    c.restore()
  }
  function fill(p,f,s,w) {
    if (f) { c.fillStyle=f; c.fill(p) }
    if (s) { c.strokeStyle=s; c.lineWidth=w; c.stroke(p) }
  }
  function path(d,f,s,w=2) { fill(new Path2D(d),f,s,w) }
  function oval(x,y,rx,ry,f,s,w=2,angle=0) {
    const p=new Path2D()
    p.ellipse(x,y,rx,ry,angle,0,tau)
    fill(p,f,s,w)
  }
  const dot=(x,y,r,f,s,w)=>oval(x,y,r,r,f,s,w)
  function box(x,y,w,h,r,f,s,line=2) {
    const p=new Path2D()
    p.roundRect(x,y,w,h,r)
    fill(p,f,s,line)
  }
  function word(str,x,y,size,f,s,w=4) {
    c.font='1000 '+size+'px "Arial Rounded MT Bold","Microsoft YaHei UI","PingFang SC",sans-serif'
    c.textAlign='center'
    c.textBaseline='middle'
    if(s){c.lineWidth=w;c.strokeStyle=s;c.strokeText(str,x,y)}
    c.fillStyle=f
    c.fillText(str,x,y)
  }
  function sparkle(x,y,r,color='#fff') {
    at(x,y,r,0,()=>path('M0 -1 Q.09 -.12 .8 0 Q.09 .1 0 1 Q-.08 .1 -.8 0 Q-.08 -.12 0 -1',color))
  }
  function star(x,y,r,angle=0) {
    at(x,y,r/24,angle,()=>{
      path('M-5 -19 Q0 -30 5 -19 L10 -10 L21 -8 Q31 -7 23 1 L15 8 L17 19 Q18 28 9 23 L0 18 L-10 23 Q-19 28 -17 16 L-15 8 L-22 1 Q-31 -7 -20 -9 L-9 -10 Z',down(-22,22,'#fffd90','#ffcf30','#ff9221'),'#d66526',2.6)
      path('M-7 -8 L0 -19 M-18 -5 L-13 -6',null,'#fffbe4',3)
      dot(8,9,2,'#ff8725')
    })
  }
  function foam(x,y,r,pink=false,ghost=false) {
    at(x,y,r/50,0,()=>{
      const f=ghost?glow(-12,-17,70,'#ffffff08','#bdf8fe31','#cdfdffbb','#67d0ffac'):
        glow(-16,-21,74,...pink?['#ffead0','#ff7ebd','#df49b8','#994cef']:['#d6ffff','#21deff','#167cfb','#6f4de8'])
      dot(0,0,48,f,ghost?'#ffffffa6':pink?'#a23489':'#145bb7',2.6)
      path('M-43 -5 A44 44 0 0 1 39 -21',null,'#ffffffb6',3)
      path('M-40 14 C-18 53 24 44 42 7 C36 54 -26 62 -40 14',pink?'#ffcc73':'#81fffd')
      path('M-28 -24 Q-18 -36 -6 -36',null,'white',9)
      oval(-36,-10,3,5,'white',null,0,.4)
      oval(30,19,4,8,'#fff9fdcf',null,0,.62)
      if(!ghost) sparkle(15,-12,10,'#fff9b9')
    })
  }
  function goggles() {
    path('M-83 -32 Q-98 -41 -93 -54 Q-80 -91 0 -96 Q80 -91 93 -54 Q98 -41 83 -32 Q32 -55 0 -66 Q-32 -55 -83 -32', '#5b4d9c',ink,4)
    box(-20,-88,40,22,10,'#ffe359',ink,4)
    for(const n of [-1,1]) at(39*n,-75,1,.26*n,()=>{
      box(-35,-24,70,50,21,down(-24,25,'#fffc91','#ffa324'),ink,4)
      box(-28,-18,56,35,14,down(-17,18,'#205cb8','#2fbeec','#9dffff'),ink,3)
      path('M-22 3 L-10 -13 L5 -13 L-12 11 Z M-6 11 L11 -13 L17 -11 L0 11 Z','#ffffffa3')
      oval(18,-3,4,7,'#fff',null,0,.35)
    })
  }
  // Two articulated animals. The head, hands, feet, face and float ring
  // have independent transforms so that the silhouette reads at one tile.
  function mascot(x,y,size,rabbit,t,pose='idle',face=1) {
    const running=pose==='run', hurt=pose==='hurt', hero=pose==='hero'
    const wave=sin(t*3+(rabbit?1:0)), stride=running?sin(t*19):.25
    const fur=rabbit?['#ffd4df','#ff98b9','#f2659b']:['#b9fff2','#36dfcf','#09a6be']
    const edge=rabbit?'#872e65':'#114771'
    const light=rabbit?'#fff7ed':'#fff8da'
    at(x,y,size/220,(hero?(rabbit?.13:-.13):0)+stride*.04,()=>{
      for(const k of [-1,1]) {
        at(k*36,87-k*stride*9,1,k*-.25,()=>{
          oval(0,0,20,24,down(-22,24,...fur),edge,5)
          oval(0,6,13,13,light)
          for(const j of [-1,0,1])dot(j*7,-7+Math.abs(j)*2,2.6,light)
        })
      }
      oval(0,43,59,54,down(0,80,...fur),edge,5)
      oval(1,53,39,34,light)
      // Segmented inflatable with an orange seam and a glossy top.
      const ring='M-85 42 C-87 14 -54 14 -50 27 C-48 42 49 42 51 27 C55 14 88 17 85 43 C84 88 -86 90 -85 42Z'
      path(ring,down(22,76,'#fff99c','#ffbc29','#fb7526'),edge,5)
      for (const k of [-1,1]) {
        at(k*40,55,k,0,()=>{
          path('M-13 -15 Q-5 -3 -10 17 L9 13 Q17 -6 5 -20Z','#fffad4')
          path('M-9 -13 L4 -16',null,'white',4)
        },1)
      }
      oval(0,47,17,3,'#fffac4')
      for(const k of [-1,1]) {
        const raised=hero && (rabbit?k===1:k===-1)
        at(k*69,24,1,k*(raised?-2.46+wave*.13:running?-1.2+stride*k*.8:-.68),()=>{
          oval(0,15,18,30,down(-6,44,...fur),edge,4.5)
          oval(0,27,12,13,light)
        })
      }
      at(0,-20+wave*2,1,hero?wave*.035:0,()=>{
        for(const n of [-1,1]) at(n*(rabbit?40:64),rabbit?-67:-55,1,n*(rabbit?.35+wave*.07:.38),()=>{
          if(rabbit) {
            oval(0,-32,23,53,down(-83,4,...fur),edge,5)
            oval(0,-32,12,39,'#fa6488')
            oval(-10,-60,4,9,'#fff3f6')
          }else{
            dot(0,0,27,fur[1],edge,5)
            dot(0,1,16,'#0e94a8')
            oval(-9,-17,9,4,'#dffffc',null,0,-.4)
          }
        })
        const head='M-89 -4 C-91 -64 -47 -88 -1 -88 C50 -88 89 -57 89 -5 C105 69 44 79 0 79 C-43 79 -106 69 -89 -4Z'
        path(head,down(-92,78,...fur),edge,5)
        path('M-81 -22 Q-75 -70 -20 -78 Q-61 -64 -81 -22','#fff9')
        at(face*6,2,.96,0,()=>{
          path('M-77 22 Q-77 -26 -40 -31 Q-21 -36 0 -21 Q26 -39 46 -29 Q80 -20 77 22 C78 78 -75 83 -77 22',down(-31,64,'#ffffff',light,'#ffdda8'))
          for(const n of [-1,1]) {
            const ex=n*36, blink=!hero && (t+(rabbit?.65:0))%3.4<.11
            oval(n*55,26,15,8,'#ff9e9b')
            for(const m of [-1,1])path('M'+(n*55+m*4-1)+' 27 l2 -4',null,'#ffe3c9',2)
            if(hurt || blink || (hero&&rabbit&&n===1)) {
              path('M'+(ex-12)+' 10 q12 -14 24 0',null,'#312845',6)
            }else{
              oval(ex,6,11.5,15,down(-8,22,'#192543','#342244','#794261'), '#261f39',1.8)
              dot(ex-3,-.5,4.7,'white')
              dot(ex+4,12,2.3,'#ffefda')
              path('M'+(ex-8)+' -15 q7 -5 13 -3',null,edge,3.3)
            }
          }
          if(hurt)oval(0,29,9,10,'#652c4c',edge,2)
          else{
            path('M-15 23 Q0 27 15 23 Q12 43 0 43 Q-11 42 -15 23','#6d2b4a','#44253c',3)
            path('M-9 35 Q0 28 9 35 Q0 47 -9 35','#ff7e86')
            path('M-20 21 Q-10 27 0 18 Q11 28 20 21',null,'#41273e',3.8)
          }
          oval(0,15,7,5,rabbit?'#f85a85':'#38273f')
          oval(-2,13,2.3,1.5,'white')
        })
        if(rabbit) goggles()
        else{
          // Sprout-shaped curl and a little gold sea star.
          path('M-22 -84 Q-40 -112 -13 -105 L-5 -98 Q-3 -119 17 -110 Q26 -105 11 -87',fur[1],edge,4)
          path('M-19 -81 Q-5 -86 13 -83',null,fur[1],8)
          star(-64,-54,28,-.3)
          oval(44,-56,10,5,'#d1fff2',null,0,.52)
          dot(58,-44,4,'#cafff3')
        }
      })
    })
  }

  function palm(x,y,scale,flip=1) {
    at(x,y,scale*flip,0,()=>{
      path('M-4 190 Q54 80 2 0 L-11 0 Q25 79 -40 190Z',down(0,187,'#b16332','#ffbc51','#ce772e'),'#996636',4)
      for(let i=0;i<6;i++){
        const h=28+i*25, mid=sin((h+7)/175*Math.PI)*25-9
        path('M'+(mid-9-i)+' '+h+' q12 8 '+(17+i*2)+' 1',null,'#b97837',4)
      }
      for (const a of [-1.96,-1.31,-.62,.16,.82,1.51,2.15]) at(0,0,1,a,()=>{
        path('M0 0 Q-29 -104 116 -128 Q84 -118 65 -86 L53 -87 L59 -79 Q47 -70 41 -51 L26 -57 L35 -41 Q19 -26 0 0',down(-128,0,'#d9ff5e','#6ed72f','#0eaa7f'),'#139e7a',2.7)
        path('M0 0 Q13 -84 108 -124 Q28 -97 0 0','#eaff69')
      })
      for(const [a,b] of [[-12,6],[11,10],[1,-6]])dot(a,b,12,glow(a-3,b-5,15,'#ffdf63','#ef8c28','#b3582a'),'#8c633d',2.5)
    },scale)
  }
  function flower(x,y,s,hue=false) {
    at(x,y,s,.32,()=>{
      for(let k=0;k<5;k++)at(0,0,1,k*tau/5,()=>{
        oval(0,-14,11,16,down(-30,0,...hue?['#fff','#fff7c7','#ffc759']:['#ffb49f','#ff5870','#dc355b']))
        oval(-3,-21,3,5,'#fff5')
      })
      dot(0,0,7,'#ffc737')
      dot(-2,-2,3,'#fff5a2')
    })
  }
  function leaves(x,y,s,flip) {
    at(x,y,s*flip,0,()=>{
      for(let i=0;i<8;i++)at(0,0,1,-1.3+i*.43,()=>{
        const h=80+cos(i*3)*29
        at(0,0,h/100,.12,()=>{
          path('M0 0 Q-55 -32 0 -106 Q52 -45 0 0',down(-100,0,...i%2?['#bfea3a','#00b476','#008a82']:['#44ebae','#00a48b','#007686']),'#107d7a',2)
          path('M0 0 Q-1 -67 0 -94 Q9 -32 0 0','#edff85')
        })
      })
      flower(37,-16,.95)
      flower(-9,-35,.78,true)
      flower(59,10,.53,true)
    },s)
  }
  function cloud(x,y,s) {
    at(x,y,s,0,()=>{
      path('M-125 6 Q-119 -14 -82 -16 Q-72 -48 -44 -43 C-19 -121 56 -76 53 -39 Q88 -45 91 -12 Q120 -11 134 6Z',down(-83,6,'#fff','#fffef4','#baf1ff'))
      path('M-67 -26 Q-64 -39 -39 -38 Q-12 -97 32 -58 Q-1 -74 -23 -33Z','#ffffffad')
    })
  }
  function island(x,y,s,lighthouse) {
    at(x,y,s,0,()=>{
      if(lighthouse){
        path('M-35 -30 L-22 -147 L17 -147 L34 -30Z','#fff8ce','#338ca3',4)
        path('M-31 -66 L-26 -97 L25 -97 L28 -66Z','#ff6154')
        box(-24,-174,44,32,3,'#206f97','#146b96',3)
        box(-13,-170,24,22,4,'#ffeb76')
        path('M-36 -176 L-2 -204 L31 -176 Z M-32 -143 H29 V-129 H-32Z','#ff594e','#ad5050',3)
        dot(-3,-205,5,'#ffe260')
        box(-8,-120,12,16,6,'#2d8ab2')
      }
      palm(lighthouse?85:-12,-28,.65,-1)
      palm(-86,-21,.4)
      for(let i=-3;i<=3;i++)dot(i*32,-15,29+cos(i*7)*5,down(-48,10,'#bcf447','#1db778','#14998b'))
      oval(0,0,164,20,'#e9ffff')
      oval(0,-6,150,18,down(-22,10,'#fffead','#ffc36d'))
      oval(0,9,95,3,'#fff')
    })
  }
  function waves(y,h,alpha,offset) {
    for(let k=0;k<95;k++) {
      const x=(k*367.3+offset*(1+k%3))%1340-70
      const yy=y+((k*37.79)%h)
      oval(x,yy,8+k%11*2.8,1+k%3*.7,'rgba(224,255,255,'+(alpha*(.55+sin(k)*.4))+')')
    }
  }
  function lifeRing(x,y,s,a=0) {
    at(x,y,s,a,()=>{
      dot(0,0,34,null,'#14588c',24)
      dot(0,0,34,null,'#fff9dd',20)
      for(let n=0;n<4;n++)at(0,0,1,n*tau/4,()=>{
        path('M-13 -42 Q0 -46 13 -42 L8 -23 Q0 -26 -8 -23Z','#ff5346')
        path('M-6 -39 L4 -39',null,'#fff9',3)
      })
    })
  }
  function water(sky) {
    c.fillStyle=down(0,750,...sky?['#109cff','#5be7ff','#f8fff0','#2dcdea','#01abd6']:['#13bad3','#58eadb','#23c7e6','#0085cd'])
    c.fillRect(0,0,1200,750)
    if(sky) {
      c.fillStyle=glow(387,176,296,'#fffab7','#faffd541','#ffffee00')
      c.fillRect(0,0,1200,486)
      dot(354,181,66,'#fffbd5')
      cloud(200,219,1.28); cloud(14,263,1.4); cloud(405,284,.67)
      cloud(995,190,1.28); cloud(1182,232,1.45); cloud(792,257,.66)
      cloud(794,86,.48);cloud(502,95,.34)
      for(const [x,y,s] of [[256,115,1],[284,98,.65],[910,219,.8],[939,204,.58]])at(x,y,s,-.2,()=>path('M-12 -3 Q-4 -4 0 4 Q6 -4 15 -3',null,'white',4))
      c.fillStyle=down(352,750,'#26dcec','#15baed','#00b5da','#03a6e9','#2160d7')
      c.fillRect(0,352,1200,398)
      island(1060,379,.78,true)
      island(116,369,.7,false)
      palm(-14,165,1.23)
      palm(1213,130,1.18,-1)
      waves(365,383,.65,0)
      lifeRing(1090,537,1.55,.29)
      lifeRing(104,503,.85,-.4)
    } else {
      waves(15,729,.54,0)
      lifeRing(72,224,.84,.26)
      lifeRing(1131,551,1.06,-.7)
      island(-32,440,.48,false)
      island(1238,315,.59,true)
      leaves(21,747,1.6,1);leaves(1178,751,1.5,-1)
      leaves(4,32,1.3,1);leaves(1198,6,1.35,-1)
    }
  }
  function splash(x,y,s,flip) {
    at(x,y,s*flip,0,()=>{
      const d='M-196 9 Q-270 -65 -197 -45 C-271 -186 -208 -165 -154 -81 Q-168 -165 -99 -59 Q-62 -98 -6 -42 C49 -99 46 -64 50 -23 Q148 -149 139 -70 Q251 -131 195 -56 Q256 -77 218 -28 C300 -12 228 39 136 48 C-49 91 -227 51 -196 9'
      path(d,down(-138,45,'white','#89ffff','#17c5ff','#007fef'),'#e3ffff',8)
      path('M-185 -63 Q-158 -25 -51 -15 Q70 -2 149 -45 Q108 -5 164 -12 Q47 66 -98 29 Q-182 6 -185 -63','#90f7ff')
      path('M-141 -21 Q-37 27 95 -9 Q12 42 -109 7Z','white')
      for(const [a,b,r] of [[-178,-155,11],[-128,-112,6],[166,-120,15],[190,-155,8],[208,-92,12],[-201,-90,12],[-230,-10,13],[241,-66,8]]) {
        dot(a,b,r,'#76efff','white',3)
        dot(a-2,b-3,r*.35,'white')
      }
    },s)
  }
  // Rounded hand-lettered logotype. Paint each outline pass across all
  // glyphs before filling, so adjoining strokes share one silhouette.
  const glyphs = [
    'M9 12l11 8 M7 41l12 6 M9 89l12 -23 M46 8Q41 25 31 33 M44 20H90V54Q90 66 79 63 M42 39H69V56H39V77Q39 89 52 89H80Q91 89 92 78',
    'M52 5l-6 10 M27 53V18H80V35Q80 43 70 42 M47 32l7 4 M28 54H93V80Q93 93 83 91 M14 70V83H69V70 M42 58V81',
    'M10 34H90 M51 8 Q52 67 10 90 M53 43 Q61 73 91 89',
    'M29 7Q20 28 6 41 M20 29V91 M52 9Q45 31 35 41 M49 26H93 M58 27V92 M61 47H86 M61 69H86',
    'M21 9V53 M23 30H39 M9 55H38V85H9Z M44 40L92 30 M59 7Q60 66 81 87Q90 98 94 75 M79 10L85 16 M84 48Q72 74 48 88'
  ]
  function logo() {
    const letters=[
      [-155,-74,1.44,-.16,0],[-3,-88,1.54,.035,0],[151,-72,1.42,.15,1],
      [-126,59,1.22,-.12,2],[4,57,1.3,.02,3],[135,61,1.23,.12,4]
    ]
    for (const [dy,width,color] of [[12,39,'#073a8190'],[7,39,'#0b4793'],[0,37,'#fcffff'],[1,28,'#0e549c'],[5,18,'#14359a'],[0,17,''],[-3,9,'#ffffff45']]) {
      for(const [x,y,s,a,i] of letters)at(x,y+dy,s,a,()=>{
        c.transform(1,0,-.065,1,-46,-50)
        path(glyphs[i],null,color||down(0,100,...i<2?['#8bfff8','#24e8ff','#06bafe','#2981ff']:['#fff683','#ffe046','#ffad26','#ff701f']),width)
      })
    }
    star(-237,25,25,-.32);star(224,-124,28,.32)
    sparkle(-179,-140,20);sparkle(197,41,18)
    sparkle(-89,86,11);sparkle(87,-107,13)
  }
  function title(t) {
    for(const [x,y,r] of [[124,245,39],[192,175,17],[357,315,30],[878,280,31],[1054,135,31],[1100,187,14],[105,620,35],[977,661,24],[319,685,20],[1077,621,13]]) {
      foam(x+sin(t+x)*5,y+sin(t*1.5+y)*9,r,false,true)
    }
    for(const k of [-1,1]) {
      const x=600+336*k
      const bob=sin(t*2.3+k)*9
      splash(x,600-bob*.35,.89,-k)
      mascot(x,456+bob,k===1?306:331,k===1,t,'hero',-k)
      at(x,616,1,k*.05,()=>{
        path('M-171 -32 Q-87 16 -28 -27 Q7 -45 19 -11 Q103 -40 154 -13 Q119 -7 96 9 Q-45 49 -171 -32',down(-35,26,'#f3ffff','#61f4ff','#22befe'))
        path('M-85 -8 Q-57 0 -28 -23 Q5 -46 17 -12',null,'white',6)
      })
      foam(x+k*102,524+bob,56,k>0)
      sparkle(x+k*139,488+bob,14)
    }
    leaves(35,769,2.19,1);leaves(1163,768,2.2,-1)
    star(202,704,39,-.32);star(1090,669,29,.45)
    at(600,254+sin(t*1.8)*3,1.04,-.035,logo)
  }

  function portraitTitle(t) {
    for(const [x,y,r] of [[99,304,44],[160,252,13],[681,199,42],[614,282,15],[374,419,30],[66,987,33],[702,1092,48],[626,1210,16],[141,1160,20]]) {
      foam(x+sin(t+x)*5,y+sin(t+y)*9,r,false,true)
    }
    at(375,296,1.04,-.035,logo)
    for(const k of [-1,1]){
      const x=375+178*k, bob=sin(t*2+k)*8
      splash(x,721-bob*.35,.77,-k)
      mascot(x,589+bob,k>0?275:291,k===1,t,'hero',-k)
      foam(x+k*89,684+bob,61,k>0)
    }
    star(113,823,30,-.36);star(639,933,36,.25)
    leaves(26,1328,2,1);leaves(732,1322,2,-1)
    lifeRing(589,1257,1.12,.33)
    sparkle(334,491,17);sparkle(101,616,14)
  }
  const center = p => [192+(p%13)*68,132+Math.floor(p/13)*68]
  function crate(x,y) {
    at(x,y,1,0,()=>{
      box(-31,-27,62,61,9,'#97532860')
      box(-30,-34,60,60,8,down(-34,25,'#ffe68c','#f79939','#c15b24'),'#90431d',3)
      box(-25,-29,50,43,5,down(-29,14,'#a84f21','#e2802c'),'#ffcf52',3)
      for(let i=-1;i<=1;i++)path('M'+i*12+' -27 v40',null,'#8d481b',2)
      for(const a of [-1,1])at(0,-7,a,0,()=>{
        path('M-20 -18L20 17',null,'#984118',12)
        path('M-20 -20L20 15',null,'#ffbe48',9)
        path('M-19 -22L21 12',null,'#ffe189',2)
        for(const b of [-1,1]) dot(22*b,19*b-3,2.6,'#924223')
      },1)
      path('M-22 -32 H21',null,'#fff4b1',3)
      path('M-24 18 H24',null,'#ffb641',3)
    })
  }
  function reef(x,y,i,theme) {
    const night=theme==='neon',sea=theme==='sea'
    at(x,y,1,0,()=>{
      box(-32,-25,64,60,11,'#72633c55')
      box(-31,-34,62,63,12,down(-30,28,'#c9fdf2','#6fcbc6','#339ea6'),'#276d88',3)
      path('M-31 6 Q-19 11 -11 4 L12 8 L31 4 M-6 9 L-4 25',null,'#328998',3)
      path('M-27 13 Q-25 21 -19 21 M17 20 L21 17',null,'#afffee',3)
      box(-32,-38,64,47,13,down(-38,9,...night?['#f1b9ff','#ae6ff8','#7946ce']:sea?['#a3ffed','#35deca','#0ca59e']:['#e0fa71','#88d632','#31af5f']),night?'#624297':'#198466',3)
      path('M-27 -23 Q-27 -33 -15 -33 H17 Q23 -33 25 -28',null,'#ffffffa8',3)
      for (const [u,v] of [[-16,-17],[15,-11],[0,-22]])at(u,v,1,i*.33,()=>{
        path('M0 5 Q-10 2 -8 -5 Q0 -4 0 4 Q1 -7 9 -6 Q10 3 0 5','#fff67594')
      })
      if(i%3!==0)flower(i%4===0?-8:9,-14,.41,i%4===0)
    })
  }
  function prize(x,y,n,r) {
    at(x,y,r/25,0,()=>{
      dot(0,2,25,'#9c792b44')
      dot(0,0,24,['#36b4fd','#fc9664','#49cb88'][n-3],'white',3)
      if(n===3) {foam(6,-4,12);foam(-8,7,9)}
      if(n===4) path('M-6 -17 H10 L0 -3 H12 L-8 18 L-3 4 H-13Z','#fff161','#c66c27',2)
      if(n===5) {
        path('M-8 -14 L8 -9 L5 0 Q18 0 17 12 H-14 L-14 5Z','#fffbef',ink,2)
        path('M-6 -4 L2 -1 M-8 2 L1 5 M-12 8 H13',null,'#ffc137',3)
      }
    })
  }
  function beach(theme) {
    water(false)
    const sand={
      sky:['#fff1b6','#ffe59e','#eac069'],
      wood:['#dfffb0','#ccf99d','#86d588'],
      neon:['#846fbf','#7461b7','#615ca7'],
      sea:['#b5fcf4','#a2efed','#61cbd7']
    }[theme]
    box(136,78,928,662,24,'#eaffffbc')
    box(140,81,920,654,22,'#965125',ink,4)
    box(141,81,918,644,21,'#f6a949','#ffe790',4)
    for(let i=0;i<14;i++)for(const y of [82,711]){
      const x=146+i*65
      box(x,y,63,14,4,down(y,y+14,'#ffeb91','#ea9140'),'#c87536',1.5)
      dot(x+8,y+7,2,'#ae6c3b')
    }
    for(const x of [142,1043])for(let i=0;i<9;i++){
      box(x,97+i*68,15,66,4,'#ffbb58','#b76b2f',2)
      dot(x+8,107+i*68,2,'#ab612e')
    }
    box(156,96,888,616,7,sand[2],'#895539',3)
    for(let i=0;i<117;i++){
      const [x,y]=center(i)
      box(x-34,y-34,68,66,5,sand[i%2])
      path('M'+(x-27)+' '+(y-32)+' h54',null,'#ffffff56',2)
      for(let j=0;j<4;j++) {
        dot(x+25*sin(i*13+j*7),y+23*cos(i*29+j*19),1+j%2,sand[2]+'96')
      }
      if(i%7===5)at(x-14,y+13,.51,i*.35,()=>{
        path('M-9 3 Q-26 -8 -14 -12 Q-8 -22 -2 -18 Q4 -23 9 -15 Q25 -11 15 0 L3 8Z','#fff9','white',2)
        path('M0 5 L-8 -11 M2 6 L4 -13 M3 6 L11 -6',null,sand[2],2)
      })
    }
    for(const x of [149,1051])for(const y of [92,715]) {
      dot(x,y,15,'#ba703a','#864825',2)
      dot(x,y-3,13,'#ffe1a5','#ffce86',2)
      dot(x,y-3,8,null,'#db9357',2)
      dot(x,y-3,4,'#edac65')
    }
  }
  function heart(x,y,on) {
    at(x,y,1,0,()=>{
      path('M0 12 C-27 -4 -8 -19 0 -8 C8 -19 27 -4 0 12Z',on?down(-12,11,'#ff98ac','#ff405a','#ea295c'):'#9bb8ce',on?'#bc2152':'#7691ab',1.8)
      if(on)dot(-6,-5,2.5,'white')
    })
  }
  function hud(a,cfg,second,t) {
    for(const i of [0,1]){
      const x=i?731:158,p=a.players[i]
      box(x,12,311,55,26,'#146392','#125789',4)
      box(x,8,311,55,25,i?'#ffdee6':'#e6fffc','#fff',4)
      dot(x+32,35,31,i?'#ff83ad':'#24d2cf','white',4)
      mascot(x+32,38,46,i,t)
      word(i?(second?'2P':'电脑'):'1P',x+95,36,i&&!second?22:25,i?'#b53c68':'#087793')
      if(cfg.lives<=5) {
        for(let j=0;j<cfg.lives;j++)heart(x+156+27*j,35,j<p.hp)
      }else{
        heart(x+165,35,true)
        word(p.hp+' / '+cfg.lives,x+225,37,24,ink)
      }
      const bx=i?1109:90
      box(bx-32,326,64,134,24,'#075899ab','#cffff780',3)
      for (const [j,v] of [p.capacity-a.bubbles.filter(b=>b.owner===i).length,p.reach,p.boots].entries()) {
        prize(bx-11,351+42*j,j+3,15)
        word(v,bx+15,352+42*j,22,'#fff')
      }
    }
    const left=Math.max(0,Math.ceil(cfg.time-t))
    box(507,6,186,67,30,left<=10?'#e54f5d':'#0d6499','white',4)
    word(Math.floor(left/60)+':'+String(left%60).padStart(2,'0'),600,42,44,'white')
  }
  function danger(arena,b,t) {
    if (b.fuse>.84) return
    for(const d of [1,-1,13,-13])for(let k=1;k<=b.reach;k++){
      const p=b.at+d*k
      if(p<0 || p>=117 || (Math.abs(d)===1 && Math.floor(p/13)!==Math.floor(b.at/13)) || arena.tiles[p]===1)break
      const [x,y]=center(p)
      c.save()
      c.globalAlpha=.57+.32*sin(t*19)
      box(x-31,y-31,62,62,13,'#ff6d423b','#ff6649',3)
      c.restore()
      if(arena.tiles[p]===2)break
    }
  }
  function jets(arena,t) {
    const wet=new Set(arena.spray.map(s=>s.at))
    for(const s of arena.spray) {
      const [x,y]=center(s.at)
      const u=1-s.ttl/.38
      c.save()
      c.globalAlpha=Math.min(1,s.ttl*7)
      const r=21+sin(u*3)*8
      for(const d of [1,-1,13,-13]) {
        if(!wet.has(s.at+d) || (Math.abs(d)===1&&Math.floor((s.at+d)/13)!==Math.floor(s.at/13)))continue
        const dx=d%13*35, dy=Math.trunc(d/13)*35
        path('M'+x+' '+y+'l'+dx+' '+dy,null,'#e1ffff',2*r+6)
      }
      dot(x,y,r+4,'#efffff')
      dot(x,y,r,glow(x,y,r,'#bfffff','#45edf9','#1baefc'))
      for(let j=0;j<6;j++){
        const a=j*tau/6+t*3+s.at,dx=cos(a)*u*45,dy=sin(a)*u*47
        dot(x+dx,y+dy,2+(j%4),'#6cffff','white',1.5)
        if(s.broken)at(x+dx*1.42,y+dy*1.4-17*sin(u*3),1,a,()=>box(-5,-3,11,6,2,'#ffa441','#ae5524',1.5))
      }
      c.restore()
    }
  }
  function play(state,cfg,second,t) {
    const a=state.arena
    for(const [i,n] of a.tiles.entries()){
      const [x,y]=center(i)
      if(n===1)reef(x,y,i,cfg.theme)
      if(n===2)crate(x,y)
      if(n>=3) {
        oval(x,y+23,19,5,'#88540c40')
        prize(x,y-4+sin(5*t+i)*4,n,23)
        sparkle(x+17,y-18,6+sin(t*4+i)*3)
      }
    }
    for(const b of a.bubbles) {
      const [x,y]=center(b.at)
      danger(a,b,t)
      oval(x,y+22,26,9,'#17376747')
      const r=26+(b.fuse<.84?sin(t*22)*4:sin(t*7)*2)
      foam(x,y-3,r,b.owner===1)
      if(b.fuse<.84)word('!',x,y-3,30,'white','#e5442c',5)
      else star(x+1,y,9,t)
    }
    jets(a,t)
    for(let i=0;i<10;i++){
      const x=52+(i%2)*1060+sin(i*2)*31
      const y=109+i*61+sin(t+i)*5
      sparkle(x,y,3+3*(1+sin(t*2.6+i*2)))
    }
    const [one,two]=a.players,overlap=Math.hypot(one.x-two.x,one.y-two.y)<.76
    for(const [i,p] of a.players.entries()){
      const x=192+p.x*68+(overlap?(i?16:-16):0),y=132+p.y*68
      const active=p.x%1!==0 || p.y%1!==0
      oval(x,y+21,25,8,'#623f304c')
      if(p.inv>0)oval(x,y+15,31,13,null,'#fff',3)
      c.save()
      if(p.inv>0 && p.trap<=0)c.globalAlpha=.75+sin(t*24)*.23
      const size=overlap?52:66
      mascot(x,y-6-(active?4*Math.abs(sin(t*18)):0),size,i,t,p.trap>0?'hurt':active?'run':'idle',p.dir===3?-1:p.dir===1?1:0)
      if(p.trap>0)foam(x,y-11,40,i,true)
      c.restore()
      const top=Math.max(88,y-(i?59:54))
      at(x,top,1,0,()=>{
        path('M-13 0 H13 L0 11Z',i?'#ef447d':'#1677ff','#fff',2)
        box(-21,-18,42,21,8,i?'#dd3167':'#0876ea','white',2)
        word(i?(second?'2P':'CPU'):'1P',0,-7,15,'white')
      })
    }
    hud(a,cfg,second,state.time)
  }
  function paint(canvas,cfg) {
    const ctx=canvas.getContext('2d',{alpha:false})
    const bg=document.createElement('canvas')
    bg.width=canvas.width
    bg.height=canvas.height
    let intro,vertical=false
    function prepare(context) {
      c=context
      const scale=canvas.width/(vertical?750:1200)
      c.setTransform(scale,0,0,scale,0,0)
      c.lineCap='round'
      c.lineJoin='round'
    }
    const wideWidth=canvas.width,wideHeight=canvas.height
    return (state,second,t,portrait=false) => {
      if(intro!==!state || vertical!==portrait) {
        intro=!state
        if(vertical!==portrait) {
          vertical=portrait
          canvas.width=bg.width=vertical?1125:wideWidth
          canvas.height=bg.height=vertical?1998:wideHeight
        }
        prepare(bg.getContext('2d'))
        if(vertical) {
          at(-224,100,1,0,()=>water(true))
          c.fillStyle='#109cff'
          c.fillRect(0,0,750,101)
          c.fillStyle=down(849,1332,'#2160d7','#169cdf','#0ba4d7','#0369b1')
          c.fillRect(0,849,750,484)
          waves(863,459,.38,0)
          palm(-32,224,1.19);palm(793,220,1.2,-1)
        } else if(intro) water(true)
        else beach(cfg.theme)
      }
      prepare(ctx)
      c.drawImage(bg,0,0,vertical?750:1200,vertical?1332:750)
      if(state) play(state,cfg,second,t)
      else if(vertical)portraitTitle(t)
      else title(t)
    }
  }
  return {paint}
})()
