// The skyline is a distant layer. Generate a wide, seeded panorama once per
// course and pan it with the camera, keeping the angular size of peaks stable.
function skiRandom(seed) {
  return () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296)
}

function skiSky(level) {
  const surface = document.createElement('canvas')
  const width = surface.width = 3000, height = surface.height = 1300
  const c = surface.getContext('2d'), random = skiRandom(689)
  const night = level === 3, dusk = level === 2
  const fill = (x,y,w,h,color) => {c.fillStyle=color; c.fillRect(x,y,w,h)}
  const gradient = c.createLinearGradient(0,0,0,630)
  const colors = night ? ['#100f3d','#193576','#38719e','#dfa5d7'] :
    dusk ? ['#282265','#965395','#ff9273','#fff1a3'] :
    ['#1354aa','#398ede','#84cdf5','#fff1cd']
  colors.forEach((v,i)=>gradient.addColorStop([0,.36,.77,1][i],v))
  fill(0,0,width,height,gradient)
  if (night) {
    for(let i=0;i<1700;i++) {
      const a = random()
      fill(random()*width,random()*600,a*3,a*3,'rgba(255,255,255,'+a+')')
    }
    c.globalCompositeOperation='screen'
    for (let j=0;j<3;j++) for (let x=0;x<width;x+=2) {
      const n=x/240+j*1.4
      const y=290+Math.sin(n+Math.sin(n*2)*.45)*70+j*50
      const g=c.createLinearGradient(0,y-210-random()*30,0,y)
      g.addColorStop(0,'#8235ff00')
      g.addColorStop(.84,j===2?'#5080ef44':'#16ffbe66')
      g.addColorStop(.98,'#65fedfaa')
      g.addColorStop(1,'#14ffd400')
      fill(x,y-250,2,250,g)
    }
    c.globalCompositeOperation='source-over'
  } else {
    // Thin, torn clouds. Clusters are drawn as one path to avoid hard seams.
    for (let i=0;i<50;i++) {
      const x=random()*width,y=150+random()*330, size=40+random()*170
      c.beginPath()
      for(let j=0;j<25;j++) {
        const a=random(), r=(1-Math.abs(a-.5))*size*(.08+random()*.18)
        const px=x+size*a*2,py=y+random()*9-a*size*.14
        c.moveTo(px+r,py)
        c.ellipse(px,py,r,r*.2,-.06,0,Math.PI*2)
      }
      c.fillStyle=dusk?'#ffe9c238':'#ffffff43'
      c.fill()
    }
  }
  const sx=1820,sy=night?216:285
  const halo=c.createRadialGradient(sx,sy,28,sx,sy,night?135:420)
  halo.addColorStop(0,night?'#91eaffac':'#fffdd8f0')
  halo.addColorStop(.26,night?'#75adfe50':'#ffeda27a')
  halo.addColorStop(1,'#ffe39100')
  fill(0,0,width,700,halo)
  c.beginPath(); c.arc(sx,sy,night?31:41,0,Math.PI*2)
  c.fillStyle=night?'#cffff9':'#fffde8'; c.fill()

  // A noisy height field folded across perspective ridges. Local slope
  // controls exposed rock, snow and shadow on each triangular face.
  const noise=Array.from({length:256*256},()=>random()-.5)
  const sample=(x,y)=>noise[(x&255)+((y&255)<<8)]
  function value(x,y) {
    const a=Math.floor(x),b=Math.floor(y),u=x-a,v=y-b
    return (sample(a,b)*(1-u)+sample(a+1,b)*u)*(1-v)+(sample(a,b+1)*(1-u)+sample(a+1,b+1)*u)*v
  }
  function range(peaks,base,palette,haze,seed) {
    const row=[], span=6
    const tones=palette.map(v=>v.match(/../g).map(hex=>parseInt(hex,16)))
    const fade=haze.match(/../g).map(hex=>parseInt(hex,16))
    const ink=tones.map(rgb=>Array.from({length:65},(_,k)=>
      'rgb('+rgb.map((v,i)=>Math.round(v+(fade[i]-v)*k/64)).join(',')+')'))
    for(let z=0;z<=74;z++) {
      let back, left
      for(let i=0;i<=width/span;i++) {
        const x=i*span
        const v=x+45*value(x/86,z/14+seed)
        let h=0
        for (const [cx,top,scale,slope] of peaks) {
          const dx=v-cx-z*slope
          h=Math.max(h,base-top-Math.abs(dx)*scale)
        }
        let n=0
        for(let k=1;k<=32;k*=2) n+=value(v*k/145+seed,z*k/19)*96/k
        const y=base-(h+n)*(1-z/78)+z*1.1
        const p=[x,y],old=row[i]
        if(z && i) {
          const cliff=(left[1]-y)/span, depth=(y-old[1])/5
          const sun=cliff+depth*.4
          const stone=(Math.abs(cliff)>.9 || depth>1.5) && y>base-h*.84+20*value(x/44,z/12)
          const shade=stone?(sun<0?0:1):sun<-.4?2:sun<.35?3:sun<1?4:5
          const fog=Math.min(64,Math.max(0,Math.floor(65-((base-y)/4.8))))
          c.fillStyle=ink[shade][fog]
          c.beginPath();c.moveTo(back[0]-.6,back[1]-.6);c.lineTo(old[0]+.5,old[1]-.6)
          c.lineTo(x+.5,y+1);c.lineTo(left[0]-.6,left[1]+1);c.fill()
        }
        back=old;left=p;row[i]=p
      }
    }
    fill(0,base+42,width,650,'#'+haze)
  }
  const fog=night?'648cb8':dusk?'ffb592':'bee2ff'
  const far=night?['252661','474987','2d4687','6760a3','77a0de','b5f1fa']:
    dusk?['542c63','ad5671','865184','c67b8b','ffc398','ffedbb']:
    ['3565a5','758ec0','739ad4','afc7e8','fff3e7','fffbe7']
  range(Array.from({length:21},(_,i)=>[i*150,316+random()*130,.62,random()*2-1]),598,far,fog,89)
  range([[200,230,.6,2],[760,264,.67,-1],[1100,338,.72,1],[1430,403,.95,1],
    [1650,363,1.04,-1],[2010,253,.88,-1.6],[2150,148,.71,2],[2600,270,.7,-2],[2850,310,.65,1]],
    680,night?['161642','314880','233977','435ba3','7d9fe4','c2f9fd']:
      dusk?['392147','954467','553b71','9e5888','ffac72','fff3bc']:
      ['233e76','647eb2','4178bc','81a9de','ffecd8','fffffb'],fog,3)
  // Scatter a band of cloud around the mountain feet.
  const mist=c.createLinearGradient(0,454,0,725)
  mist.addColorStop(0,'#'+fog+'00');mist.addColorStop(1,'#'+fog)
  fill(0,454,width,280,mist)
  for(let i=0;i<300;i++) {
    c.beginPath();c.ellipse(random()*width,570+random()*95,random()*167,random()*15,-.04,0,Math.PI*2)
    c.fillStyle=night?'#b7bbff10':'#ffffff15';c.fill()
  }
  const texture = new THREE.CanvasTexture(surface)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}
