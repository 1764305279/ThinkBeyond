function makeCabin(m, scene) {
  const {T,group,mesh,box,ball,cyl,tube,round,contour,label,shade,batch,mug}=m
  const shell=group(scene)
  const milk='#fff0ce', gold='#ffb621', blue='#1664a5', ocean='#103369', ink='#13243e'
  const coral='#e74d31', mint='#2fcac1', light='!#ffefb8'
  box(shell,ink,0,-.06,5,4.8,.12,11)
  box(shell,'#1c4870',0,.003,5,1.71,.012,10)
  box(shell,milk,0,2.94,4.98,4.7,.12,10.23)
  box(shell,'#dfc5a7',0,1.46,10.2,4.66,3,.12)
  round(shell,ocean,0,1.16,10.1,1.42,2.32,.12,.23)
  for(const s of [-1,1]) {
    // Swept wings and winglets, seen through the rounded cabin windows.
    const wing=group(shell,s*2.19,.65,4.74)
    wing.rotation.z=s*.079
    wing.rotation.y=-s*.26
    box(wing,'#cfdee7',s*3.71,0,0,7.58,.128,2.64)
    box(wing,'#9abaa9',s*3.71,-.02,.93,7.58,.165,.16)
    box(wing,coral,s*7.47,.548,.052,.155,1.22,1.78).rotation.z=-s*.24
    box(wing,gold,s*7.578,.902,.052,.17,.179,1.83)
    ball(wing,'!#fffdbf',s*7.57,1.12,-.691,.155,.146,.168)
    box(shell,gold,s*.768,.016,5,.043,.01,10)
    box(shell,light,s*.542,2.875,5,.074,.02,10.1)
    box(shell,'#64a2be',s*2.31,.44,5,.12,.88,10.2)
    box(shell,blue,s*2.22,.81,5,.18,.111,10.2)
    box(shell,gold,s*2.21,.875,5,.18,.038,10.2)
    box(shell,'#6392b8',s*1.92,2.69,5,1.08,.58,10.25).rotation.z=-s*.34
    for (let i=0;i<5;i++) {
      const z=1+2.04*i
      const wall=group(shell,s*2.27,1.665,z)
      wall.rotation.y=-s*Math.PI/2
      const cut=contour(2.052,1.64,0)
      cut.holes.push(contour(1.067,1.199,.48))
      mesh(wall,new T.ExtrudeGeometry(cut,{depth:.055,bevelEnabled:false,curveSegments:5}),milk,0,0,0)
      for (const [b,c,a] of [[.2,'#eac69b',.04],[.124,'#fff6da',.079],[.056,'#76a2bd',.104]]) {
        const trim=contour(1.044+b,1.184+b,.49+b*.45)
        trim.holes.push(contour(.974+b,1.114+b,.45+b*.45))
        mesh(wall,new T.ExtrudeGeometry(trim,{depth:.04,bevelEnabled:false,curveSegments:5}),c,0,0,a)
      }
      const bin=group(shell,s*1.54,2.638,z)
      bin.rotation.y=-s*Math.PI/2
      round(bin,'#ffe4b9',0,0,0,2.011,.512,.528,.119).rotation.x=-.3
      round(bin,milk,0,.02,.222,1.983,.445,.117,.087).rotation.x=-.3
      round(bin,blue,0,-.087,.313,.369,.063,.025,.027)
      box(bin,light,0,-.258,-.116,1.913,.056,.136)
    }
    for (const z of [1.9,3.5,5.28,7.15,9.14]) {
      if (s===1 && z===3.5) continue
      const seat=group(shell,s*1.45,0,z)
      for (const side of [-1,1]) {
        box(seat,'#71869e',side*.383,.246,0,.091,.464,.563)
        box(seat,ink,side*.586,.544,.042,.091,.34,.428)
        round(seat,'#1a3b62',side*.586,.731,-.024,.109,.102,.681)
        round(seat,milk,side*.586,.779,-.024,.119,.077,.69)
      }
      round(seat,ocean,0,.401,-.056,1.151,.203,.999,.082)
      round(seat,blue,0,.491,-.081,1.119,.165,.97,.077)
      const back=group(seat,0,1.088,.39)
      back.rotation.x=.117
      round(back,ocean,0,0,0,1.232,1.66,.31,.207)
      round(back,blue,0,.01,-.131,1.182,1.61,.247,.19)
      round(back,'#318bc9',0,.13,-.211,.91,1.207,.116,.129)
      round(back,milk,0,.615,-.082,.768,.49,.473,.083)
      round(back,'#f2c79f',0,-.212,.166,.86,.553,.068,.068)
      round(back,'#ffe4c3',0,-.206,.199,.835,.512,.016,.068)
      box(back,'#8297ab',0,.041,.225,.111,.091,.04)
      box(back,coral,0,.448,.17,.124,.052,.03)
    }
    box(shell,'#274768',s*1.58,1.47,0,1.682,2.94,.17)
    round(shell,'#2f6187',s*1.535,1.47,.073,1.523,2.77,.112,.201)
    box(shell,milk,s*.732,1.251,.065,.112,2.502,.14)
    box(shell,gold,s*.647,.015,.912,.044,.022,1.801)
  }
  box(shell,ocean,0,2.671,.019,1.532,.568,.167)
  round(shell,ink,0,2.6,.126,1.493,.366,.056,.047)
  label(shell,0,2.6,.159,1.21,.221,'▲  驾驶舱   COCKPIT')
  for(const z of [1.69,1.45,1.21]) box(shell,gold,0,.015,z,1.24,.02,.098)
  for(const z of [4.24,5.84]) box(shell,mint,0,.015,z,1.24,.02,.098)
  for(const i of [-1,1]) {
    round(shell,'#ffdb9c',i*1.512,2.32,.174,.756,.259,.068,.06)
    label(shell,i*1.512,2.32,.213,.631,.177,i<0?'电力  PWR':'TB  007',ink)
  }
  batch(shell)
  const person=makePassenger(m,scene)
  const trolley=group(scene)
  const chassis=group(trolley)
  shade(chassis,0,.023,0,1.67,1.44)
  round(chassis,'#42556e',0,.529,0,.83,.849,.678,.073)
  round(chassis,coral,0,.503,.067,.802,.739,.651,.064)
  for (let i=0;i<2;i++) {
    round(chassis,'#ff9449',0,.691-i*.214,.397,.702,.191,.04,.032)
    round(chassis,ink,0,.721-i*.214,.427,.188,.044,.016,.014)
  }
  round(chassis,ink,0,.242,.412,.691,.184,.077)
  label(chassis,0,.243,.452,.659,.111,'应急电池  24V','#84ffdd')
  round(chassis,'#fff0cc',0,.931,0,.912,.118,.809,.048)
  round(chassis,'#aa653f',0,.994,0,.81,.022,.668,.022)
  for(const s of [-1,1]) {
    cyl(chassis,ink,s*.353,.969,.39,.036,.391).rotation.x=.54
    for(const z of [-.244,.244]) cyl(chassis,ink,s*.337,.102,z,.098,.065).rotation.z=Math.PI/2
  }
  cyl(chassis,'#394b5d',0,1.139,.491,.043,.817).rotation.z=Math.PI/2
  batch(chassis)
  const battery=group(trolley,.273,1.049,.312)
  battery.rotation.x=-.74
  round(battery,ink,0,0,0,.253,.103,.026,.016)
  const cells=Array.from({length:4},(_,i)=>box(battery,'!#4effbd',-.075+i*.049,0,.016,.034,.058,.008))
  const load=group(trolley,0,1.004,0)
  mug(load,-.171,.117,.052,true)
  cyl(load,'#edece5',.174,.185,-.076,.084,.361)
  cyl(load,coral,.174,.331,-.076,.088,.104)
  cyl(load,ink,.174,.399,-.076,.067,.031)
  const brake=round(trolley,coral,0,1.137,.5,.223,.103,.106)
  const panel=group(scene,-1.529,1.41,.178)
  const base=group(panel)
  round(base,ink,0,0,0,1.221,1.37,.165,.109)
  round(base,'#527697',0,.003,.072,1.148,1.281,.063,.07)
  round(base,'#081e37',0,.283,.112,1.013,.469,.049)
  label(base,0,.408,.144,.973,.107,'应急供电   /   AUX 24V')
  for(let i=0;i<6;i++) box(base,i%2?gold:ink,-.409+.16*i,-.532,.123,.084,.076,.028).rotation.z=-.39
  for(const x of [-.407,.407]){
    cyl(base,ink,x,-.223,.169,.121,.095).rotation.x=Math.PI/2
    cyl(base,gold,x,-.223,.224,.08,.058).rotation.x=Math.PI/2
    tube(base,coral,x,-.344,.196,.09,.021)
  }
  round(base,ink,0,-.235,.155,.456,.476,.077)
  batch(base)
  const lever=group(panel,0,-.223,.184)
  for(const x of [-.124,.124]) box(lever,milk,x,0,.108,.037,.039,.253)
  cyl(lever,coral,0,0,.238,.065,.413).rotation.z=Math.PI/2
  const bars=Array.from({length:5},(_,i)=>box(panel,'!#63ffd2',-.336+i*.168,.227,.155,.13,.123,.024))
  const lamps=[-1,1].map(s=>ball(scene,light,s*.765,2.326,.179,.155,.155,.155))
  function update(f,t,dt,menu) {
    person(f,t,dt,menu)
    trolley.visible=!menu
    trolley.position.set(f.cart.sway*.069,.014+f.cart.bounce,.484+f.cart.z)
    trolley.rotation.z=f.cart.sway*.057
    load.rotation.z=.096*f.cart.sway
    load.rotation.x=-f.pitch*.01+f.cart.bounce*2
    for(const cell of cells) cell.material=m.material(f.power || f.cart.docked?'!#4effbd':'!#ffb02e')
    brake.material=m.material(f.cart.brake?'!#ff402e':'!#34ffb2')
    lever.rotation.x=f.power?-.917:.917
    bars.forEach((bar,i)=>{
      bar.material=m.material(f.power?'!#60ffcf':f.cart.docked?'!#ffb732':i===0?'!#ff3824':'#384357')
    })
    for(const l of lamps) l.material=m.material(f.power?light:Math.sin(t*8)>0?'!#ff3100':'#bc300b')
  }
  return {update,trolley}
}
