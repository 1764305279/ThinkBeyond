// A separate perspective pass keeps the hands and tips within reach on
// narrow phones. These are solid meshes, lit and articulated in camera space.
function skiGear() {
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(90,1,.01,8)
  const key=new THREE.DirectionalLight(0xfff0d8,2.35)
  key.position.set(-4,6,2)
  scene.add(key,new THREE.HemisphereLight(0xe6f5ff,0x96acde,2.05))
  const black=0x13213b, navy=0x284467, white=0xebf7ff, orange=0xff4a1d, teal=0x12d9da
  function mesh(group,geo,color,x,y,z) {
    const obj=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({color,roughness:.68,flatShading:true,side:THREE.DoubleSide}))
    group.add(obj)
    obj.position.set(x,y,z)
    return obj
  }
  function pad(g,t,x,y,z,w,h,l) {
    const a=mesh(g,new THREE.SphereGeometry(1,12,9),t,x,y,z)
    a.scale.set(w,h,l)
    return a
  }
  function box(g,t,x,y,z,w,h,l) {return mesh(g,new THREE.BoxGeometry(w,h,l),t,x,y,z)}
  function rod(g,t,x,y,z,r,h) {return mesh(g,new THREE.CylinderGeometry(r,r,h,14),t,x,y,z)}
  function glove(side) {
    const hand=new THREE.Group()
    const sleeve = new THREE.Group()
    sleeve.position.set(.08,-.04,.05)
    sleeve.rotation.z=.85
    sleeve.rotation.x=-.58
    hand.add(sleeve)
    pad(sleeve,orange,0,-.35,0,.195,.42,.193)
    for(const [y,r,h,t] of [[-.19,.19,.045,white],[-.133,.185,.06,navy],[-.078,.176,.06,black]]) {
      rod(sleeve,t,0,y,0,r,h)
    }
    const stick = new THREE.Group()
    stick.rotation.z=.39;stick.rotation.x=1.05
    stick.position.set(-.08,0,-.03)
    hand.add(stick)
    rod(stick,black,0,-.77,0,.018,1.48)
    rod(stick,teal,0,-.56,0,.019,.47)
    rod(stick,orange,0,-1.28,0,.02,.16)
    rod(stick,black,0,-1.41,0,.098,.025)
    rod(stick,navy,0,0,0,.052,.4)
    rod(stick,black,0,.22,0,.075,.06)
    rod(stick,orange,0,.255,0,.052,.015)
    pad(hand,black,.025,.006,0,.161,.16,.132)
    pad(hand,navy,.045,.035,.036,.144,.13,.111)
    for(let i=0;i<4;i++) {
      const y=.125-i*.067,x=-.094+Math.abs(i-1.3)*.015
      pad(hand,black,x,y,-.067,.093,.05,.096).rotation.z=.1
      pad(hand,i===0?orange:navy,x-.021,y+.012,-.035,.079,.035,.064)
    }
    pad(hand,black,-.055,.046,.103,.068,.137,.063).rotation.z=.52
    pad(hand,white,-.061,.066,.125,.051,.102,.05).rotation.z=.52
    for (const a of [-1,1]) box(hand,teal,.061+a*.028,.075,.147,.012,.085,.01).rotation.z=-a*.7
    hand.scale.x=side
    scene.add(hand)
    return hand
  }
  function board() {
    const g=new THREE.Group()
    // Follow the curved shovel of the ski with the base and its inlays.
    const sections=[[0,.103,0],[.92,.091,0],[1.12,.103,.022],[1.24,.105,.069],[1.305,.09,.126],[1.34,.05,.16],[1.35,.006,.17]]
    function strip(size,h,t) {
      const vs=[],indices=[]
      sections.forEach(([d,w,y],i)=>{
        for(const s of [-1,1]) vs.push(w*s*size,y+h,-d)
        if(i) indices.push(i*2-2,i*2-1,i*2,i*2,i*2-1,i*2+1)
      })
      const geo=new THREE.BufferGeometry()
      geo.setAttribute('position',new THREE.Float32BufferAttribute(vs,3))
      geo.setIndex(indices);geo.computeVertexNormals()
      mesh(g,geo,t,0,0,0)
    }
    strip(1,0,black);strip(.9,.005,white);strip(.8,.008,orange)
    for(const [d,l,t] of [[.63,.61,black],[.87,.072,teal],[.78,.024,white]]) {
      box(g,t,0,.014,-d,.142,.006,l)
    }
    for (const d of [.985,1.06]) for(const s of [-1,1]) {
      box(g,white,s*.036,.034,-d,.026,.008,.108).rotation.y=-s*.78
    }
    scene.add(g)
    return g
  }
  const hands=[glove(-1),glove(1)],skis=[board(),board()]
  return function draw(renderer,s,aspect,time,tilt) {
    camera.aspect=aspect;camera.updateProjectionMatrix()
    const narrow=Math.min(1,aspect/.98), move=s.vx/13
    const bob=Math.sin(time*4)*.014
    const air=Math.min(1,s.height*.56)
    for (let i=0;i<2;i++) {
      const hand=hands[i], ski=skis[i],side=i*2-1
      hand.position.set(side*aspect*.822-move*.03,-.808+bob+side*move*.09+air*.108,-1)
      hand.rotation.set(-.12+air*.22,side*.2,side*.1+move*.19)
      hand.scale.set(side*narrow,narrow,narrow)
      ski.position.set((side*.255+move*.03)*narrow,-.929+air*.055+side*tilt*.17,0)
      ski.scale.x=narrow
      ski.rotation.set(.014+air*.09+side*bob*.68,side*.018+move*.077+side*air*.054,move*.43)
    }
    renderer.clearDepth()
    renderer.render(scene,camera)
  }
}
