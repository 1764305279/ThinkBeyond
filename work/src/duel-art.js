// Local artwork for the two armoured fighters. All coordinates below are
// relative to the feet, in the same 960 x 540 frame as the other Canvas games.
const duelColors = [
 {dark:'#741637', mid:'#e3323d', bright:'#ff7542', edge:'#ffcf69', light:'#fff6b7'},
 {dark:'#273b88', mid:'#4177f6', bright:'#46d6ff', edge:'#88fcff', light:'#efffff'}
]
const duelInk = '#0c102a'
const duelPaths = new Map()

function armor(ctx, path, color, outline = 0) {
 if (!duelPaths.has(path)) duelPaths.set(path, new Path2D(path))
 const shape = duelPaths.get(path)
 ctx.fillStyle = color
 ctx.fill(shape)
 if (outline) {
  ctx.lineWidth = outline
  ctx.strokeStyle = duelInk
  ctx.stroke(shape)
 }
}

function aura(ctx, x, y, radius, color) {
 const glow = ctx.createRadialGradient(x, y, 0, x, y, radius)
 glow.addColorStop(0, color)
 glow.addColorStop(1, color.slice(0,7) + '00')
 ctx.fillStyle = glow
 ctx.fillRect(x-radius, y-radius, radius*2, radius*2)
}

function helmet(ctx, team, color) {
 if (team === 0) {
  // A swept flame crest over a split red helmet.
  armor(ctx,'M-15 6L-29 -6L-19 -6L-34 -24L-13 -18L-20 -30L4 -22L16 -12L13 2Z',color.dark,2.5)
  armor(ctx,'M-16 -5L-30 -21L-7 -14L-16 -27L4 -19L12 -12L-4 -8Z',color.bright)
  armor(ctx,'M-25 -18L-9 -13L-16 -13ZM-14 -26L5 -18L11 -12L-6 -19Z',color.edge)
 } else {
  // Frost's long, faceted plume and two blade-like ear fins.
  armor(ctx,'M-6 -12Q-32 -27 -40 0L-47 16L-29 5L-36 17L-20 6L-12 -3Z',color.dark,2)
  armor(ctx,'M-8 -13Q-27 -24 -38 1L-27 -6L-31 4L-17 -5Z',color.bright)
  armor(ctx,'M-12 -8L-7 -29L3 -17L4 -10Z',color.light,2)
 }
 armor(ctx,'M-17 -6L-8 -16L7 -17L18 -10L20 -4L16 3L15 10L9 15L-9 11L-16 5Z',duelInk,2.5)
 armor(ctx,'M-15 -6L-7 -15L7 -16L17 -10L20 -5L7 -6L-3 -2L-8 8L-14 5Z',team ? '#c7e6ff' : color.mid)
 armor(ctx,'M-13 -8L-6 -15L6 -16L15 -11L1 -12L-6 -8Z',team ? '#fff' : color.bright)
 armor(ctx,'M-7 -9L2 -12L-5 -2L-11 5Z',color.dark)
 armor(ctx,'M-2 -2L11 -4L19 -4L14 2L7 4Z',color.bright)
 armor(ctx,'M1 -2L18 -4L13 0L8 1Z',color.light)
 armor(ctx,'M-1 3L9 8L15 4L14 10L10 13L3 10Z','#3c4567')
 armor(ctx,'M5 7L10 9L15 5L11 11Z',color.mid)
 if (team) {
  armor(ctx,'M-15 4L-25 -24L-7 -11L-3 -3L-8 7Z','#d4eeff',2)
  armor(ctx,'M-22 -20L-9 -9L-6 -3L-12 -6Z',color.mid)
 }
 armor(ctx,'M-16 -3L-10 -6L-4 -2L-5 5L-12 7L-17 3Z',color.dark,1.5)
 armor(ctx,'M-13 -1L-9 -3L-7 0L-10 4L-14 2Z',color.edge)
 aura(ctx,12,-1,10,color.edge+'55')
}

function duelLeg(ctx, color, side, stride, lift) {
 const foot = side * 21 + stride
 const knee = side * 14 + stride * .58 + lift * .7
 const height = -24 - lift * .65
 ctx.lineJoin = 'round'
 ctx.lineCap = 'round'
 ctx.beginPath()
 ctx.moveTo(0,-42)
 ctx.lineTo(knee,height)
 ctx.lineTo(foot,-7-lift)
 ctx.strokeStyle = duelInk
 ctx.lineWidth = 17
 ctx.stroke()
 ctx.strokeStyle = side < 0 ? '#242546' : '#393c62'
 ctx.lineWidth = 11
 ctx.stroke()
 ctx.save()
 ctx.translate(foot,-lift)
 ctx.rotate(Math.atan2(knee-foot, -height-lift))
 armor(ctx,'M-8 -23L6 -24L7 -5L-6 -5Z',color.dark,2)
 armor(ctx,'M-7 -20L5 -23L6 -16L-4 -13Z',color.mid)
 armor(ctx,'M-6 -18L5 -21L5 -19L-4 -16Z',color.edge)
 ctx.restore()
 ctx.save()
 ctx.translate(foot,-lift)
 armor(ctx,'M-7 -10L4 -10L13 -5L14 0H-9Z','#252640',2)
 armor(ctx,'M-7 -3H11L13 -1H-7Z',color.bright)
 armor(ctx,'M4 -9L11 -6L3 -6Z',color.light)
 ctx.restore()
}

function duelArm(ctx, color, side, handX, handY) {
 const shoulder = side*12
 ctx.beginPath()
 ctx.moveTo(shoulder,0)
 ctx.lineTo((shoulder+handX)*.5-6,Math.max(4,handY)+10)
 ctx.lineTo(handX,handY)
 ctx.strokeStyle = duelInk
 ctx.lineWidth = 16
 ctx.lineCap = 'round'
 ctx.lineJoin = 'round'
 ctx.stroke()
 ctx.lineWidth = 10
 ctx.strokeStyle = '#37385a'
 ctx.stroke()
 ctx.save()
 ctx.translate(shoulder,0)
 armor(ctx,'M-12 4L-9 -7L0 -10L9 -6L10 4L-1 9Z',color.mid,2)
 armor(ctx,'M-10 2L-8 -6L1 -9L7 -6L-2 -4Z',color.edge)
 armor(ctx,'M-6 6L9 -1L9 4L0 8Z',color.dark)
 ctx.restore()
 ctx.save()
 ctx.translate(handX,handY)
 ctx.rotate(Math.atan2(handY-10,Math.max(5,handX-shoulder)))
 armor(ctx,'M-17 -8L-5 -11L3 -9L9 -6L10 4L5 9L-13 9L-17 5Z',color.dark,2.5)
 armor(ctx,'M-16 -7L-5 -10L3 -8L7 -3L-6 -3L-14 3Z',color.mid)
 armor(ctx,'M-16 -7L-5 -10L-8 -7L-15 -4Z',color.light)
 armor(ctx,'M-3 -6L6 -7L10 -3L9 5L-1 7L-5 3Z','#252642',1.5)
 armor(ctx,'M1 -5L7 -5L8 -2L0 0ZM1 2L8 0L8 3L1 5Z',color.edge)
 armor(ctx,'M-13 1L-9 -2L-7 5L-11 7Z',color.bright)
 ctx.restore()
}

function duelFighter(ctx, fighter, team, reduce) {
 const {x,y,facing,pose,phase,combo} = fighter
 const color = duelColors[team]
 const running = pose === 'run', jumping = pose === 'jump'
 const guard = pose === 'guard', hurt = pose === 'hurt'
 const wave = reduce ? 0 : Math.sin(phase*Math.PI*2)
 const stride = running ? 26*wave : 0
 const swing = Math.max(0, Math.sin(phase*Math.PI*1.5))
 const attack = pose === 'attack' ? swing : 0
 const cast = pose === 'skill' ? swing : 0
 const lean = running ? 11 : hurt ? -12 : guard ? -3 : 3 + attack*10
 const bob = guard ? 8 : running ? Math.abs(wave)*4 : wave*1.8
 ctx.save()
 ctx.translate(x,y)
 ctx.scale(facing,1)
 if (pose === 'ko') ctx.rotate(-1.24)
 aura(ctx,0,-54,78,color.bright+'44')
 duelLeg(ctx,color,-1,-stride,jumping ? 12 : Math.max(0,stride*.55))
 duelLeg(ctx,color,1,stride,jumping ? 21 : Math.max(0,-stride*.55))
 ctx.translate(lean,-65+bob)
 // Windblown split scarf behind the shoulders.
 ctx.save()
 ctx.translate(-7,-10)
 ctx.rotate((running ? .22 : -.13)+wave*.08)
 armor(ctx,'M0 0Q-25 -14 -40 -6L-68 -12L-52 2L-60 5Q-32 0 -21 6L-2 9Z',color.dark,2)
 armor(ctx,'M0 1Q-19 -11 -39 -5L-61 -9L-47 -2Q-25 -5 -12 3Z',color.bright)
 armor(ctx,'M-6 5L-29 10L-48 26L-29 20L-34 26L-7 14Z',color.mid,1.5)
 ctx.restore()
 const reach = (combo === 2 ? 0 : attack)*46
 duelArm(ctx,color,1,guard ? 24 : 28+reach+cast*20-stride*.64,guard ? -20 : -4+cast*10)
 ctx.save()
 ctx.transform(1,0,-lean/26,1,0,0)
 armor(ctx,'M-15 -5L6 -9L15 -2L12 13L15 28L-15 28L-19 16Z','#252641',2.5)
 armor(ctx,'M-14 -3L10 -5L12 4L4 15L-14 6Z',team ? '#c0d9f9' : color.mid)
 armor(ctx,'M-9 2L4 7L13 0L5 12Z',color.bright)
 armor(ctx,'M-13 10L2 17L-13 14ZM-13 17L1 22L-13 21Z','#54587c')
 armor(ctx,'M-15 21L14 22L15 27L-16 26Z',color.dark,1.5)
 armor(ctx,'M4 21H12V26H4Z',color.edge)
 ctx.restore()
 ctx.save()
 ctx.translate(3,-22)
 ctx.rotate(hurt ? -.32 : guard ? .16 : 0)
 helmet(ctx,team,color)
 ctx.restore()
 armor(ctx,'M-18 -15L2 -10L14 -11L11 -5L1 -2L-15 -6Z',color.mid,2)
 armor(ctx,'M-16 -13L3 -9L12 -10L3 -7Z',color.edge)
 const punch = combo === 2 ? 67*attack : 0
 duelArm(ctx,color,-1,guard ? 16 : 3+punch+cast*30+stride*.64,guard ? -11 : 6-punch*.2)
 if (guard) {
  aura(ctx,34,8,38,color.edge+'70')
  armor(ctx,'M26 -37Q65 1 29 50Q50 6 26 -37Z',color.edge)
  armor(ctx,'M34 -20Q51 5 34 29Q44 6 34 -20Z','#fff')
 }
 if (attack > .3) {
  ctx.globalAlpha = attack
  ctx.translate(28,4)
  if (combo === 2) ctx.scale(1,-1)
  if (combo === 3) ctx.scale(1.15,1.35)
  armor(ctx,'M-19 20Q61 12 62 -35Q85 22 -19 20Z',color.bright)
  armor(ctx,'M-7 20Q56 16 64 -25Q62 19 -7 20Z',color.light)
 }
 if (cast) aura(ctx,32,7,26*cast,color.edge)
 ctx.restore()
}

function duelShot(ctx, shot) {
 const color = duelColors[shot.owner]
 ctx.save()
 ctx.translate(shot.x,shot.y)
 ctx.scale(shot.facing,1)
 aura(ctx,0,0,43,color.bright)
 armor(ctx,'M-66 2L-29 -4L-42 -12L-7 -17Q24 -20 19 5Q14 24 -12 15L-47 12L-29 7Z',color.mid)
 armor(ctx,'M-51 1L-23 -2L-30 -8Q15 -26 17 1Q13 21 -26 10L-17 6Z',color.edge)
 armor(ctx,'M-30 1Q11 -14 14 0Q12 11 -30 1Z',color.light)
 ctx.restore()
}

function paintDuel(ctx, state, reduce) {
 // The skyline is the shared neon texture. A receding grid anchors the roof.
 const roof = ctx.createLinearGradient(0,350,0,540)
 roof.addColorStop(0,'#23244b')
 roof.addColorStop(.4,'#11142e')
 roof.addColorStop(1,'#070c20')
 ctx.fillStyle = roof
 ctx.fillRect(0,350,960,190)
 ctx.fillStyle = '#9d9eff'
 ctx.fillRect(0,350,960,2)
 ctx.beginPath()
 for (let i=-8; i<=8; i++) {
  ctx.moveTo(480+i*64,352)
  ctx.lineTo(480+i*205,540)
 }
 for (const y of [361,377,402,444,515]) {
  ctx.moveTo(0,y)
  ctx.lineTo(960,y)
 }
 ctx.strokeStyle='#7267c255'
 ctx.lineWidth=1.5
 ctx.stroke()
 for (const [team,color] of duelColors.entries()) {
  ctx.fillStyle=color.bright
  ctx.fillRect(team*518,355,442,2)
  ctx.fillRect(team*660,414,300,3)
 }
 if (!state.fighters) {
  // The opening illustration flanks the start button even in small previews.
  for (const team of [0,1]) {
   ctx.save()
   ctx.translate(team ? 790 : 170,403)
   ctx.scale(1.85,1.85)
   duelFighter(ctx,{x:0,y:0,facing:team ? -1 : 1,pose:'idle',phase:0},team,true)
   ctx.restore()
  }
  return
 }
 state.fighters.forEach((fighter,team)=>{
  ctx.beginPath()
  ctx.ellipse(fighter.x,394,39,6,0,0,Math.PI*2)
  ctx.fillStyle='#060b22bf'
  ctx.fill()
  duelFighter(ctx,fighter,team,reduce)
 })
 for (const shot of state.shots) duelShot(ctx,shot)
}

let duelPortrait
function duelPoster() {
 if (!duelPortrait) {
  const canvas=document.createElement('canvas')
  canvas.width=640
  canvas.height=360
  const ctx=canvas.getContext('2d')
  for (const team of [0,1]) {
   ctx.save()
   ctx.translate(team ? 487 : 153,551)
   ctx.scale(4.45,4.45)
   duelFighter(ctx,{x:0,y:0,facing:team ? -1 : 1,pose:'idle',phase:0},team,true)
   ctx.restore()
  }
  duelPortrait=canvas.toDataURL()
 }
 return '<img class="decor duelPortrait" alt="" src="'+duelPortrait+'">'
}
