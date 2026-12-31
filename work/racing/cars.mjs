// Three street racers in metres. Each asset has its wheels on Y=0, nose to -Z.
// Body sections run from the nose through the axles to the tail. Each row gives
// z, half-width, centre height, shoulder height. Adjust the roof independently.
import {Color, Mesh, MeshStandardMaterial} from 'three'
import {Shapes} from '../models/shapes.mjs'

const carbon = '#161827', recess = '#080e1a', aluminium = '#b9cddd', steel = '#47566c'
const ivory = '#ffefcb', white = '#efffff', led = '#bbfaff', red = '#ff1845'
const sides = [-1, 1], halfPi = Math.PI / 2
const designs = [
  {
    name: 'prop', paint: '#ff4825', accent: ivory, rim: '#ffbd60',
    axle: 1.25, radius: .36, spokes: 5,
    hull: [[-2.03,.83,.60,.57],[-1.86,.94,.68,.70],[-1.33,.99,.745,.865],
      [-.83,.96,.81,.80],[-.51,.92,.82,.76],[.44,.93,.82,.79],
      [1.22,1,.85,.91],[1.81,.96,.855,.84],[2,.85,.78,.72]],
    roof: [-.94,-.21,.55,1.47,.58,1.31]
  },
  {
    name: 'car1', paint: '#09d7ee', accent: '#ffce27', rim: white,
    axle: 1.18, radius: .378, spokes: 8,
    hull: [[-1.91,.825,.758,.72],[-1.72,.94,.82,.87],[-1.21,1,.872,.94],
      [-.69,.938,.91,.86],[.56,.94,.92,.89],[1.18,1,.93,.98],
      [1.75,.93,.957,.92],[1.9,.834,.91,.87]],
    roof: [-.87,-.29,1.26,1.76,.676,1.49]
  },
  {
    name: 'car2', paint: '#954cff', accent: '#e6ff24', rim: '#dae3ff',
    axle: 1.31, radius: .356, spokes: 6,
    hull: [[-2.11,.847,.445,.464],[-1.72,.956,.57,.76],[-1.28,1,.66,.829],
      [-.81,.915,.73,.72],[.45,.915,.74,.69],[1.31,1.02,.809,.9],
      [1.98,.99,.83,.83],[2.085,.908,.76,.715]],
    roof: [-1.23,-.303,.49,1.41,.556,1.18]
  }
]

const mix = (a,b,t) => a + (b-a)*t
const tint = (paint, other, t) => new Color(paint).lerp(new Color(other), t)
function section(rows,z) {
  const i = rows.findIndex(row => row[0] >= z)
  if (i < 1) return rows[i < 0 ? rows.length - 1 : 0]
  const a = rows[i-1], b = rows[i]
  return a.map((v,j) => mix(v,b[j],(z-a[0])/(b[0]-a[0])))
}

// Always wind the two halves outwards. Each paint panel is split at its
// creases so that highlights, windows and stripes share their exact edges.
class Body extends Shapes {
  face(color, sign, ...points) {
    const c = new Color(color)
    if (sign < 0) points.reverse()
    for (let i=1;i<points.length-1;i++) {
      for (const p of [points[0],points[i],points[i+1]]) {
        this.positions.push(...p)
        this.colors.push(c.r,c.g,c.b)
      }
    }
  }

  loft(a,b,colors,sign) {
    for(let i=0;i<colors.length;i++) {
      if (colors[i]) this.face(colors[i],sign,a[i],b[i],b[i+1],a[i+1])
    }
  }
}

function wheel(m,s,z,{radius:r, rim, spokes, accent}) {
  const arc = (x,radius,a) => [s*x, r+radius*Math.cos(a), z+radius*Math.sin(a)]
  const profile = [
    [.659,0,carbon],[.686,r-.025,'#282736'],[.716,r,'#23222e'],[.975,r,'#292837'],
    [1.008,r-.019,carbon],[1.023,r-.047,'#191c29'],[1.025,r*.798,carbon],
    [1.027,r*.75,rim],[1.025,r*.70,steel],[.996,r*.67,recess],
    [.99,r*.57,'#637284'],[.99,r*.39,carbon],[.999,.076,steel],
    [1.042,.069,carbon],[1.05,.039,accent]
  ]
  // Lathed tyre shoulders, stepped alloy lip, inset brake disc and centre cap.
  for (let i=0;i<28;i++) {
    const a = i*Math.PI/14, b = (i+1)*Math.PI/14
    const path = t => profile.map(([x,d]) => arc(x,d,t))
    const left = path(a), right = path(b)
    m.face(carbon,s,left[0],right[1],left[1])
    m.loft(left.slice(1),right.slice(1),profile.slice(1,-1).map(q=>q[2]),s)
    m.face(accent,s,[s*1.05,r,z],left.at(-1),right.at(-1))
    if (i%7===1 || i%7===2) {
      m.face(aluminium,s,arc(1.026,r*.855,a),arc(1.026,r*.884,a),
        arc(1.026,r*.884,b),arc(1.026,r*.855,b))
    }
  }
  m.box('#ff4439',[s*.999,r,z+.153],[.016,.171,.068])
  for (let i=0;i<spokes;i++) {
    const a = 2*i*Math.PI/spokes
    const arm = (offset,x) => [arc(x,.058,a+offset*.33),
      arc(x-.012,r*.49,a-.093+offset*.112),arc(x-.009,r*.721,a+.074+offset*.12)]
    m.loft(arm(1,1.042),arm(-1,1.042),[steel,rim],s)
    for (const d of sides) {
      m.loft(arm(d,1.042),arm(d,1.013),[d===1?aluminium:carbon,steel],-d*s)
    }
    m.drum(aluminium,[s*1.045,r+.052*Math.cos(a),z+.052*Math.sin(a)],.009,.009,.008,5,[0,0,halfPi])
  }
}

function livery(d) {
  if (d.name==='prop') return [d.paint,d.accent,d.paint]
  if (d.name==='car1') return [carbon,carbon,d.accent]
  return [d.accent,carbon,d.paint]
}

function shell(m,d,s) {
  const {paint, accent, hull, axle, radius:r} = d
  const arch = r+.039
  const zs = new Set(hull.map(row=>row[0]))
  for (const a of sides) {
    wheel(m,s,a*axle,d)
    zs.add(a*axle-arch-.025)
    zs.add(a*axle+arch+.025)
    for (let i=0;i<=16;i++) zs.add(a*axle-arch*Math.cos(i*Math.PI/16))
  }
  const darkPaint = tint(paint,carbon,.34), gloss = tint(paint,ivory,.14)
  let prev
  for (const z of [...zs].sort((a,b)=>a-b)) {
    const [,width,h,k] = section(hull,z)
    const dz = Math.abs(Math.abs(z)-axle)
    const cut = dz <= arch+1e-6
    const y = cut ? r+Math.sqrt(Math.max(0,arch**2-dz**2)) : .141
    const x = s*width
    const above = Math.max(k,y+.085)
    const lip = cut ? s*1.046 : x*1.009
    const rail = [
      [0,h,z],[s*.033,h,z],[s*.208,h-.003,z],[s*.235,h-.004,z],
      [.54*x,h-.015,z],[.79*x,above-.012,z],[.929*x,above,z],[x,above-.063,z],
      [x,mix(above-.063,y,.21),z],[x*.984,mix(above-.063,y,.67),z],
      [lip,y+.035,z],[lip,y,z],[s*.63,y,z]
    ]
    if (prev) m.loft(prev,rail,[...livery(d),paint,darkPaint,gloss,paint,
      darkPaint,paint,darkPaint,cut ? (d.name==='car1'?carbon:paint) : carbon,recess],s)
    if (z===hull[0][0] || z===hull.at(-1)[0]) {
      const dir = Math.sign(z)
      const centre = [0,.33,z]
      for(let i=0;i<rail.length-1;i++) {
        m.face(i<3?livery(d)[i]:paint,-s*dir,centre,rail[i],rail[i+1])
      }
      m.face(carbon,-s*dir,centre,rail.at(-1),[0,.141,z])
    }
    prev=rail
  }
  // Ground effects channel with a contrasting upper blade and lower splitter.
  const length = 2*(axle-arch-.025)
  m.box(carbon,[.972*s,.143,0],[.152,.089,length])
  m.box(accent,[1.043*s,.173,0],[.013,.026,length*.94])
  m.box(recess,[s*.375,.152,0],[.75,.06,3.72])
}

// Bowed windscreens and tapered pillars. Parallel bands are painted sky
// reflections; the lower panes are darker so the glazing reads in silhouette.
function cabin(m,d,s) {
  const {paint,roof:[start,front,back,end,w,h]} = d
  const rally = d.name==='car1', dart = d.name==='car2'
  const base = rally ? .856:dart ? .675:.77
  const glass = rally?'#123456':dart?'#261f4f':'#15223f'
  const shades = [carbon,glass,tint(glass,'#61ccff',.088),'#335277',
    '#526f96','#86b8d7','#7699bc','#23334a',carbon]
  const bands = [0,.132,.35,.60,.72,.801,.835,.911,.938,1]
  for (const dir of sides) {
    const z0 = dir===-1?start:end, z1 = dir===-1?front:back
    const wind = (u,v) => [
      s*u*mix(.812,w,v),
      mix(base,h-.041,v)+.042*(1-u*u),
      mix(z0,z1,v)+dir*(1-u*u)*mix(.125,.046,v)
    ]
    const panes = [0,.43,.789,.925,1]
    for(let i=1;i<bands.length;i++) {
      const a=bands[i-1], b=bands[i], shade=shades[i-1]
      const edge = v=>panes.map(u=>wind(u,v))
      m.loft(edge(a),edge(b),[shade,shade,shade,paint],-s*dir)
    }
    if (dir===1 && dart) {
      for(let i=0;i<5;i++) {
        const v=.20+.14*i
        m.box(carbon,[.32*s,wind(0,v)[1]+.015,wind(.4,v)[2]],[.66,.042,.102],[-.11,0,0])
      }
    }
  }
  const side = (u,v)=>[s*mix(.812,w,v),mix(base,h-.041,v),
    mix(mix(start,end,u),mix(front,back,u),v)]
  for(let i=1;i<bands.length;i++) {
    const a=bands[i-1], b=bands[i]
    const edge = v=>[0,.038,.599,.645,rally ? .966:.871,1].map(u=>side(u,v))
    const pane = i===1 || i===bands.length-1 ? carbon : shades[Math.max(1,i-2)]
    m.loft(edge(a),edge(b),[paint,pane,carbon,pane,rally?paint:carbon],s)
  }
  const eaves = (u,t)=>[s*u*w,h-.041*u*u+.024*Math.sin(t*Math.PI),
    mix(front,back,t)+.046*(1-u*u)*(2*t-1)]
  const edge = v=>[0,.033/w,.208/w,.235/w,.875,1].map(u=>eaves(u,v))
  for (let i=1;i<=6;i++) m.loft(edge((i-1)/6),edge(i/6),[...livery(d),paint,paint],s)
  // Mirror stalk, painted shell and silver-blue mirror glass.
  const mirrorZ = start+.456
  m.box(carbon,[s*.866,base+.129,mirrorZ],[.265,.039,.072],[0,-s*.25,s*.31])
  m.oval(carbon,[s*1.014,base+.195,mirrorZ],[.139,.071,.095],null,8)
  m.oval(rally?d.accent:paint,[s*1.014,base+.207,mirrorZ-.017],[.143,.069,.096],null,8)
  m.oval('#6995ae',[s*1.014,base+.193,mirrorZ+.059],[.106,.046,.043],null,8)
}

function sidePaint(m,d,s) {
  // Project decals just beyond the folded door skin, accounting for its taper.
  function panel(color,layer,...uv) {
    const verts = uv.map(([z,y])=>[s*(section(d.hull,z)[1]+.008+layer*.004),y,z])
    m.face(color,s,...verts)
  }
  const {accent} = d
  m.box(carbon,[s*.964,.677,.376],[.017,.029,.151],[0,-s*.077,0])
  if (d.name==='prop') {
    panel(carbon,0,[-.79,.202],[.366,.317],[.74,.686],[.74,.205])
    panel(ivory,1,[-.76,.291],[-.713,.368],[.575,.49],[.476,.39])
    panel(carbon,2,[-.405,.239],[-.192,.719],[.313,.719],[.099,.239])
    panel(ivory,3,[-.374,.26],[-.179,.698],[.278,.698],[.084,.26])
    // A slanted 07, painted from individual strokes.
    const strip = (z1,y1,z2,y2)=>panel(carbon,4,
      [z1+y1*.445,y1],[z1+y2*.445,y2],[z2+y2*.445,y2],[z2+y1*.445,y1])
    strip(-.434,.331,-.389,.625)
    strip(-.316,.331,-.271,.625)
    strip(-.434,.567,-.271,.625)
    strip(-.434,.331,-.271,.389)
    strip(-.232,.567,-.051,.625)
    panel(carbon,4,[-.101,.331],[.146,.571],[.199,.571],[-.031,.331])
    for (let i=0;i<3;i++) {
      const z=.51+.089*i
      panel(recess,2,[z-.124,.26],[z,.434],[z+.049,.47],[z-.062,.26])
    }
  } else if (d.name==='car1') {
    panel(carbon,0,[-.759,.235],[.72,.806],[.72,.237])
    panel(accent,1,[-.723,.217],[-.73,.301],[.695,.838],[.696,.761])
    for(let row=0;row<2;row++) for(let col=0;col<8;col++) {
      if ((row+col)%2) continue
      const z=-.69+col*.126+row*.022, y=.685-row*.115
      panel(white,2,[z,y-.115],[z+.023,y],[z+.149,y],[z+.126,y-.115])
    }
  } else {
    panel(carbon,0,[-.871,.205],[.825,.667],[.825,.184])
    panel(accent,1,[-.843,.203],[.359,.375],[.749,.564],[.232,.212])
    panel(recess,2,[.234,.214],[.789,.603],[.732,.304])
    panel('#c190ff',1,[-.659,.481],[.546,.63],[.184,.53])
  }
}

// The splitter and air intakes wrap the nose. Separate light signatures and
// exhaust clusters help identify the cars at a distance in the chase camera.
function bumpers(m,d,s) {
  const {hull,paint,accent} = d
  const rally = d.name==='car1', dart = d.name==='car2'
  const f = hull[0][0], b=hull.at(-1)[0]
  const face = (dir,color,layer,...uv) => m.face(color,-s*dir,
    ...uv.map(([x,y])=>[s*x,y,(dir<0?f:b)+dir*(.005+layer*.006)]))
  const nose = (color,layer,...uv)=>face(-1,color,layer,...uv)
  const tail = (color,layer,...uv)=>face(1,color,layer,...uv)
  const lip = dart ? .389:rally ? .496:.416
  m.box(carbon,[s*.423,.132,f+.058],[.847,.057,.26])
  m.box(accent,[s*.417,.141,f-.076],[.83,.014,.009])
  m.box(carbon,[s*.886,.15,f+.202],[.117,.082,.43],[0,s*.306,0])
  nose(carbon,0,[0,.169],[0,lip],[.373,lip],[.506,.169])
  nose(recess,1,[0,.196],[0,lip-.024],[.351,lip-.024],[.453,.196])
  nose(carbon,0,[.525,.194],[.43,lip-.043],[.813,lip+.006],[.764,.194])
  for (let i=0;i<3;i++) {
    const y=.211+i*.047
    nose('#363948',2,[0,y],[0,y+.009],[.36,y+.009],[.37,y])
    nose(steel,1,[.55,y],[.54,y+.016],[.756,y+.016],[.75,y])
  }
  if (rally) {
    nose(carbon,1,[0,.508],[0,.663],[.783,.692],[.708,.533])
    nose(white,2,[.425,.561],[.391,.635],[.738,.67],[.693,.565])
    for (const x of [.137,.388]) {
      m.drum(carbon,[s*x,.458,f-.034],.125,.121,.088,12,[halfPi,0,0])
      m.drum('#fff4ad',[s*x,.458,f-.084],.094,.099,.028,12,[halfPi,0,0])
    }
    m.box(carbon,[s*.164,1.53,.188],[.329,.091,.474],[.092,0,0])
    m.box(aluminium,[s*.161,1.554,-.054],[.294,.035,.017])
    m.box(carbon,[s*.467,.933,-1.39],[.197,.042,.297],[.069,0,0])
  } else if (dart) {
    nose(carbon,1,[.39,.389],[.799,.448],[.776,.231])
    nose(accent,2,[.402,.389],[.78,.43],[.755,.398],[.535,.371])
    nose(white,3,[.773,.429],[.754,.416],[.763,.26])
    nose(accent,1,[.256,.165],[.797,.177],[.614,.221])
    m.box(accent,[s*.868,.659,-1.864],[.046,.035,.445],[.64,0,s*.08])
  } else {
    nose(carbon,0,[.299,.549],[.813,.553],[.734,.404],[.443,.427])
    nose(led,1,[.36,.524],[.769,.536],[.735,.496],[.417,.485])
    nose(white,2,[.462,.467],[.718,.482],[.692,.449],[.487,.444])
    nose('#ffc937',2,[.766,.498],[.808,.531],[.739,.436])
    for (let i=0;i<3;i++) {
      m.box(carbon,[s*.376,.697+.012*i,-1.672+i*.092],[.203,.029,.063],
        [.115,-.287*s,-.036*s])
    }
  }
  // Cut-out rear diffuser, fins and an exhaust with a stepped titanium lip.
  tail(carbon,0,[0,.139],[0,.359],[.677,.359],[.832,.141])
  tail(recess,1,[0,.174],[0,.313],[.468,.313],[.55,.174])
  for (const x of [.121,.304,.481]) m.box(steel,[s*x,.189,b],[.023,.135,.195])
  m.box(carbon,[s*.307,.426,b+.01],[.307,.102,.042])
  for(let n=0;n<3;n++) m.box(accent,[s*(.23+n*.077),.427,b+.036],
    [.034,.063,.008],[0,0,s*.32])
  const x=dart ? .343:.637, y=dart ? .34:.288
  m.drum(steel,[s*x,y,b+.028],.112,.118,.142,12,[halfPi,0,0])
  m.drum(aluminium,[s*x,y,b+.099],.095,.102,.016,12,[halfPi,0,0])
  m.drum(recess,[s*x,y,b+.113],.083,.083,.016,12,[halfPi,0,0])
  if (rally) {
    tail(carbon,1,[.496,.49],[.653,.842],[.81,.851],[.78,.51])
    for(let j=0;j<3;j++) {
      const y=.549+j*.095
      tail(j===1?ivory:red,2,[.589+j*.034,y],[.617+j*.034,y+.074],[.78,y+.073],[.77,y])
    }
    m.box(carbon,[s*.401,1.479,1.492],[.803,.061,.406],[-.131,0,0])
    m.box(accent,[s*.801,1.474,1.495],[.036,.134,.411],[-.131,0,0])
    m.box(carbon,[s*.701,1.383,1.421],[.074,.18,.163])
  } else {
    tail(carbon,0,[0,.524],[0,.664],[.819,.70],[.716,.515])
    tail(red,1,[0,.603],[0,.63],[.783,.664],[.747,.622])
    if (dart) {
      tail(red,1,[.315,.558],[.416,.622],[.773,.656],[.708,.574])
      tail('#ffaaa6',2,[.394,.587],[.494,.612],[.726,.637],[.661,.6])
      m.box(carbon,[s*.477,.836,2],[.956,.048,.159],[-.19,0,0])
      m.box(accent,[s*.936,.859,2],[.06,.067,.216],[-.21,0,0])
    } else {
      for (let i=0;i<3;i++) {
        const x=.339+i*.132
        tail(red,2,[x,.547],[x+.045,.632],[x+.147,.64],[x+.089,.55])
        tail('#ffac97',3,[x+.02,.57],[x+.044,.614],[x+.088,.62],[x+.067,.57])
      }
      // Elevated GT wing, twin struts and painted end plates.
      m.box(carbon,[s*.547,.966,1.773],[.064,.328,.125],[.309,0,0])
      m.box(carbon,[s*.509,1.122,1.811],[1.02,.071,.278],[-.177,0,0])
      m.box(ivory,[s*.509,1.152,1.952],[1.02,.023,.019])
      m.box(paint,[s*1.018,1.131,1.831],[.041,.164,.351],[-.177,0,0])
      m.box(carbon,[s*1.041,1.131,1.831],[.008,.086,.245],[-.177,0,0])
    }
  }
}

export function cars() {
  const material = new MeshStandardMaterial({vertexColors:true,metalness:0,roughness:1})
  return designs.map(d => {
    const m = new Body()
    for (const s of sides) {
      shell(m,d,s)
      cabin(m,d,s)
      sidePaint(m,d,s)
      bumpers(m,d,s)
    }
    const mesh = new Mesh(m.finish(),material)
    mesh.name=d.name
    return mesh
  })
}
