function skiRing(m,f) {
  const {x,at:d,width:r}=f, high=f.kind==='sky'
  const y=high?6.1:1.94, bright=high?0xffe35a:0x2bffeb, dark=high?0xf88a1a:0x00858d
  const point=(a,rad,z=0)=>[x+Math.cos(a)*rad,y+Math.sin(a)*rad,d+z]
  for(let i=0;i<56;i++) {
    const a=i*TAU/56,b=(i+1)*TAU/56
    for(const [inner,outer,color] of [[r,r+.12,dark],[r-.16,r,bright],[r-.21,r-.16,0xffffff]]) {
      m.quad(point(a,inner),point(b,inner),point(b,outer),point(a,outer),color)
    }
    if(i%7<3) m.quad(point(a,r+.22),point(b,r+.22),point(b,r+.3),point(a,r+.3),dark)
  }
  for(const sign of [-1,1]) {
    for(const a of [1.26,1.66]) {
      const u=x+sign*a
      m.tri([u,y+.29,d],[u,y-.29,d],[u-sign*.36,y,d],dark)
    }
    if(!high) {
      m.box(x+r*sign,0,d,.22,1.95,.18,dark)
      m.box(x+r*sign,1,d,.26,.36,.2,0xffffff)
      for(let i=0;i<3;i++) {
        const z=d-4-i*2.3
        m.quad([x,0.06,z],[x+sign*.85,.06,z-.68],[x+sign*.85,.06,z-.35],[x,.06,z+.33],dark)
      }
    }
  }
  const top=[x,y+.78,d],bottom=[x,y-.72,d],front=[x,y,d-.39]
  for(const sign of [-1,1]) {
    const tip=[x+.46*sign,y,d]
    m.tri(top,tip,front,sign>0?bright:0xffffff)
    m.tri(bottom,tip,front,sign>0?dark:bright)
  }
}

function obstacle(f,p) {
  const {x,at:d,width:r}=f, m=new SnowMesh(), rng=skiRandom(d+66)
  if (f.kind==='ring'||f.kind==='sky') skiRing(m,f)
  if (f.kind==='pine') {
    pine(m,x,d,5.6,p,rng,true)
    m.box(x,.25,d,.57,.95,.56,0xff472a,0xfa4932)
    m.box(x,.57,d,.58,.25,.58,0xfffce5)
  }
  if (f.kind==='rock') boulder(m,x,d,r,p,rng)
  if (f.kind==='log') {
    shadow(m,x-r,d,.39,2*r,p)
    m.box(x,.05,d,r*2,.69,.68,0x8a4735,0xdaa560,p.light)
    for(let i=-3;i<=3;i++) {
      m.box(x+i*1.2,.05,d,.35,.7,.7,0x4b3340,0x603e3c,p.light)
    }
    for (const dir of [-1,1]) {
      m.line([x,.66,d-.36],[x+dir*.55,.26,d-.36],.085,0xffef84)
    }
  }
  if (f.kind==='rift') {
    const end=d+f.length, l=x-r, u=x+r
    for (let z=d;z<end;z+=2) {
      m.quad([l,-6,z],[u,-6,z],[u,-6,z+2],[l,-6,z+2],0x11203e)
      for(const side of [l,u]) {
        m.quad([side,0,z],[side,0,z+2],[side,-7,z+2],[side,-7,z],p.deep)
        m.tri([side,0,z],[side,0,z+2],[side,-4*rng(),z+1],0x37aacb)
      }
    }
    for(const z of [d,end]) {
      m.quad([l,0,z],[u,0,z],[u,-7,z],[l,-7,z],0x18366b)
      for(let i=l;i<u;i+=.5) {
        m.tri([i,0,z-.01],[i+.5,0,z-.01],[i+.2,-1-rng()*4,z-.01],rng()>.5?0x57c3eb:0x3179b4)
        m.quad([i,.05,z],[i+.5,.05,z],[i+.5,.05,z-.5],[i,.05,z-.5],
          (i-l)%1===0?0xfd4936:0xfff8be)
      }
    }
    for(const side of [l,u]) {
      m.box(side,0,d,.16,2,.16,0xe5422b)
      m.tri([side-.44,1.55,d-.13],[side+.44,1.55,d-.13],[side,2.32,d-.13],0xff532e)
      m.box(side,1.83,d-.15,.075,.28,.05,0xffffff)
    }
    const dir=-Math.sign(x)
    for(let j=0;j<3;j++) {
      const u=x+dir*(j*1.7+1)
      for (const a of [-1,1]) {
        m.line([u,.08,d-5],[u-dir*1.2,.08,d-5+1.65*a],.14,0xff5a2a)
      }
    }
  }
  return m.finish()
}

// Hang gondolas on a catenary crossing each valley.
function cableway(d,p) {
  const m=new SnowMesh()
  const wire=x=>[x,10+x*x*.009,d+x*.34]
  for(let x=-30;x<30;x+=2) m.line(wire(x),wire(x+2),.05,0x172946)
  for (const x of [-17,17]) {
    m.box(x,0,d+x*.34,.55,13,.53,0x284764)
    m.box(x,12.4,d+x*.34,2.8,.46,.55,0x314565)
  }
  for(const x of [-9,6,19]) {
    const [,y,z]=wire(x)
    m.box(x,y-1.5,z,.12,1.65,.11,0x243651)
    m.box(x,y-3.58,z,2.5,2.3,1.82,0xed372a,0x8e2e36,0xfffde7)
    m.box(x,y-2.81,z,2.53,1.27,1.86,0x213359,0x121c3e)
    for(const u of [-.78,0,.78]) {
      m.box(x+u,y-2.7,z-.95,.67,1,.06,0x507bac)
      m.box(x+u,y-1.95,z-.99,.68,.2,.04,0x9ddaf5)
    }
    m.box(x,y-1.51,z,2.65,.21,1.98,0xfff1de)
    m.box(x,y-3.65,z,2.22,.13,1.73,0x213359)
  }
  return m.finish()
}

function finishArch(d,p) {
  const m=new SnowMesh()
  for (const x of [-9.5,9.5]) {
    m.box(x,0,d,.56,7.5,.6,0xee3f24,0xaf2a22)
    for(let y=.3;y<7;y+=1.25) m.box(x,y,d,.6,.51,.62,p.light)
  }
  for (let i=0;i<32;i++) {
    for(let j=0;j<3;j++) {
      const t=(i+j)%2?0x172748:0xfffbe6
      m.box((i-15.5)*.61,6+j*.51,d,.615,.52,.32,t)
      m.box((i-15.5)*.61,.045,d+j*.61,.615,.01,.61,t)
    }
  }
  return m.finish()
}
