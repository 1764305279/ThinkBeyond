'use strict'

// light, metal, crystal, core, shadow. The metal darkens with each place.
const metals = [
  ['#fff7c1','#ffd06a','#f39325','#74420c','#1c1530'],
  ['#f7e7ff','#d3a4ff','#a664ff','#472080','#110f32'],
  ['#d9faff','#79dfff','#2c9bff','#173d82','#081830'],
  ['#ccfff5','#71d9c8','#2aada9','#134d59','#0b1c2a'],
  ['#e1edff','#99b6d6','#6b89b1','#304463','#101b30']
]
function ring(c, x, y, r, color, line = 1, from = 0, to = tau) {
  c.beginPath()
  c.arc(x, y, r, from, to)
  c.strokeStyle = color
  c.lineWidth = line
  c.stroke()
}

function wheel(c, x, y, r, rank) {
  const [sun, gold, fire] = metals[rank-1]
  const primary = rank === 1
  c.save()
  c.translate(x, y)
  c.globalCompositeOperation = 'lighter'
  glow(c, 0, 0, r*1.58, r*1.59, fire, primary ? .28 : .17)
  c.globalAlpha = primary ? .69 : rank <= 3 ? .4 : .24
  const lines = primary ? 144 : 72
  for (let i = 0; i < lines; i++) {
    c.rotate(tau/lines)
    const large = i % 12 === 0, mid = i % 3 === 0
    const out = large ? 1.16 : mid ? 1.025 : .969
    if (primary && mid) {
      polygon(c, [-r*.018, 0, 0, -r*(1.15+i%5*.08), r*.02, 0], gold+'2a')
    }
    polygon(c, [0,-r*(large ? .69 : mid ? .89 : .92),0,-r*out], null,
      mid ? sun : gold+'99', large ? 1.5 : .72)
    if (large) {
      polygon(c,[0,-r*1.12,-r*.018,-r,0,-r*.948,r*.018,-r], gold, sun, .7)
      star(c, 0, -r, r*.047, sun)
    }
  }
  ring(c, 0, 0, r*.9, gold, 1)
  ring(c, 0, 0, r*.93, sun, .55)
  ring(c, 0, 0, r*.74, gold, 1.2)
  if (primary) {
    ring(c, 0, 0, r*1.07, gold+'99', .62)
    for (let i = 0; i < 8; i++) {
      c.rotate(tau/8)
      ring(c, 0, -r*.36, r*.52, gold+'97', .78)
    }
  }
  c.restore()
}

// Original light seals for the different families of models.
function seal(c, org, x, y, size, color, light) {
  c.save()
  c.translate(x, y)
  c.scale(size/50, size/50)
  c.lineWidth = 6
  c.lineJoin = 'round'
  c.fillStyle = light
  c.strokeStyle = light
  c.shadowColor = color
  c.shadowBlur = 10
  const draw = d => c.fill(new Path2D(d))
  switch (org.split(',')[0]) {
    case 'OpenAI':
      for (let i = 0; i < 6; i++) {
        c.rotate(tau/6)
        c.stroke(new Path2D('M-10 -5.77L-10 -31.5C-10 -52 23 -50 29 -29L30 -24L10 -12.5'))
      }
      break
    case 'Anthropic':
      for (let i = 0; i < 16; i++) {
        c.rotate(tau/16)
        polygon(c, [-4.5,0,-3.4,-40-i%3*3,3.2,-45,4.7,0], light)
      }
      break
    case 'Google DeepMind':
    case 'Google':
      draw('M0 -49Q6 -7 48 0Q6 7 0 49Q-6 7 -48 0Q-6 -7 0 -49Z')
      break
    case 'Meta AI':
      c.lineWidth = 10
      c.stroke(new Path2D('M0 -5C-15 -29 -30 -37 -41 -6C-53 31 -24 40 -8 10L9 -16C24 -39 41 -17 44 8C47 32 24 36 11 12Z'))
      break
    case 'Moonshot':
      draw('M-33 -36H-20V-3L14 -36H32L-3 -1L34 36H14L-20 3V36H-33Z')
      star(c, 33,-36,12,light)
      break
    case 'Mistral AI':
      draw('M-42 36V-36H-24V-18H-8V-1H8V-18H24V-36H42V36H24V4H8V21H-8V4H-24V36Z')
      break
    case 'DeepSeek':
      draw('M-46 -13Q-25 -27 -5 -6Q10 7 24 -7Q14 -23 21 -31L32 -21L48 -26Q46 -10 34 -7Q26 35 -7 29Q-30 24 -46 -13Z')
      break
    case 'Alibaba':
      for (let i = 0; i < 3; i++) {
        c.rotate(tau/3)
        draw('M0 -49L22 -15L7 -7L0 -18L-7 -7L-22 -15Z')
        c.stroke(new Path2D('M-16 -12L-32 15L-8 15'))
      }
      break
    default: {
      const n = 4 + org.length%5
      for (let i = 0; i < n; i++) {
        c.rotate(tau / n)
        c.stroke(new Path2D('M0 -9L-12 -24L0 -43L12 -24Z'))
      }
    }
  }
  c.restore()
}

function plinth(c, a, d, rank) {
  const [sun, gold, fire, bronze, dark] = metals[rank-1]
  const block = (y, b, depth, rim) => {
    const front = stops(c.createLinearGradient(-b,0,b,0),
      [dark,bronze,dark,'#202030',bronze,dark])
    polygon(c, [-b,y,-b*.74,y-d*.41,b*.74,y-d*.41,b,y,b*.67,y+d*.36,-b*.67,y+d*.36],
      stops(c.createLinearGradient(0,y-d*.5,0,y+d*.35),[dark,fire,bronze]), gold, .65)
    polygon(c, [-b,y,-b*.67,y+d*.36,b*.67,y+d*.36,b,y,b,y+depth,b*.67,y+d*.36+depth,
      -b*.67,y+d*.36+depth,-b,y+depth], front, dark, .9)
    polygon(c, [-b,y,-b*.67,y+d*.36,b*.67,y+d*.36,b,y], null, rim, 1.4)
    for (const sign of [-1,1]) {
      const v = sign*b*.67
      polygon(c, [v,y+d*.36,v,y+depth+d*.36], null, gold+'88')
    }
    polygon(c, [-b*.65,y+d*.36+depth*.68,b*.65,y+d*.36+depth*.68], null, gold+'a8', .8)
  }
  block(-d*.39, a*1.56, d*.44, gold)
  block(-d*.83, a*1.34, d*.43, sun)
  block(-d*1.37, a*1.17, d*.55, gold)
  glow(c,0,-d*.87,a*1.44,d*.31,fire,.67)
  star(c,0,-d*.86,d*.47,sun)
}

function stele(c, {x, foot, height: h, half: a, model}) {
  const {rank, org} = model
  const [sun, gold, fire, bronze, dark] = metals[rank-1]
  const rand = randomSource(367 + rank)
  c.save()
  c.translate(x, foot)
  const d = h*.067
  const top = -h, base = -d*1.32, shoulder = top + h*.17
  const line = (points, color, width) => polygon(c, points, null, color, width)
  const grad = (...colors) => stops(c.createLinearGradient(-a,0,a,0), colors)
  glow(c,0,-h*.51,a*2.3,h*.83,fire,.39)
  glow(c,0,top+a*.65,a*2.15,a*2.2,fire,.36)
  wheel(c, 0, top+h*.278, Math.min(h*.35, a*(rank === 1 ? 1.96 : 1.56)), rank)
  plinth(c, a, d, rank)
  const shape = [0,top,-a*.83,shoulder,-a*.83,base-h*.07,-a,base,a,base,
    a*.83,base-h*.07,a*.83,shoulder]
  c.save()
  c.shadowBlur = 14
  c.shadowColor = fire
  polygon(c, shape, grad(bronze,dark,dark,bronze), sun, 2)
  c.restore()

  // Faceted crystal core, fine inclusions, and a separate metal frame.
  const face = [0,top+h*.036,-a*.7,shoulder+3,-a*.7,base,a*.7,base,a*.7,shoulder+3]
  polygon(c, face, stops(c.createLinearGradient(0,top,0,base),
    [fire,bronze,dark,dark,bronze]), gold, 1)
  c.save()
  c.clip()
  glow(c,0,top+h*.38,a*1.17,h*.51,fire,.5)
  for (let i = 0; i < 64; i++) {
    const xx = (rand()*2-1)*a, yy = top+rand()*h
    polygon(c, [xx,yy,xx+rand()*a*.39,yy-h*rand()*.34,xx+rand()*a*.2,yy+h*rand()*.3],
      i%2 ? '#f7faff0a' : '#03061514')
  }
  for (let i = 0; i < 380; i++) {
    const u = rand(), xx = (rand()*2-1)*a, yy = top+rand()*h
    c.fillStyle = u > .95 ? sun+'9f' : gold+'44'
    c.fillRect(xx, yy, u*1.5, u*1.5)
  }
  c.restore()
  for (const side of [1,-1]) {
    c.save()
    c.scale(side,1)
    polygon(c, [0,top,.83*a,shoulder,.68*a,shoulder+3,0,top+h*.036],
      side > 0 ? bronze : gold, sun, .85)
    polygon(c, [.83*a,shoulder,.68*a,shoulder+3,.68*a,base,.83*a,base],
      stops(c.createLinearGradient(0,shoulder,0,base),[gold,bronze,fire,dark,gold]), gold, 1.5)
    polygon(c, [0,top, a*.64,shoulder,0,top+h*.137], side === 1 ? fire+'63':sun+'66')
    line([0,top+h*.07,a*.55,shoulder+5,a*.55,base-h*.05,0,base],gold+'a9', .82)
    line([0,top+h*.095,a*.5,shoulder+10,a*.5,base-h*.08,0,base-h*.03],gold+'67',.65)
    // Buttresses with sharp outward tips, inlaid strips and stepped feet.
    for (let i = 0; i < 2; i++) {
      const b = a*(.92+i*.17)
      const v = base-h*(.33+(5-rank)*.025-i*.16)
      polygon(c,[b,v,b*.96,base-h*.062,b+a*.07,base,b-a*.34,base,b-a*.21,v+h*.113],
        i ? bronze : dark,gold,1)
      polygon(c,[b,v,b*.96,base-h*.062,b+a*.07,base,b-a*.13,base],
        i ? fire : bronze, gold,.8)
      line([b,v,b-a*.23,v+h*.15,b-a*.36,base-h*.084,0,base],sun,1.1)
      line([b*.96,base-h*.062, b-a*.27,base-h*.028,0,base],gold,.98)
    }
    for (let i=0; i<4; i++) {
      const v = shoulder+h*.045*i
      line([.66*a,v,.83*a,v-h*.028,.83*a,v+h*.015],sun,.8)
    }
    star(c,a*.82,shoulder, a*.16, sun, .93)
    star(c,a*.83,base-h*.13,a*.105,sun,.8)
    c.restore()
  }
  const sigil = top+h*.374
  const radius = Math.min(a*.595,h*.148)
  glow(c,0,sigil,radius*1.28,radius*1.28,dark,.86)
  ring(c,0,sigil,radius,gold+'cc',1)
  ring(c,0,sigil,radius*.91,sun+'7f',.7)
  ring(c,0,sigil,radius*.825,gold+'75',.82)
  for (let i=0; i<32; i++) {
    const u = tau*i/32, z = i%4===0
    const xx = Math.sin(u)*radius, yy = Math.cos(u)*radius
    if (z) star(c,xx,sigil+yy,radius*.13,sun)
    else line([xx,sigil+yy,.92*xx,sigil+.92*yy],gold,1.2)
  }
  seal(c, org, 0, sigil, radius*.68, gold, sun)

  // A single numeral remains readable even when motion and color are unavailable.
  const mid = top+h*.695, unit = Math.min(h*.022,a*.136)
  const ornament = top+h*.573
  line([-a*.5,ornament, a*.5,ornament],grad(dark,gold,sun,gold,dark),.9)
  polygon(c,[-unit,ornament,0,ornament-unit*.84,unit,ornament,0,ornament+unit*.84],bronze,sun,.9)
  star(c,0,ornament,unit*.75,sun)
  c.save()
  c.font = 'bold '+Math.round(unit*5)+'px Georgia, serif'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.shadowBlur = 8
  c.shadowColor = fire
  c.fillStyle = sun
  c.fillText(String(rank),0,mid)
  c.restore()
  for (const s of [-1,1]) {
    c.save()
    c.translate(0,mid)
    c.scale(s*unit,unit)
    ring(c,0,-.65,3.12,gold,.115,-.15,1.47)
    for (let j = 0; j < 7; j++) {
      c.save()
      c.translate(0,-.65)
      c.rotate(1.32-j*.218)
      c.translate(3.1,0)
      polygon(c,[0,0,-.06,-.74,-.55,-1.08,-.43,-.42],gold)
      polygon(c,[0,0,.18,-.55,.65,-.82,.5,-.36],gold)
      c.restore()
    }
    c.restore()
  }
  glow(c,0,top,a*.67,a*.67,fire)
  star(c,0,top,a*.39,sun)
  c.restore()
}
