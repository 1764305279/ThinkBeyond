// Panoramic beach and hand-lettered title. Coordinates are in logical canvas units.
function cloud(x,y,size) {
  group(x,y,size,0,()=>{
    shape('M-112 9Q-104 -8 -79 -6Q-77 -33 -50 -31Q-38 -71 4 -62Q26 -60 34 -34Q65 -49 82 -14Q102 -15 118 5Q90 14 -112 9Z','#c0f2f4')
    shape('M-128 2Q-108 -16 -87 -12Q-79 -38 -50 -35Q-40 -82 11 -66Q28 -60 33 -40Q64 -56 83 -18Q117 -23 133 -3L66 -1Q45 -18 18 -5Q-16 -30 -48 -4Z','#fffef3')
    oval(-84,16,50,4,'#fffef3')
    oval(113,9,28,3,'#fffef3')
  })
}
function glitter(x,y,k,col=milk) {
  group(x,y,k,0,()=>shape('M0 -19Q2 -1 14 0Q2 1 0 19Q-1 1 -14 0Q-1 -1 0 -19Z',col))
}
function palm(x,y,size,mirror,wind) {
  group(x,y,size,0,()=>{
    if(mirror)c.scale(-1,1)
    shape('M-24 10Q-56 -148 49 -220L63 -208Q-10 -112 21 10Z','#a66344',4,'#5e5141')
    shape('M-7 -2Q-35 -130 51 -212L60 -208Q-14 -105 15 3Z','#e39957')
    line('M-20 -33L9 -41M-23 -71L7 -77M-13 -109L13 -113M1 -146L24 -145M24 -181L42 -176',6,'#975037')
    group(56,-212,1,wind,()=>{
      const leaf=()=>{
        shape('M0 0C31 -74 137 -85 166 12Q132 -1 114 -3L98 -23L99 -4L67 -8L54 -28L54 -8Q24 -11 0 0Z','#13896e',4,'#126e62')
        shape('M3 -3Q69 -90 160 5Q106 -96 24 -36Z','#76cc55')
        line('M6 -5Q67 -56 146 -6',3,'#b5e85a')
      }
      group(0,0,1.02,-0.74,leaf)
      group(0,0,1.04,0.3,leaf)
      group(0,0,0.9,1.12,leaf)
      c.scale(-1,1)
      group(0,0,0.84,-0.97,leaf)
      group(0,0,1.05,-0.23,leaf)
      group(0,0,0.94,0.65,leaf)
      oval(14,8,15,18,'#9c5132',3,'#5b4e36')
      oval(-7,14,14,18,'#c5743c',3,'#5b4e36')
    })
  })
}
function island(x,y,size) {
  group(x,y,size,0,()=>{
    shape('M-163 4Q-107 -53 -79 -42L-42 -109Q-17 -151 10 -124L44 -63L72 -81Q95 -97 111 -54L172 5Z','#48b5b6')
    shape('M-41 -106Q-20 -146 6 -122L43 -62L69 -79L53 -12L18 -35L8 -82L-11 -53L-27 -99Z','#83d6bb')
    shape('M-190 6Q-169 -21 -128 -13Q-118 -46 -84 -27Q-55 -56 -25 -24Q15 -32 25 -16Q48 -42 80 -25Q100 -41 118 -17Q139 -13 154 3Z','#22a086')
    shape('M-184 5Q-165 -21 -126 -12Q-109 -42 -84 -21Q-135 -24 -121 4Z','#8dd86a')
    oval(0,4,206,7,'#ffecaa')
    palm(111,-4,0.4,false,0.09)
    palm(90,-1,0.3,true,0.03)
  })
}
function sail(x,y,r,color) {
  group(x,y,r,0,()=>{
    shape('M-37 0H35L22 12H-16Z','#325a6b')
    line('M0 -74V0',3,'#24536a')
    shape('M-5 -70Q-34 -34 -32 -7L-5 -6Z',milk)
    shape('M4 -62L34 -8L4 -6Z',color)
    line('M-46 13H16M18 17H55',3,'white')
  })
}
function scallop(x,y,r,a) {
  group(x,y,r,a,()=>{
    oval(1,9,31,6,'#df9250')
    shape('M-8 11Q-38 -1 -28 -14Q-23 -24 -13 -21Q-5 -38 7 -26Q26 -32 25 -15Q39 -4 11 12Z','#ff9783',4,'#913f3e')
    line('M-19 -13L-5 6M-3 -19L0 5M14 -18L5 4',4,'#ffe2a6')
  })
}
function wave(w,y,amp,offset,color) {
  const p=new Path2D()
  p.moveTo(0,y+amp*3+20)
  for(let x=-200+offset%160;x<w+240;x+=160) {
    const u = x + 80
    p.lineTo(x,y)
    p.quadraticCurveTo(x+40,y+amp,u,y)
    p.quadraticCurveTo(u+35,y-amp,x+160,y)
  }
  p.lineTo(w+200,y+amp*3+20)
  shape(p,color)
}
function beach(w,h,floor,s,poster) {
  const t=s.tick/60, travel=poster?0:s.distance
  const section=s.section
  const horizon=floor-(poster?147:143)
  const shore=floor-(poster?65:62)
  const sky=[['#21bff6','#70e5fd','#fff8cc'],['#42b6f8','#abdfee','#ffedb4'],['#f89390','#ffc17f','#fff2ac']][section]
  c.fillStyle=fade(0,horizon,...sky)
  c.fillRect(0,0,w,h)
  const sunX = w/2+(poster?(w>h?367:173):w*0.21), sunY=horizon*(poster?0.41:0.53)
  const radius=poster?116:61
  if (poster) {
    group(sunX,sunY,1,0,()=>{
      for (let i=0;i<24;i++) {
        c.rotate(tau/24)
        shape('M5 -110L-41 -1600L66 -1600Z','#fffbd01c')
      }
    })
  }
  oval(sunX,sunY,radius+23,radius+23,'#fff3b330')
  oval(sunX,sunY,radius+11,radius+11,'#fff4a24a')
  oval(sunX,sunY,radius,radius,fade(sunY-radius,sunY+radius,'#fffdaa','#ffdc46','#ffad45'),6,'#fffbdc')
  for(let i=0;i<Math.ceil(w/322)+1;i++) {
    const x=((i*382+111-travel*0.035-t*4)%(w+410)+w+410)%(w+410)-185
    cloud(x,horizon*(0.31+0.43*((i*37)%13)/13),0.6+(i*5%7)*0.095)
  }
  for(let i=0;i<5;i++) {
    const x=w*0.43+104*sin(130*i)+sin(t*0.3)*26
    group(x,horizon*(0.19+0.16*(i%3)),0.42+0.13*(i%3),0.2*sin(i),()=>{
      line('M-16 -4Q-4 -6 0 3Q4 -6 15 -6',3,'#2885a6')
    })
  }
  for(let i=-1;i<Math.ceil(w/840)+1;i++) {
    const x=i*840-(travel*0.088%840)
    island(x+60,horizon,poster?1.21:0.82)
    sail(x+587,horizon+11+2*sin(t*1.7),0.66,red)
  }
  if(poster) island(w-30,horizon+4,1.03)
  c.fillStyle=fade(horizon,shore,'#138bc3','#19d0df','#60e9db')
  c.fillRect(0,horizon+5,w,h-horizon)
  for(let i=0;i<82;i++){
    const x=(i*229%1213)/1213*w+7*sin(t+i)
    const y=horizon+12+(i*67%109)/109*(shore-horizon-14)
    if(i%7===0)glitter(x,y,0.36+0.15*sin(t*3+i))
    else oval(x,y,5+i%22,1+i%2,'#c3fcff99')
  }
  const tide=sin(t*1.8)*4
  wave(w,shore-11+tide,11,-travel*0.18+15*t,'#aefff2')
  wave(w,shore+tide,16,-travel*0.23+18*t,'white')
  wave(w,shore+14+tide,17,-travel*0.23+18*t,'#efaf59')
  c.fillStyle=fade(shore+17,h,'#ffdf8c','#ffedab','#ffd172')
  c.fillRect(0,shore+21,w,h-shore)
  for(let i=0;i<105;i++) {
    const x=(i*79.57%w-travel%w+w)%w
    const y=(i*197%227)/227*(h-shore-34)+shore+32
    oval(x,y,2+i%5,1+i%2,i%3?'#e99d4059':'#fff7d6')
  }
  if(poster){
    const k = Math.min(1.5,w/930)
    group(-26,shore+29,k,0.05,()=>palm(0,0,1.05,false,sin(t*1.1)*0.05))
    group(w+33,shore+49,k,-0.08,()=>palm(0,0,1,true,0.07*sin(t)))
    scallop(w*0.12,h-57,0.85,-0.24)
    star(w-104,h-47,29,-0.4,'#ff8154','#c65a39')
    scallop(w-48,h-85,0.58,0.36)
    group(39,h-23,1.24,0.15,()=>crab(0.06*sin(t*7)))
  } else {
    for(let i=-1;i<Math.ceil(w/780)+1;i++) {
      const x=i*780-(travel%780)
      scallop(x+173,floor+62,0.45,-0.26)
      star(x+510,floor+82,12,-0.43,'#ff9365','#b46035')
      group(x+351,floor-25,0.68,-0.1,()=>{
        shape('M-34 -14H12V-26L43 0L12 26V14H-34Z','#fff8d6')
      })
    }
    // The finish line is the edge of the water. Reveal the sea ahead of the runner.
    const edge=heroX+s.finish-s.distance
    if(edge < w+110) {
      const p=new Path2D()
      p.moveTo(edge+134,shore-32)
      p.quadraticCurveTo(edge+27,shore+2,edge,floor)
      p.quadraticCurveTo(edge-14,floor+40,edge-160,h+30)
      p.lineTo(w+200,h+30)
      p.lineTo(w+200,shore-32)
      line(p,17,'white')
      shape(p,fade(shore,h,'#45e0de','#16b0d5'))
      for(let i=0;i<16;i++) oval(edge+36+i*81%430,floor+sin(t*2+i)*30+6*i,12,3,'#fff9')
    }
  }
}

// Each stroke is a hand-drawn centre line, printed in five passes like a sticker.
const letters=[
  'M14 34L38 7M33 17L72 14L53 35M21 38L22 74M23 38L83 34L80 68L24 71M25 54L78 52M50 36L50 82Q51 94 86 87L91 78',
  'M10 9L22 22M7 42L23 39L19 73M8 87L22 76Q42 92 94 85M35 20L91 16M39 34L40 52L85 49L85 32L40 34M61 6L61 76M57 52L34 73M67 50L91 67',
  'M19 28Q24 4 54 7Q85 7 81 31Q80 42 62 51Q46 56 47 65M46 87L47 89',
  'M13 20L44 11M8 41L93 33M32 18L32 90L19 85M10 68L46 52M58 7Q56 63 85 87L92 71M87 47Q75 69 49 85M76 9L86 17',
  'M9 12L17 20M7 38L24 29M30 6L29 43M43 21L92 16M67 5L67 37M45 40L89 37M48 45L53 53M7 61L94 55M39 62L9 80M33 69L32 92L54 83M52 61Q66 84 94 86M85 66L71 76',
  'M31 7L20 24M10 26L11 88M11 26L42 23L41 81L13 84M12 54L40 52M68 6L52 36M64 23L92 20L89 73Q88 97 66 87M60 47L72 60',
  'M50 7L46 59M43 84L43 87'
]
const type = [
  [-172,-123,1.19,-0.12,0],[-42,-131,1.19,0.065,1],[85,-147,1.32,0.16,2],
  [-240,-1,1.28,-0.1,3],[-100,-8,1.31,0.023,4],[37,-20,1.34,-0.07,5],[172,-26,1.38,0.08,6]
]
function logo() {
  const press = (width,dy,col)=>{
    for(const [x,y,size,angle,i] of type) group(x,y+dy,size,angle,()=>{
      c.transform(1,0,-0.085,1,0,0)
      const thick=i===6||i===2?21:10.9
      line(letters[i],width+thick,col || (i===6||i===2?'#ff5140':i<3?milk:yellow))
    })
  }
  press(32,10,milk)
  press(32,0,milk)
  press(24,12,ink)
  press(24,0,ink)
  press(13,0,ink)
  press(1.5,3,'#b66b27')
  press(0,0)
  group(-219,-111,1,0.04,()=>{
    shape('M22 18L-30 -19L-40 4L9 31ZM6 43L-47 33L-41 55L3 57Z',yellow,6)
  })
  group(234,-95,0.87,-0.19,()=>{
    shape('M-16 -21L18 -51L3 -15L35 -26L-1 30L7 -2L-20 4Z',yellow,6)
  })
  glitter(-208,-25,1.22)
  glitter(165,-10,0.91)
}
