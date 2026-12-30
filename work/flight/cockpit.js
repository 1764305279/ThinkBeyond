function makeCockpit(m, scene) {
  const {group,box,round,cyl,tube,ball,decal,label,batch}=m
  const shell=group(scene)
  const ink='#101f3e', slate='#254568', light='#74adc0', cream='#ffe3af'
  const red='#ff5631', amber='#ffb028'
  box(shell,ink,0,-.08,-1.99,5,.16,4.2)
  box(shell,slate,0,2.945,-1.86,4.951,.18,4.01)
  box(shell,ink,0,2.738,-3.636,4.986,.429,.431)
  box(shell,ink,0,.469,-2.33,4.99,.962,.82)
  box(shell,slate,0,1.089,-2.257,4.99,.458,.54)
  box(shell,ink,0,1.277,-2.257,4.99,.149,.81)
  box(shell,'#49738c',0,1.366,-2.257,4.99,.042,.735)
  for(const s of [-1,1]){
    box(shell,slate,s*2.416,1.012,-1.792,.146,2.071,3.91)
    box(shell,ink,s*2.441,1.58,-1.217,.202,2.86,.192)
    const brace=group(shell,s*1.51,2.001,-3.32)
    brace.rotation.z=-s*.349
    brace.rotation.x=.305
    box(brace,ink,0,0,0,.177,1.989,.217)
    box(brace,light,0,0,.115,.108,1.91,.045)
    for(let i=0;i<5;i++) ball(brace,ink,0,.676-i*.324,.149,.051,.051,.035)
    box(shell,'#e2ccac',s*1.719,2.712,-1.885,.529,.482,3.636).rotation.z=-s*.472
    for(let i=0;i<9;i++){
      const x=s*(.81+.147*i)
      box(shell,ink,x,1.177,-1.938,.116,.144,.088)
      box(shell,i%3?'#eff3e9':red,x,1.188,-1.889,.083,.083,.049).rotation.x=.373
      box(shell,i%2?'!#ffb431':'!#6fffc2',x,1.291,-1.88,.08,.017,.013)
    }
    round(shell,ink,s*.531,1.057,-1.922,.405,.405,.114,.055)
    tube(shell,'#769aba',s*.531,1.063,-1.853,.157,.015)
    for(let i=0;i<15;i++){
      const a=(i-7)*.32
      box(shell,i>11?red:cream,s*.531+Math.sin(a)*.125,1.063+Math.cos(a)*.125,-1.846,.011,.033,.012).rotation.z=-a
    }
    const lever=group(shell,s*.801,.86,-1.848)
    box(lever,light,0,0,.03,.041,.21,.057).rotation.x=.29
    cyl(lever,red,0,.091,.061,.047,.118).rotation.z=Math.PI/2
  }
  round(shell,ink,0,1.06,-1.914,.626,.426,.119,.045)
  round(shell,ink,0,1.393,-2.132,.513,.119,.244,.062)
  label(shell,0,1.391,-2.006,.423,.083,'TB  •  007',cream)
  batch(shell)
  const needles=[-1,1].map(s=>{
    const g=group(scene,s*.531,1.063,-1.823)
    box(g,'!#ff7842',0,.043,0,.014,.153,.011)
    ball(g,cream,0,0,.01,.045,.045,.022)
    return g
  })
  const screen=decal(scene,0,1.071,-1.851,.543,.342,()=>{},320)
  const yoke=group(scene,0,.855,-1.621)
  cyl(yoke,slate,0,0,-.117,.059,.323).rotation.x=Math.PI/2
  round(yoke,ink,0,0,0,.606,.08,.077,.033)
  round(yoke,slate,0,.011,.024,.216,.141,.07,.045)
  for(const s of [-1,1]){
    const grip=group(yoke,s*.292,.079,0)
    grip.rotation.z=-s*.124
    round(grip,ink,0,0,0,.077,.231,.082,.029)
    cyl(grip,red,0,.121,0,.025,.022)
    ball(grip,'#fff4dd',0,-.015,.049,.116,.142,.109)
    ball(grip,'#ffead2',-s*.04,.029,.056,.061,.083,.063)
    const cuff=cyl(grip,ink,0,-.126,.112,.063,.163,.054)
    cuff.rotation.x=-.662
    cyl(grip,amber,0,-.097,.09,.061,.021).rotation.x=-.662
  }
  batch(yoke)
  let last=''
  return f=>{
    yoke.rotation.z=-f.bank*.031
    yoke.position.y=.954+f.pitch*.003
    needles[0].rotation.z=f.power?1.75-f.height*.0034:2.35
    needles[1].rotation.z=f.power?2.21-f.fuel*.039:2.35
    const key=[f.power,Math.round(f.height),Math.round(f.bank),Math.round(f.pitch),Math.ceil(f.fuel)].join()
    if(last===key) return
    last=key
    screen.draw((c,w,h)=>{
      c.fillStyle='#061a2b'
      c.fillRect(0,0,w,h)
      if(!f.power) return
      c.save()
      c.beginPath()
      c.arc(160,102,81,0,Math.PI*2)
      c.clip()
      c.translate(160,102)
      c.rotate(-f.bank*.0175)
      c.fillStyle='#269bef'
      c.fillRect(-120,-120,240,240)
      c.fillStyle='#b36739'
      c.fillRect(-120,f.pitch*2,240,240)
      c.fillStyle='#fff'
      for(let i=-2;i<=2;i++) c.fillRect(i?-25:-98,i*23+f.pitch*2,i?50:196,3)
      c.restore()
      c.fillStyle='#ffdc56'
      for(let i of [90,177]) c.fillRect(i,103,53,6)
      c.fillStyle='#7dffcb'
      c.textAlign='center'
      c.font='bold 23px monospace'
      c.fillText('ALT',43,71)
      c.fillText('FUEL',275,71)
      c.fillText(Math.round(f.height),43,109)
      c.fillText(Math.ceil(f.fuel),275,109)
    })
  }
}
