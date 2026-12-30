'use strict'

function sanctuary(scene, aura) {
  const c = scene.getContext('2d', {alpha:false})
  const fx = aura.getContext('2d')
  const portrait = matchMedia('(max-width:695px) and (orientation:portrait), (max-aspect-ratio:4/5) and (max-width:950px)')
  const random = randomSource(374)
  const sparks = Array.from({length: 190}, () => [random(),random(),random(),random()])
  let w, h, scale, water, tablets = [], selected, pledged, counts = {}
  let frame, clock = 0, last, burst, still, paused = matchMedia('(prefers-reduced-motion:reduce)').matches

  function paint() {
    const box = scene.getBoundingClientRect()
    w = Math.round(box.width)
    h = Math.round(box.height)
    if (!w || !h) return
    scale = Math.max(1, Math.min(devicePixelRatio, 2, Math.sqrt(3600000 / (w*h))))
    for (const ctx of [c,fx]) {
      ctx.canvas.width = Math.ceil(w*scale)
      ctx.canvas.height = Math.ceil(h*scale)
      ctx.setTransform(scale,0,0,scale,0,0)
    }
    const mobile = portrait.matches
    const header = document.querySelector('header').getBoundingClientRect().bottom
    const footer = document.querySelector('footer').getBoundingClientRect().top
    const gap = Math.max(3, Math.min(18, h*.018))
    const captions = Math.max(...tablets.map(t => t.el.scrollHeight - parseFloat(t.el.style.getPropertyValue('--h') || 0)))
    const floor = Math.min(h * (mobile ? .72 : .654), footer - captions - gap*1.75)
    const first = mobile ? (header + floor - captions - gap)*.5 : floor
    const high = Math.max(50, (first - header) * (mobile ? .88 : .865))
    water = Math.round(floor + high*.03)
    for (const [i,t] of tablets.entries()) {
      t.x = w * (mobile ? [.5,.17,.83,.32,.68] : [.5,.304,.696,.117,.883])[i]
      t.foot = i >= 3 ? floor : first
      t.height = high * (mobile ? [1,.86,.81,.83,.77] : [1,.822,.763,.64,.578])[i]
      t.half = Math.min(t.height*(mobile ? .26 : .216), w*(mobile ? .098 : .061)*[1,.91,.89,.83,.79][i])
      t.el.style.setProperty('--x', t.x+'px')
      t.el.style.setProperty('--y', (t.foot-t.height)+'px')
      t.el.style.setProperty('--h', (t.height+gap)+'px')
    }
    if (!still || still.width !== scene.width || still.height !== scene.height || still.water !== water) {
      still = document.createElement('canvas')
      still.width = scene.width
      still.height = scene.height
      still.water = water
      const bg = still.getContext('2d')
      bg.scale(scale, scale)
      landscape(bg, w, h, water)
      if (mobile) {
        bg.fillStyle = stops(bg.createLinearGradient(0,first-16,0,first+captions+gap*3),
          ['#040f2300','#051126dc','#041228eb','#081326dc','#09112744'])
        bg.fillRect(0,first-16,w,captions+gap*3+16)
      }
    }
    c.drawImage(still,0,0,w,h)
    for (const t of tablets) stele(c,t)
    lake(c,w,h,water,scale)
    c.fillStyle = stops(c.createLinearGradient(0,0,w,0),['#02051261','#02051200','#02051200','#02051200','#02051261'])
    c.fillRect(0,0,w,h)
    animate()
  }

  function lights() {
    fx.clearRect(0,0,w,h)
    fx.save()
    fx.globalCompositeOperation = 'lighter'
    const time = clock / 1000
    const shoot = time % 8
    if (shoot < 1.35 && !paused) {
      const x = w*(.87-shoot*.23), y = h*(.08+shoot*.16)
      fx.globalAlpha = Math.sin(shoot/1.35*Math.PI)*.65
      const g = stops(fx.createLinearGradient(x,y,x+w*.106,y-h*.074),['#ffffff','#a4d5ff50','#84bdff00'])
      polygon(fx,[x,y,x+w*.106,y-h*.074],null,g,1.1)
      star(fx,x,y,4,'#b2e0ff')
      fx.globalAlpha = 1
    }
    for (const [u,v,z,k] of sparks) {
      const a = Math.sin(time*1.5+z*tau)
      if (z < .4 && a > 0) star(fx,u*w,v*water,(1.8+2*k)*a,'#a9dcff',.62)
    }
    for (const t of tablets) {
      const {x, foot, height, half, model} = t
      const [sun,gold,fire] = metals[model.rank-1]
      const active = selected === model.name
      const chosen = pledged === model.name
      const count = counts[model.name] || 0
      const intensity = .5+.5*Math.sin(time*2 + x)
      star(fx,x,foot-height,half*(.12+intensity*.35),sun,.85)
      if (active || chosen) {
        const hue = chosen ? '#ffca63' : gold
        glow(fx,x,foot+1,half*2.3,half*.43,hue,.3+.18*intensity)
        fx.save()
        fx.translate(x,foot)
        fx.scale(1,.16)
        ring(fx,0,0,half*1.69,hue,2.1)
        if (!paused) {
          const f = (time*.56)%1
          fx.globalAlpha = (1-f)*.86
          ring(fx,0,0,half*(1.62+.55*f),hue,1.45)
        }
        fx.restore()
        if (chosen) star(fx,x,foot-height,half*.55,'#ffde94')
      }
      const n = Math.min(60, (6-model.rank)*6 + (active?10:0) + Math.ceil(6*Math.log2(1+count)))
      for (let i=0; i<n; i++) {
        const [u,v,z,k] = sparks[(i+31*model.rank)%sparks.length]
        const f = (v + time*(.046+k*.12))%1
        const xx = x + half*((u>.5?1:-1)*(.45+z*1.24) + Math.sin(f*7+k*12)*.25)
        const yy = foot - height*f
        const a = Math.sin(Math.PI*f) * (.61+.34*Math.sin(time*2+z*10))
        star(fx,xx,yy,(1.3+k*2.4)*Math.min(1,half/40),i%2 ? gold : sun,a)
      }
      for (let i = 0; i < 22; i++) {
        const [u,v,k] = sparks[i]
        const y = foot + height*(.04+u*u*.57)
        const l = (.12+.18*Math.sin(v*7+time))*half
        const xx = x + (k-.5)*2*half + Math.sin(u*13+time)*5
        fx.fillStyle = fire
        fx.globalAlpha = (.15+.15*Math.sin(time*1.9+k*10))*(1-u)
        fx.fillRect(xx,y,l,1)
      }
      fx.globalAlpha = 1
    }
    // A small shower of light travels from the offering button to the chosen seal.
    if (burst && clock-burst.start < 1700) {
      const {x,foot,height,half} = burst.target
      const seconds = (clock-burst.start)*.001
      const y = foot-height*.626
      for (const [u,v,k] of sparks.slice(0,96)) {
        const f = Math.min(1, Math.max(0,(seconds-v*.28)*1.62))
        const e = f*f*(3-2*f)
        const a = Math.sin(f*Math.PI)
        if (a > .01) star(fx,w*.5+(x-w*.5)*e+a*(k-.5)*w*.16,
          h*.9+(y-h*.9)*e-a*u*h*.19,1+u*5,'#ffe395',a*.86)
        const q = Math.min(1,Math.max(0, (seconds-.61)*(.94+u)))
        if (q>0 && q<1) {
          const r = half*(.26+1.95*k)*q
          star(fx,x+Math.sin(v*tau)*r,y+Math.cos(v*tau)*r+q*q*34,1+u*4,'#ffe991',1-q)
        }
      }
      const amount = Math.max(0,1-Math.abs(seconds-.72)*2)
      glow(fx,x,y,half*1.75,half*1.75,'#ffe59b',amount)
    } else burst = null
    fx.restore()
  }
  function tick(now) {
    if (now-last >= 1000/32) {
      clock += Math.min(now-last,80)
      last = now
      lights()
    }
    frame = requestAnimationFrame(tick)
  }
  function animate() {
    cancelAnimationFrame(frame)
    last = performance.now()
    if (!tablets.length) return
    lights()
    if (!paused && !document.hidden) frame = requestAnimationFrame(tick)
  }
  document.addEventListener('visibilitychange',animate)
  let pending
  window.addEventListener('resize',() => {
    cancelAnimationFrame(pending)
    pending = requestAnimationFrame(() => {
      for (const t of tablets) t.el.style.setProperty('--h','0px')
      paint()
    })
  })
  return {
    get paused() { return paused },
    pause(state) { paused = state; burst = null; animate() },
    display(items) { tablets = items; burst = null; paint() },
    highlight(name, mine, totals, celebrate) {
      selected = name
      pledged = mine
      counts = totals
      const target = tablets.find(t => t.model.name === mine)
      if (celebrate && target && !paused) burst = {target,start:clock}
      lights()
    }
  }
}
