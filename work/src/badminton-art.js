// Artwork uses the same 960 × 540 court coordinates as the Rust snapshots.
const {paintBadminton, badmintonBadge, badmintonCourt} = (() => {
  const ink = '#122648'
  const teams = [
    {jersey:'#ff6734', trim:'#ffd04d', shade:'#c83438', hair:'#512839', shine:'#a34c39'},
    {jersey:'#247af8', trim:'#54efff', shade:'#3444af', hair:'#25265e', shine:'#5758a3'}
  ]
  const paths = new Map()
  let court, badge

  function shape(ctx, d, color, width = 0, edge = ink) {
    if (!paths.has(d)) paths.set(d, new Path2D(d))
    const path = paths.get(d)
    if (color) {
      ctx.fillStyle = color
      ctx.fill(path)
    }
    if (width) {
      ctx.strokeStyle = edge
      ctx.lineWidth = width
      ctx.stroke(path)
    }
  }

  function oval(ctx, x, y, rx, ry, color, width = 0, edge = ink) {
    ctx.beginPath()
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
    ctx.fillStyle = color
    ctx.fill()
    if (width) {
      ctx.strokeStyle = edge
      ctx.lineWidth = width
      ctx.stroke()
    }
  }

  function band(ctx, top, bottom, ...colors) {
    const fill = ctx.createLinearGradient(0, top, 0, bottom)
    colors.forEach((color, i) => fill.addColorStop(i / (colors.length - 1), color))
    ctx.fillStyle = fill
    ctx.fillRect(0, top, 960, bottom - top)
  }

  function palm(ctx, x, size, direction) {
    ctx.save()
    ctx.translate(x, 354)
    ctx.scale(direction * size, size)
    shape(ctx, 'M-33 1Q27 -98 21 -227L15 -227Q12 -95 -58 1Z', '#344761')
    shape(ctx, 'M-34 -2Q27 -98 21 -227Q22 -136 -5 -78L-1 -75L-9 -69L-17 -45L-15 -42L-23 -37Z', '#bc7659')
    ctx.translate(18, -218)
    for (const [angle, scale, color] of [
      [-1.05,.85,'#198479'], [-.42,1.12,'#116766'], [.15,.94,'#168576'],
      [.8,.86,'#136169'], [1.95,.8,'#155269'], [2.7,1.1,'#087575'], [3.58,.91,'#107f73']
    ]) {
      ctx.save()
      ctx.rotate(angle)
      ctx.scale(scale, scale)
      shape(ctx, 'M-3 2Q47 -55 128 -7L110 -8L113 -3L86 -9L91 -2L65 -9L70 -3L48 -6L52 -1L31 -3Q11 -1 -3 6Z', color)
      shape(ctx, 'M1 0Q46 -54 128 -7Q57 -32 1 0', '#65c16b')
      ctx.restore()
    }
    ctx.restore()
  }

  function parasol(ctx, x, y, size, color) {
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(size, size)
    ctx.rotate(-.17)
    shape(ctx, 'M-2 -2H2V66H-2Z', '#bd7652')
    shape(ctx, 'M-52 18Q0 -27 52 18Q44 26 32 18Q18 27 0 18Q-18 27 -32 18Q-44 26 -52 18', '#fff8df')
    shape(ctx, 'M-52 18Q-28 -3 0 -5Q-19 -1 -32 18Q-44 26 -52 18M0 -5Q19 -1 32 18Q18 27 0 18Z', color)
    ctx.restore()
  }

  function beach(ctx) {
    band(ctx, 0, 271, '#2473db', '#46c7f7', '#ffefc5')
    const sunlight = ctx.createRadialGradient(202, 114, 28, 202, 114, 156)
    sunlight.addColorStop(0, '#fffacccf')
    sunlight.addColorStop(1, '#fffcd000')
    oval(ctx, 202, 114, 156, 156, sunlight)
    oval(ctx, 202, 114, 36, 36, '#fffddd')
    for (const [x, y, scale] of [[-28,192,1.3],[111,209,.87],[560,191,.72],[735,168,1.21]]) {
      ctx.save()
      ctx.translate(x, y)
      ctx.scale(scale, scale)
      shape(ctx, 'M0 2Q7 -13 29 -12Q29 -30 55 -25C73 -79 139 -71 149 -31Q176 -36 183 -13Q232 -9 246 2Z', '#fffef0d9')
      shape(ctx, 'M0 2Q64 -8 117 -4L98 -11Q159 -9 246 2Z', '#b7e7f6')
      ctx.restore()
    }
    shape(ctx, 'M300 144q9 -2 14 4q0 -7 10 -10M338 129q7 -2 10 3q1 -6 7 -7M641 103q11 -1 14 5q2 -9 14 -12', null, 2, '#366f9a')
    shape(ctx, 'M0 190Q38 169 102 233Q164 190 195 230L221 215L289 253L342 247L409 270H0ZM536 270L641 226L655 229Q706 175 756 202L773 196Q801 158 836 171L960 221V270Z', '#7abed1')
    shape(ctx, 'M0 215Q65 185 116 241L167 235L227 269H0ZM625 269L710 236L747 245L823 213L846 218L960 176V269Z', '#2c94a8')
    shape(ctx, 'M702 211L757 201L772 196L745 227L750 214ZM795 198L828 170L898 198L851 189L811 211L825 190Z', '#bce4d6')
    band(ctx, 268, 332, '#177ec6', '#21d5d1', '#a0f5d9')
    band(ctx, 328, 359, '#fff0bd', '#ffd695')
    shape(ctx, 'M0 312Q137 343 313 322Q435 316 576 327Q712 338 960 307V332H0Z', '#fffce0')
    ctx.fillStyle = '#eefffee0'
    for (let i = 1; i < 54; i++) {
      ctx.fillRect(i * 337 % 960, 269 + i * 37 % 48, 5 + i * 19 % 43, 1 + i % 2)
    }
    shape(ctx, 'M362 283H400L392 289H366ZM382 243H384V281H382Z', '#307591')
    shape(ctx, 'M380 246V279H360ZM387 256L399 278H387Z', '#fffce5')
    shape(ctx, 'M385 242L398 245L385 248Z', '#ff705a')
    parasol(ctx, 110, 286, 1.05, '#ff7353')
    parasol(ctx, 829, 297, .88, '#ffb52a')
    palm(ctx, -12, .78, 1)
    palm(ctx, 31, 1.14, 1)
    palm(ctx, 936, 1, -1)
    palm(ctx, 981, .73, -1)
    for (const side of [1,-1]) {
      ctx.save()
      ctx.translate(side === 1 ? 0 : 960, 352)
      ctx.scale(side, 1)
      shape(ctx, 'M0 0V-70Q20 -68 26 -24Q36 -61 63 -68L60 -48L56 -46L58 -42L42 -15Q79 -40 98 -22L61 1Z', '#08796a')
      shape(ctx, 'M0 0L3 -43Q23 -31 27 -13Q41 -41 71 -37L50 -14Q67 -24 111 -9L85 0Z', '#54b64d')
      ctx.restore()
    }
  }

  function drawCourt(ctx) {
    beach(ctx)
    band(ctx, 350, 540, '#186598', '#144679')
    shape(ctx, 'M101 365H859L940 475H20Z', '#10aaa3')
    shape(ctx, 'M145 371H815L876 466H84Z', '#149799')
    shape(ctx, 'M60 420H900M305 365L268 475M655 365L692 475M145 371H815L876 466H84Z', null, 2, '#9ceada')
    shape(ctx, 'M101 365H859L940 475H20ZM480 365V475', null, 4, '#edfff1')
    shape(ctx, 'M55 420H65M895 420H905', null, 6, '#ffe471')
    shape(ctx, 'M0 349H960', null, 5, '#cef6eb')
    // A narrow foreshortened net keeps the top tape level with the collision plane.
    oval(ctx, 485, 423, 35, 6, '#06476662')
    shape(ctx, 'M464 284H496V416L464 387Z', '#113c61b8')
    ctx.fillStyle = '#b4e2eb9e'
    for (let i = 1; i < 5; i++) ctx.fillRect(464 + i * 6, 286, 1, 103 + i * 5)
    for (let i = 1; i < 15; i++) ctx.fillRect(464, 286 + i * 7, 32, 1)
    shape(ctx, 'M460 282H466V389H460ZM492 282H500V420H492Z', '#204777', 2)
    shape(ctx, 'M460 284H500V291H460Z', '#fffcce', 1.5)
    shape(ctx, 'M493 296H499V320H493ZM493 398H499V413H493Z', '#ffad30')
    shape(ctx, 'M485 413H507L511 424H481Z', '#243f67', 2)
  }

  // The scenery is static. Rasterize it once at the largest supported resolution.
  function badmintonCourt() {
    if (!court) {
      court = document.createElement('canvas')
      court.width = 1920
      court.height = 1080
      const scene = court.getContext('2d')
      scene.scale(2, 2)
      drawCourt(scene)
    }
    return court
  }

  function head(ctx, team) {
    const {hair, shine, jersey, trim} = teams[team]
    if (team === 1) {
      shape(ctx, 'M-12 -16C-31 -43 -53 -21 -50 -3Q-49 10 -60 9Q-51 21 -39 15L-43 19Q-24 16 -26 -5Q-26 -11 -12 -8Z', hair, 2.6)
      shape(ctx, 'M-49 1Q-47 -34 -22 -18Q-37 -20 -41 -5L-42 -13Z', shine)
      oval(ctx, -23, -15, 6, 8, trim, 2)
    } else {
      shape(ctx, 'M-18 -7L-45 -9L-41 -4L-45 1L-23 -1L-40 9L-29 12Z', jersey, 2)
    }
    oval(ctx, 0, -2, 26, 25, hair, 2.6)
    shape(ctx, 'M-17 -5Q2 -25 23 -12Q29 -3 26 10Q23 23 5 23Q-13 23 -17 14Q-28 12 -25 5Q-24 1 -18 3Z', '#ffbe85', 2.4)
    shape(ctx, 'M-8 -10Q10 -18 23 -10Q32 19 7 20Q-10 20 -8 -10', '#ffdb9a')
    if (team === 0) {
      shape(ctx, 'M-24 -4L-31 -19L-21 -18L-24 -29L-8 -24L-2 -34L8 -26L26 -30L22 -20L32 -18L23 -8L11 -11L0 -5L0 -11L-12 1L-14 -6L-18 7Z', hair, 2.5)
      shape(ctx, 'M-16 -23L-8 -20L-5 -25L-1 -28L5 -24L17 -26L6 -19L8 -22L-8 -17Z', shine)
      shape(ctx, 'M-27 -12Q-6 -19 25 -13L27 -6Q3 -12 -26 -3Z', jersey, 1.8)
      shape(ctx, 'M-25 -11Q-1 -17 23 -12L24 -10Q-4 -13 -24 -7Z', trim)
    } else {
      shape(ctx, 'M-24 -4Q-25 -29 4 -29Q27 -29 27 -7Q14 -6 2 -16Q1 -7 -9 -3L-7 -10L-17 7L-20 2Z', hair, 2.4)
      shape(ctx, 'M-18 -15Q-3 -33 15 -23L0 -22L3 -24L-4 -23L-3 -21Z', shine)
      shape(ctx, 'M-25 -12Q-2 -19 27 -14L38 -9L35 -5L23 -5Q-2 -11 -26 -3Z', jersey, 2)
      shape(ctx, 'M-17 -12Q1 -17 25 -13L36 -9L24 -10Z', trim)
      oval(ctx, -20, 13, 2.7, 2.7, '#fff5ac', 1)
    }
    for (const x of [2, 19]) {
      oval(ctx, x, 5, 3.2, 5.4, ink)
      oval(ctx, x + .9, 3, 1.35, 1.55, '#fff')
    }
    oval(ctx, -5, 11, 4.7, 2.2, '#ff8e77')
    oval(ctx, 23, 10, 2.7, 2, '#ff8e77')
    shape(ctx, 'M7 13Q10 17 15 12', null, 2)
  }

  function leg(ctx, color, side, stride) {
    const x = side * (15 + stride)
    const y = -Math.max(0, side * stride * .72)
    ctx.beginPath()
    ctx.moveTo(side * 7, -34)
    ctx.lineTo(x * .7 + 3, -21 + y * .5)
    ctx.lineTo(x, -7 + y)
    ctx.strokeStyle = ink
    ctx.lineWidth = 14
    ctx.stroke()
    ctx.strokeStyle = side === 1 ? '#ffcc94' : '#e8956e'
    ctx.lineWidth = 9
    ctx.stroke()
    ctx.save()
    ctx.translate(x, y)
    shape(ctx, 'M-6 -15H6V-8L12 -6Q17 -4 14 0H-8L-7 -8Z', '#f2fbff', 2.5)
    shape(ctx, 'M-6 -10L1 -7L6 -10L7 -7L1 -3L-6 -5ZM-7 -3H14V-1H-7Z', color.jersey)
    ctx.restore()
  }

  function racket(ctx, color) {
    shape(ctx, 'M-2 7V-36H2V7Z', '#eafcff', 1.7)
    shape(ctx, 'M-3 8V-12H3V8Z', color.shade, 1.8)
    shape(ctx, 'M-2 -8L2 -6M-2 -4L2 -2M-2 0L2 2M-2 4L2 6', null, 1, color.trim)
    oval(ctx, 0, -49, 14.5, 18, '#d0fdff70', 5)
    ctx.save()
    ctx.clip()
    ctx.fillStyle = '#fff'
    for (let i = -4; i <= 4; i++) {
      ctx.fillRect(i * 4 - .6, -68, 1.2, 38)
      ctx.fillRect(-15, -49.6 + i * 4, 30, 1.2)
    }
    ctx.restore()
    oval(ctx, 0, -49, 14.5, 18, 'transparent', 2.6, color.jersey)
    shape(ctx, 'M-14 -53Q-11 -67 0 -67Q10 -67 13 -57', null, 2, color.trim)
    shape(ctx, 'M-9 -62L-6 -64M9 -36L11 -39', null, 2.1, '#fff')
  }

  function athlete(ctx, player, team, ready, reduce) {
    const {x, y, swing, smash, step = 0} = player
    const color = teams[team]
    const stride = reduce ? 0 : step * 13
    const reach = reduce ? 0 : Math.sin(swing * Math.PI)
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(team === 0 ? 1 : -1, 1)
    oval(ctx, 0, 0, 40, 7, '#113b606b')
    if (ready) {
      oval(ctx, 0, -1, 42, 8, '#f7ff9240', 3, '#fbff73')
    }
    leg(ctx, color, -1, stride)
    leg(ctx, color, 1, stride)
    ctx.translate(0, -Math.abs(stride) * .28)
    ctx.translate(0, -34)
    ctx.rotate(.09 + reach * .18)
    // The free arm and shorts sit behind the jersey.
    shape(ctx, 'M-11 -26L-27 -18Q-38 -23 -37 -12Q-35 -3 -25 -8L-9 -13Z', '#ffbd84', 2.5)
    shape(ctx, 'M-13 -10H12L19 4L4 9L0 3L-3 8L-20 5Z', '#243758', 2.6)
    shape(ctx, 'M-14 -5L-12 -4L-15 5L-18 4ZM12 -6L17 4L14 5L9 -4Z', color.trim)
    shape(ctx, 'M-17 -29L-5 -35H8L20 -28L19 -18L13 -17L16 -3Q-2 1 -16 -5L-13 -17L-18 -16L-23 -25Z', color.jersey, 2.7)
    shape(ctx, 'M-13 -21L-7 -11L13 -6L13 -4Q-1 -2 -14 -6Z', color.shade)
    shape(ctx, 'M-12 -28L2 -19L13 -26L3 -14Z', '#fff')
    shape(ctx, 'M-14 -6L-12 -12L10 -4Z', color.trim)
    ctx.save()
    ctx.translate(0, -53)
    ctx.rotate(-.17 + reach * .12)
    head(ctx, team)
    ctx.restore()
    ctx.translate(30 + 11 * reach, -21 + (smash ? 7 : -9) * reach)
    shape(ctx, 'M-20 -3Q-16 12 1 5L2 -4Q-13 0 -13 -7Z', '#ffc48b', 2.4)
    shape(ctx, 'M-12 -2L-7 -3L-5 6L-10 6Z', '#fff', 1.5)
    ctx.save()
    ctx.rotate(.45 + (smash ? 1.1 : -.38) * reach)
    if (swing > 0 && !reduce) {
      ctx.save()
      ctx.globalAlpha = reach
      if (!smash) ctx.scale(-1, 1)
      shape(ctx, 'M5 -68Q-43 -79 -72 -21Q-44 -63 -8 -53Z', color.trim)
      shape(ctx, 'M2 -67Q-43 -75 -66 -31Q-44 -66 1 -61Z', '#fff')
      ctx.restore()
    }
    racket(ctx, color)
    ctx.restore()
    oval(ctx, 0, 0, 7, 6.4, '#ffcd96', 2.5)
    ctx.restore()
  }

  function landingMarker(ctx, {x, y, out}) {
    ctx.save()
    ctx.translate(x, y)
    const color = out ? '#ff7059' : '#ffef60'
    oval(ctx, 0, 0, 27, 8, '#11274980', 6, ink)
    oval(ctx, 0, 0, 27, 8, 'transparent', 3, color)
    // Keep the cue visible below the player's shoes at the point of contact.
    if (out) {
      shape(ctx, 'M-6 16L6 28M6 16L-6 28', null, 8, ink)
      shape(ctx, 'M-6 16L6 28M6 16L-6 28', null, 4, color)
    } else {
      shape(ctx, 'M0 13L11 25H-11Z', color, 2.5)
    }
    ctx.restore()
  }

  // The cork is the location reported by the engine. Rotate feathers behind it.
  function shuttle(ctx, {x, y, vx, vy}, reduce) {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(vx || vy ? Math.atan2(vy, vx) : Math.PI / 2)
    if (!reduce && (vx || vy)) {
      ctx.save()
      ctx.scale(Math.min(1.4, Math.hypot(vx, vy) / 8), 1)
      const trail = ctx.createLinearGradient(-94, 0, 0, 0)
      trail.addColorStop(0, '#fff38300')
      trail.addColorStop(1, '#ffed55ed')
      shape(ctx, 'M0 -5L-98 -12L-64 -4L-99 1L-40 3L-81 12L0 6Z', trail)
      ctx.restore()
    }
    shape(ctx, 'M-2 -4L-17 -10Q-21 -10 -20 -5Q-24 -3 -22 0Q-24 4 -20 5Q-21 10 -17 10L-2 4Z', '#f9ffff', 2.1)
    shape(ctx, 'M-20 -5L-5 -2M-22 0H-5M-20 5L-5 2', null, 1, '#69a6cf')
    shape(ctx, 'M-10 -7L-7 -6V6L-10 7Z', '#f04836')
    oval(ctx, 0, 0, 6.5, 6.5, '#ffe631', 2.5)
    oval(ctx, 2, -2, 2.2, 1.8, '#fff')
    ctx.restore()
  }

  function paintBadminton(ctx, state, reduce) {
    ctx.save()
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.drawImage(badmintonCourt(), 0, 0, 960, 540)
    if (state) {
      if (state.landing) landingMarker(ctx, state.landing)
      state.players.forEach((player, i) => athlete(ctx, player, i, state.canHit[i], reduce))
      shuttle(ctx, state.shuttle, reduce)
    } else {
      for (const team of [0, 1]) {
        ctx.save()
        ctx.translate(team ? 818 : 142, 435)
        ctx.scale(1.87, 1.87)
        athlete(ctx, {x:0, y:0, swing:0, smash:false}, team, false, true)
        ctx.restore()
      }
      shuttle(ctx, {x:714, y:159, vx:8, vy:4}, false)
    }
    ctx.restore()
  }

  function badmintonBadge() {
    if (!badge) {
      const canvas = document.createElement('canvas')
      canvas.width = 640
      canvas.height = 360
      const ctx = canvas.getContext('2d')
      ctx.scale(2 / 3, 2 / 3)
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      ctx.drawImage(badmintonCourt(), 0, 0, 960, 540)
      ctx.save()
      ctx.translate(153, 531)
      ctx.scale(8.3, 8.3)
      ctx.rotate(.61)
      racket(ctx, teams[0])
      ctx.restore()
      ctx.scale(5.35, 5.35)
      shuttle(ctx, {x:121, y:42, vx:4, vy:-3}, false)
      badge = canvas.toDataURL('image/webp', .91)
    }
    return '<img class="decor" style="width:100%;height:100%" alt="" src="' + badge + '">'
  }

  return {paintBadminton, badmintonBadge, badmintonCourt}
})()
