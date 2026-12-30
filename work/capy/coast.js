// Draw in game coordinates. The static coast is cached at the current pixel density.
const TAU = Math.PI * 2
const ink = '#222438', white = '#fffef4'
const font = '"Noto Sans SC","Microsoft YaHei","PingFang SC",sans-serif'
let c
function at(x, y, angle, scale, draw) {
  c.save()
  c.translate(x, y)
  c.rotate(angle)
  c.scale(scale, scale)
  draw()
  c.restore()
}
function paint(path, fill, line, width) {
  if (fill) { c.fillStyle = fill; c.fill(path) }
  if (line) {
    c.lineCap = c.lineJoin = 'round'
    c.strokeStyle = line
    c.lineWidth = width
    c.stroke(path)
  }
}
function path(d, fill, line, width = 3) { paint(new Path2D(d), fill, line, width) }
function stroke(d, line = ink, width = 3) { path(d, null, line, width) }
function oval(x, y, rx, ry, fill, line, width = 3, a = 0) {
  const p = new Path2D()
  p.ellipse(x, y, rx, ry, a, 0, TAU)
  paint(p, fill, line, width)
}
function box(x, y, w, h, r, fill, line, width = 3) {
  const p = new Path2D()
  p.roundRect(x, y, w, h, r)
  paint(p, fill, line, width)
}
function gradient(y, h, ...colors) {
  const g = c.createLinearGradient(0, y, 0, y + h)
  colors.forEach((col, i) => g.addColorStop(i / (colors.length - 1), col))
  return g
}
function label(txt, x, y, size, color, weight = 900, border = null, width = 4) {
  c.font = weight + ' ' + size + 'px ' + font
  c.textBaseline = 'middle'
  c.textAlign = 'center'
  if (border) {
    c.lineWidth = width
    c.lineJoin = 'round'
    c.strokeStyle = border
    c.strokeText(txt, x, y)
  }
  c.fillStyle = color
  c.fillText(txt, x, y)
}
function rng(seed) {
  return () => { seed = (Math.imul(1664525, seed) + 1013904223) >>> 0; return seed / 4294967296 }
}
function sparkle(x, y, size, color, angle = 0) {
  at(x, y, angle, size / 10, () => path('M0 -13 Q1 -1 10 0 Q1 1 0 13 Q-1 1 -10 0 Q-1 -1 0 -13', color))
}

function cloud(x, y, s, dusk) {
  at(x, y, 0, s, () => {
    const bright = dusk ? '#fff1c8' : '#fffeef'
    const shade = dusk ? '#ffb59e' : '#b4ecfd'
    const shape = 'M-198 0 Q-196 -12 -163 -13 Q-161 -37 -121 -30 Q-124 -59 -86 -57 C-81 -111 -43 -133 -3 -117 C33 -175 113 -151 108 -85 Q143 -86 143 -52 C183 -61 203 -41 209 -27 Q244 -29 268 -2Z'
    path(shape, bright)
    path('M-194 0Q-148 -17 -104 -10 Q-107 -32 -64 -30 C-76 -54 -42 -80 -15 -66 Q2 -104 51 -89 C80 -81 77 -64 78 -47 Q104 -58 123 -26 Q171 -39 179 -10 L263 0Z', shade)
    path('M-93 -52 Q-64 -90 -25 -79 Q-48 -96 -78 -82Z M42 -123 Q76 -134 95 -94 Q76 -112 42 -123', shade)
    path('M-140 0 Q-109 -17 -45 -13 Q-21 -48 7 -30 C40 -64 86 -56 104 -23 Q130 -23 138 -11 Q170 -15 243 0Z', bright)
    oval(-72, -11, 169, 4, bright)
    oval(128, -2, 180, 4, bright)
    oval(192, -56, 42, 4, bright)
    oval(148, -69, 14, 3, bright)
  })
}

function palm(x, y, scale, mirror = 1) {
  at(x, y, 0, scale, () => {
    c.scale(mirror, 1)
    path('M-5 0 Q-7 -42 23 -72 Q4 -35 7 0Z', '#976448', '#275563', 2)
    path('M0 -4 Q-3 -38 22 -69 Q1 -35 7 -4', '#eb9c50')
    for (let i = 0; i < 4; i++) stroke('M' + (i * 2 - 3) + ' ' + (-9 - i * 10) + ' l8 3', '#704535', 2)
    for (const [r, size] of [[-2.8, 0.8], [-2, 0.88], [0.2, 1], [0.85, 0.64], [-0.6, 0.87], [2.5, 0.8]]) {
      at(22, -68, r, size, () => {
        path('M0 0Q22 -27 53 2L37 -1L36 -8L33 -1L21 0L17 -6L17 1Z', '#158c6c', '#176960', 2)
        path('M0 0Q22 -27 53 2Q24 -12 0 0', '#a6de3d')
      })
    }
    oval(24, -65, 5, 5, '#d18a32', '#623f31', 1.8)
  })
}
function island(x, y, scale, beacon) {
  at(x, y, 0, scale, () => {
    const rand = rng(88)
    oval(0, 4, 156, 5, '#ffffffa0')
    oval(0, 2, 147, 5, '#1786ac')
    if (beacon) {
      palm(52, -23, 0.75)
      palm(-58, -18, 0.53, -1)
      at(-12, -33, 0, 1, () => {
        const outline = '#395270'
        path('M-22 0L-14 -87H14L22 0Z', '#fffce1', outline, 2)
        path('M-20 -18 L-18 -39 L18 -39 L20 -18Z M-16 -62L-14 -85H14L16 -62Z', '#ff5943')
        path('M4 -86L7 0H21L14 -86Z', '#59347333')
        box(-6, -15, 11, 18, 5, '#416581')
        for (const j of [-30,-50,-72]) box(-5, j-4, 6, 10, 3, outline)
        box(-21, -91, 42, 6, 2, '#50718b', outline, 2)
        box(-12, -111, 24, 20, 1, '#ffe559', outline, 2)
        box(-8, -109, 6, 15, 2, white)
        stroke('M4 -110V-91 M-20 -92V-99H20V-92 M0 -118V-133', outline, 2)
        path('M-18 -110Q-13 -123 0 -123 Q13 -123 18 -110Z', '#ff5943', outline, 2)
        path('M1 -132L23 -127L1 -124Z', '#ff5638')
      })
    } else {
      palm(-25, -31, 1.1, -1)
      palm(23, -23, 0.8)
    }
    path('M-137 0L-105 -19L-82 -15L-55 -36L-4 -40L46 -34L80 -16L108 -17L130 0Z', '#48868c')
    for (let i = 0; i < 28; i++) {
      const a = rand()*198-99, b = -33+Math.abs(a)*0.23-rand()*10
      oval(a,b,16,11,'#128e73')
      oval(a,b-5,13,7, i%3 ? '#59c750' : '#a2dd3e')
    }
    for (let i = 0; i < 18; i++) {
      const a = i*14-126, h = 7+rand()*15
      at(a,0,0,1,()=> {
        path('M-14 1L-9 -'+h+'L5 -'+(h+2)+'L15 0Z', '#407488')
        path('M-14 0L-9 -'+h+'L5 -'+(h+2)+'L-1 -4Z','#85b0a2')
      })
    }
    path('M-125 0Q-92 -13 -54 -5Q-12 -21 31 -10Q42 -6 102 0Z', '#ffe691')
  })
}
function boat(x, y, scale) {
  at(x,y,0,scale,()=>{
    stroke('M0 0V-68','#37768a',2)
    path('M-4 -63Q-10 -30 -34 -10H-4Z M4 -56Q28 -43 31 -13L4 -10Z', white)
    path('M4 -55Q16 -50 22 -36L4 -32Z M-4 -30L-17 -27L-24 -20L-4 -24Z', '#ff604b')
    path('M-42 -7 Q-22 -2 36 -7L27 2H-32Z','#db4643')
    oval(0,3,51,2,'#ffffffd9')
  })
}
function shell(x,y,s,rot) {
  at(x,y,rot,s,()=>{
    oval(0,5,13,4,'#b465364d')
    path('M-5 7Q-19 -1 -12 -6 Q-9 -11 -5 -9 Q-1 -15 4 -10 Q10 -11 11 -5 Q17 -1 6 6 Q8 11 0 8 Q-8 11 -5 7Z','#fff3c9','#c47748',1.4)
    stroke('M-3 4L-8 -4M0 4L-1 -8M3 4L7 -5','#ff9f79',2)
  })
}
function starfish(x,y,s,r) {
  at(x,y,r,s,()=>{
    const p='M0 -19Q3 -20 5 -7Q6 -5 18 -6Q23 -3 10 4Q8 6 13 16Q10 20 0 10Q-1 9 -12 16Q-18 17 -10 4Q-22 -4 -19 -6L-6 -6Q-4 -17 0 -19Z'
    path(p, '#ff7050', '#c75134', 2)
    for(let i=0;i<5;i++)at(0,0,i*TAU/5,1,()=>{
      oval(0,-7,1.5,2,'#ffe796')
      oval(0,-12,1,1.3,'#ffe796')
    })
    oval(0,0,3,3,'#ffb157')
  })
}

// Broad split leaves, coconuts and hibiscus framing the edges of the screen.
function frond(x, y, tilt, scale, flip = 1) {
  at(x,y,tilt,scale,()=>{
    c.scale(flip,1)
    const d='M0 0Q80 -80 206 -2L183 -3L155 -21L172 -1L146 1L119 -24L132 3L109 9L83 -20L94 13L72 19L50 -13L57 22L35 23L22 2L22 23L0 31Z'
    path(d,gradient(-40,69,'#b0e536','#48b739','#007362'),'#086053',3)
    path('M0 0Q89 -56 206 -2Q115 -34 0 13Z','#d2f15a')
    stroke('M0 10Q93 -45 199 -3','#187659',3)
  })
}
function flowers(x,y,s,flip) {
  at(x,y,0,s,()=>{
    c.scale(flip,1)
    for(let i=0;i<8;i++){
      at(0,0,-1.28+i*0.22,0.7+(i%3)*0.24,()=>{
        path('M0 0 Q42 -57 117 0Q46 36 0 0', i%2?'#138562':'#16a472','#065e56',3)
        path('M0 0Q42 -57 117 0Q67 -16 0 0',i%2?'#80d73b':'#45bf43')
        stroke('M0 0 Q65 -16 106 -2','#017459',2)
      })
    }
    for(const [a,b,r] of [[42,-52,1],[87,-20,0.64]]){
      at(a,b,0,r,()=>{
        for(let i=0;i<5;i++)at(0,0,i*TAU/5,1,()=>{
          path('M0 2C-28 -15 -14 -42 1 -30C18 -39 23 -12 0 2Z','#ff5050','#a53343',2)
          path('M0 2Q-12 -19 -7 -24L2 -16L10 -23Z','#ff8a5c')
        })
        stroke('M1 1Q-2 -16 19 -17','#ffdf53',4)
        oval(18,-18,5,5,'#ffe833','#bf581b',1)
      })
    }
  })
}
function coast(view,level) {
  const rand=rng(168)
  const {left,right,top,bottom}=view
  const dusk=level===4 || level===6
  const sky=dusk ? ['#6561cb','#f490a0','#ffcf8a','#ffedb2'] :
    level===2 || level===5 ? ['#2186ef','#43bffb','#85e6ff','#fffcc3'] : ['#118ce7','#39c7fa','#89e9ff','#edffec']
  box(left,top,right-left,416-top,0,gradient(top,407-top,...sky))
  const sunX=level%2===0?366:790, sunY=182
  const glow=c.createRadialGradient(sunX,sunY,18,sunX,sunY,145)
  glow.addColorStop(0,'#ffffe3aa')
  glow.addColorStop(1,'#fff8bf00')
  oval(sunX,sunY,148,148,glow)
  oval(sunX,sunY,42,42,'#fffee0bd')
  oval(sunX,sunY,36,36,'#fffed9')
  for(let i=0;i<10;i++)at(sunX,sunY,i*TAU/10,1,()=>stroke('M0 -55V-62','#fffeedc9',4))
  for(let i=0;i<10;i++){
    const x=rand()*1600-165,y=rand()*220+84
    at(x,y,-0.08,rand()+0.5,()=>path('M-80 2Q-12 -10 24 -4L91 -4L21 2Z','#ffffff62'))
  }
  for(const [x,y,s] of [[-100,388,1.35],[250,402,0.7],[423,382,0.66],[740,412,0.85],[1070,389,0.68],[1375,381,1.48]]) cloud(x,y,s,dusk)
  cloud(52,206,0.44,dusk)
  cloud(1150,182,0.44,dusk)
  cloud(518,215,0.27,dusk)
  path('M-400 430V271Q-241 310 -166 284 Q-93 248 60 344 Q161 315 234 376 Q293 345 390 403 L820 403 Q976 370 1042 381Q1244 271 1330 333L1650 247V430Z',dusk?'#be85ab':'#76d4e4')
  path('M-500 416V335Q-182 280 -40 362 Q39 300 193 383 Q251 363 337 404L880 404Q996 352 1087 395 Q1219 330 1380 365L1600 321V416Z',dusk?'#967ac0':'#4fbacd')
  box(left,405,right-left,150,0,gradient(405,127,...(dusk?['#586acd','#588fcb','#61cec9','#cdedd9']:['#078ec8','#0dbde1','#35dfdf','#aef7de'])))
  stroke('M-400 405H1700','#fffddc',2)
  island(481,422,0.81,true)
  island(60,435,1.23,false)
  island(1303,426,1.02,false)
  boat(673,437,0.65)
  for(let i=0;i<240;i++){
    const x=rand()*1800-250,y=406+rand()*114,w=rand()*64+2
    oval(x,y,w,rand()*2+0.5,['#ffffff54','#ffffff96','#128bbe36','#89ffea96'][i%4])
  }
  for(let i=0;i<40;i++)oval(sunX+(rand()-0.5)*110,410+rand()*84,rand()*24+2,1.6,'#fffad4a8')
  const shore='M-410 520 Q-130 503 174 524 T523 522 Q640 508 764 523 T1082 519 Q1290 501 1710 528V1500H-410Z'
  c.save()
  c.translate(0,-9)
  path(shore,'#f5fffa')
  c.restore()
  path(shore,gradient(514,246,'#f7c178','#ffdf89','#ffd073','#ffac52'))
  stroke('M-240 529Q-70 514 184 537T538 534 Q690 517 805 540T1110 532Q1240 514 1590 536','#fff1bc',6)
  for(let i=0;i<490;i++){
    const y=540+rand()*Math.max(220,bottom-536),x=rand()*1780-250
    oval(x,y,rand()*5+1,rand()*1.9+0.6,i%3?'#cf742b47':'#fff3adbc')
  }
  for(const [x,y,s,r] of [[386,628,0.8,0.4],[698,558,0.56,-0.1],[1036,669,0.95,0.7],[76,608,0.7,-0.5],[1195,551,0.8,0.3],[322,696,0.68,0.3]]) shell(x,y,s,r)
  starfish(1125,647,1.02,0.4)
  starfish(455,559,0.67,-0.4)
  starfish(196,653,0.78,0.18)
  if(view.portrait) return
  frond(left-12,top+122,-0.18,0.92)
  frond(left-14,top+82,0.92,0.9)
  frond(left-12,top+57,0.36,1.12)
  frond(right+12,top+96,0.06,1.03,-1)
  frond(right+20,top+72,-0.88,1.14,-1)
  frond(right+17,top+63,-0.34,1.31,-1)
  flowers(left-18,bottom+9,1.16,1)
  flowers(right+20,bottom+10,1.34,-1)
}
