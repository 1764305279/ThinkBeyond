'use strict'

// The mountains and night sky are painted once per viewport. Coordinates are CSS pixels.
function randomSource(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

const tau = Math.PI * 2
function stops(g, colors) {
  colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color))
  return g
}
function polygon(c, points, fill, stroke, width = 1) {
  c.beginPath()
  for (let i = 0; i < points.length; i += 2) c.lineTo(points[i], points[i + 1])
  if (fill) { c.closePath(); c.fillStyle = fill; c.fill() }
  if (stroke) { c.lineWidth = width; c.strokeStyle = stroke; c.stroke() }
}
function glow(c, x, y, w, h, color, opacity = 1) {
  c.save()
  c.translate(x, y)
  c.scale(w, h)
  c.globalAlpha *= opacity
  c.fillStyle = stops(c.createRadialGradient(0, 0, 0, 0, 0, 1), [color, color + '46', color + '00'])
  c.fillRect(-1, -1, 2, 2)
  c.restore()
}
function star(c, x, y, r, color, brightness = 1) {
  c.save()
  c.translate(x, y)
  c.globalAlpha *= brightness
  glow(c, 0, 0, 1.6 * r, 1.6 * r, color, .45)
  polygon(c, [0,-r,r*.11,-r*.14,r*.77,0,r*.11,r*.14,0,r,-r*.11,r*.14,-r*.77,0,-r*.11,-r*.14], color)
  c.restore()
}

// Fractal value noise gives the clouds a torn, feathered edge.
function cloudNoise(rand) {
  const values = Float32Array.from({length: 65536}, rand)
  const mix = (a, b, t) => a + (b - a) * t * t * (3 - 2 * t)
  function sample(x, y) {
    const i = Math.floor(x), j = Math.floor(y), f = x - i, k = i + j * 256
    return mix(mix(values[k & 65535], values[(k+1) & 65535], f),
      mix(values[(k+256) & 65535], values[(k+257) & 65535], f), y - j)
  }
  return (x, y) => {
    let sum = 0, amplitude = .52
    for (let i = 0; i < 7; i++) {
      sum += sample(x, y) * amplitude
      const next = x * 1.84 + y * .85 + 11
      y = y * 1.84 - x * .85
      x = next
      amplitude *= .53
    }
    return sum
  }
}

function heavens(c, w, land, rand) {
  c.fillStyle = stops(c.createLinearGradient(0, 0, 0, land),
    ['#030915','#081129','#112143','#204675','#4283a5','#afd2d3'])
  c.fillRect(0, 0, w, land + 2)
  const cloud = document.createElement('canvas')
  cloud.width = Math.min(1800, Math.ceil(w))
  cloud.height = Math.ceil(land * cloud.width / w)
  const ctx = cloud.getContext('2d')
  const image = ctx.createImageData(cloud.width, cloud.height)
  const noise = cloudNoise(rand)
  for (let y = 0; y < cloud.height; y++) {
    const v = y / cloud.height
    for (let x = 0; x < cloud.width; x++) {
      const u = x / cloud.width, i = (y * cloud.width + x) * 4
      const a = noise(u * 6, v * 4 + 3 * u)
      const stripe = v - .88 + .79 * u + .3 * (a - .52)
      const band = Math.exp(-stripe * stripe * 31)
      const b = noise(u * 10 + a * 3, 19 + v * 10 + u * 9)
      const foam = Math.max(0, b * 2 - .8)
      const haze = (.08 + .49 * band) * foam + Math.max(0, v - .52) * foam
      image.data[i] = 95 + 105 * a
      image.data[i + 1] = 109 + 116 * u
      image.data[i + 2] = 246
      image.data[i + 3] = 238 * haze * Math.min(1, v * 4)
    }
  }
  ctx.putImageData(image, 0, 0)
  c.save()
  c.globalCompositeOperation = 'screen'
  c.drawImage(cloud, 0, 0, w, land)
  glow(c, w*.7, land*.55, w*.36, land*.68, '#3d70ae', .36)
  glow(c, w*.25, land*.65, w*.31, land*.45, '#8c55b8', .37)
  for (let i = 0; i < w * land / 260; i++) {
    const x = rand()*w, y = rand()*land*.91, size = rand()**7
    if (size > .96 && rand() < .4) star(c, x, y, 1.5 + rand()*3, '#c9dfff', rand()*.6 + .2)
    else {
      c.globalAlpha = (.25 + rand()*.74) * (1 - y / land)
      c.fillStyle = i % 3 ? '#acdcff' : '#fff3cd'
      c.fillRect(x, y, .6 + size*1.25, .6 + size*1.25)
      c.globalAlpha = 1
    }
  }
  c.restore()
  if (w > 660) {
    const x = w*.168, y = land*.33, r = Math.min(w*.024, land*.065)
    glow(c, x, y, 5*r, 5*r, '#99caff', .24)
    c.save()
    c.translate(x, y)
    c.rotate(-.5)
    c.fillStyle = '#f6f1db'
    c.shadowBlur = 11
    c.shadowColor = '#c4e7ff'
    c.beginPath()
    c.arc(0, 0, r, .07, Math.PI * 1.5)
    c.bezierCurveTo(-.73*r, -.15*r, .02*r, .63*r, r, .07*r)
    c.fill()
    c.restore()
  }
}

function peak(c, x, y, s, rand, color) {
  polygon(c, [x,y,x+s*.05,y+s,x-s*.05,y+s], color)
  for (let j = 1; j < 16; j++) {
    const h = s*j/17, d = (.1 + rand()*.22)*h
    polygon(c, [x,y+h-s*.13,x+d,y+h+d*.25,x+s*.02,y+h,x-d,y+h+d*.12], color)
  }
}

function pagoda(c, x, y, s, n, color) {
  c.save()
  c.translate(x, y)
  c.scale(s, s)
  c.fillStyle = color
  c.fillRect(-1, -n*11-12, 2, 18)
  for (let i = 0; i < n; i++) {
    const width = 20 - i*2
    c.fillStyle = color
    c.fillRect(-width*.6, -11, width*1.2, 13)
    c.fillStyle = '#fac585'
    for (let a = -1; a <= 1; a++) c.fillRect(a*width*.38-1, -6, 2, 4)
    c.beginPath()
    c.moveTo(-width, -13)
    c.quadraticCurveTo(-width*.63, -7, 0, i === n-1 ? -19 : -14)
    c.quadraticCurveTo(width*.63, -7, width, -13)
    c.quadraticCurveTo(width*.83, -5, 0, -8)
    c.quadraticCurveTo(-width*.83, -5, -width, -13)
    c.fillStyle = color
    c.fill()
    c.translate(0, -11)
  }
  c.restore()
}

function landscape(c, w, h, water) {
  const rand = randomSource(4873)
  heavens(c, w, water, rand)
  const unit = Math.min(1.6, w / 1380, h / 720)
  const layers = ['#688ba8','#426685','#274967','#17344f','#0c1d36','#07132a']
  for (const [layer, color] of layers.entries()) {
    const noise = cloudNoise(rand)
    const ridge = []
    for (let x = 0; x <= w; x++) {
      const u = x / w, edge = Math.abs(2*u - 1)
      const high = .2 + .13*layer
      const fall = edge ** (1.7 + layer*.85)
      const rock = noise(x / (water*.22), 13.7*layer)
      const y = water * (.91 + .037*layer - (.43 + rock) * high * fall*.65 -
        (noise(x / (water*.53), layer*1.37) - .45)*.26 - (rock - .5)*.4)
      ridge.push(Math.floor(y))
    }
    c.fillStyle = stops(c.createLinearGradient(0, water*.52, 0, water),
      [color, color, layer < 4 ? '#81baca' : '#0a2035'])
    c.beginPath()
    c.moveTo(0, water + 1)
    ridge.forEach((y, x) => c.lineTo(x, y))
    c.lineTo(w, water + 1)
    c.fill()
    for (let x = 1; x < w-2; x++) {
      const y = ridge[x]
      if (y > water) continue
      const d = ridge[x+2] - ridge[x-1]
      if (rand() < .25) {
        const length = (water-y)*rand()*.85
        polygon(c, [x,y, x+rand()*3,y+3, x+length*(x<w/2 ? -.25 : .25),y+length],
          d * (x<w/2 ? 1 : -1) > 0 ? '#b7e8ff18' : '#07142d26')
      }
      if (layer >= 3 && rand() < .16) {
        const size = unit * (rand()**2 + .24) * (layer - 2) * 9
        peak(c, x, y-size*.82, size, rand, color)
      }
      if (layer >= 2 && layer <= 4 && y < water-22 && rand() < .023) {
        const size = rand()*1.65
        c.fillStyle = '#ffdf95'
        c.fillRect(x, y+5, size, size)
        glow(c, x, y+5, 6, 4, '#ffbc53', .35)
      }
    }
    if (layer === 3 || layer === 4) {
      for (const side of [0, 1]) {
        const x = Math.floor(w * (side ? .94 : .047))
        const base = ridge[x] + 4
        const scale = unit * (layer === 4 ? 1.28 : .52)
        pagoda(c, x, base, scale, side ? 5 : 4, color)
        pagoda(c, x + (side ? -25 : 27)*scale, base + 9, scale*.64, 3, color)
        if (base < water - 42) {
          for (let i = 0; i < 12; i++) {
            const xx = x + (side ? -1 : 1)*(15+rand()*13)*scale
            const yy = ridge[Math.floor(xx)] + 8 + rand()*10
            c.fillStyle = stops(c.createLinearGradient(xx, yy, xx, water),
              ['#9cdafe11','#a6effe60','#a3edff09'])
            c.fillRect(xx, yy, rand()*1.5, water - yy)
          }
        }
      }
    }
    if (layer <= 3) {
      for (let i = 0; i < 24; i++) {
        glow(c, rand()*w, water*(.78 + .19*rand()), w*(.06 + rand()*.18),
          water*(.022 + rand()*.08), '#b7ddeb', .14)
      }
    }
  }
  glow(c, w*.5, water*.98, w*.6, water*.22, '#b0e7f4', .8)
}

// Mirror the finished skyline in horizontal strips, with coarser ripples near the camera.
function lake(c, w, h, water, pixel) {
  const rand = randomSource(253)
  const depth = h - water
  c.fillStyle = '#0d1f34'
  c.fillRect(0, water, w, depth)
  c.save()
  for (let row = 0; row < depth; row++) {
    const t = row / depth
    const offset = (rand() - .5) * (3 + 38*t)
    const source = Math.max(0, water - 2 - row*.81 - rand()*(1 + t*19))
    c.globalAlpha = .67 * (1 - t)**1.5
    c.drawImage(c.canvas, 0, source*pixel, w*pixel, pixel, offset-6, water+row, w+12, 1.4)
  }
  c.restore()
  for (let i = 0; i < w * .9; i++) {
    const t = rand()**2
    const x = rand()*w
    c.fillStyle = rand()<.55 ? '#c6e9ff27' : '#05122355'
    c.fillRect(x, water+t*depth, (rand()**3*48 + 1)*(.3 + t), .4+rand()*.8)
  }
  c.fillStyle = stops(c.createLinearGradient(0, water, 0, h),
    ['#040e203d','#030914b8','#040a16da','#030913f5','#030712'])
  c.fillRect(0, water, w, depth)
}
