function makeSky(m, scene) {
  const {T,group,box,ball,cyl,batch}=m
  const world=group(scene,0,1.6,-1)
  const dome=new T.Mesh(new T.SphereGeometry(420,32,20),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    vertexShader:`varying vec3 dir;
      void main(){ dir=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader:`varying vec3 dir;
      void main(){
        vec3 n=normalize(dir);
        vec3 c=mix(vec3(.98,.81,.54),vec3(.17,.69,1.),smoothstep(-.22,.115,n.y));
        c=mix(c,vec3(.027,.235,.815),smoothstep(.07,.66,n.y));
        float sun=max(dot(n,normalize(vec3(.6,.38,-.91))),0.);
        c+=vec3(1.,.83,.39)*(.47*pow(sun,17.)+.86*pow(sun,490.));
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
  }))
  dome.renderOrder=-1
  world.add(dome)
  const clouds=group(world), land=group(world), airport=group(world)
  let seed=67
  const rand=()=> (seed=seed*16807%2147483647)/2147483647
  function cloud(parent,x,y,z,k,dark=false) {
    const g=group(parent,x,y,z)
    for(let i=-3;i<=3;i++){
      const b=4-Math.abs(i)
      ball(g,dark?i%2?'#455083':'#5b6191':i%2?'#fff6ed':'#fffcf8',
        i*2.66,rand()+b*.72,rand()*2,5+rand()*3,2.5+b*1.45,6+rand()*3)
    }
    ball(g,dark?'#3d396c':'#ddf5ff',0,.2,.7,21,3.1,7)
    g.scale.setScalar(k)
    return g
  }
  for(let i=0;i<62;i++){
    const a=rand()*6.283, r=45+rand()*102
    cloud(clouds,Math.cos(a)*r,-17+rand()*46,Math.sin(a)*r,.54+rand()*1.47)
  }
  batch(clouds)
  box(land,'#13acbe',0,-2,0,550,2,550)
  for(let i=0;i<40;i++){
    const x=(rand()>.5?1:-1)*(46+rand()*131), z=rand()*278-193
    const w=rand()*22+7, h=7+rand()*29
    cyl(land,'#ffd99b',x,-.98,z,w,.99,w*.91,8)
    cyl(land,i%2?'#209782':'#58ac79',x,0,z,w*.88,3,w*.79,8)
    cyl(land,i%3?'#268779':'#596da2',x,h/2,z,w*.713,h,1.5,6)
    if(h>24) cyl(land,'#fff0d3',x,h*.89,z,w*.216,h*.25,.4,6)
  }
  const field=group(airport)
  box(field,'#5faa6d',0,-.5,-130,67,1,340)
  box(field,'#515571',0,0,-130,18,.1,339)
  for (let i=0;i<34;i++) {
    const z=34-i*10
    box(field,'!#fcf5d6',0,.066,z,.349,.029,5.8)
    for (const s of [-1,1]) {
      box(field,'!#ffffff',s*8.53,.066,z,.23,.029,10)
      box(field,'!#ffd951',s*9.52,.32,z,.441,.415,.443)
      if(i===1) for(let j=1;j<6;j++) box(field,'!#ffffff',s*j*1.32,.065,z,.717,.027,7)
    }
  }
  for (let i=0;i<12;i++){
    const x=16+rand()*11, z=-i*18
    box(field,'#d6f1e2',x,2,z,9,4,13)
    box(field,'#356792',x,3,z,9.2,.729,13.2)
    box(field,'#ff8452',x,4.24,z,9.6,.589,13.6)
  }
  for (const z of [0,-145]){
    cyl(field,'#ffeece',-19,6,z,2,12,1.44)
    cyl(field,'#274570',-19,12,z,3.194,3,4,8)
    cyl(field,'#ff522f',-19,13.75,z,4.27,.591,4.14,8)
    cyl(field,'#fff8ed',-19,16,z,.144,4)
  }
  batch(land)
  batch(airport)
  const storm=group(world)
  cloud(storm,0,0,0,2.45,true)
  for(const s of [-1,0,1]){
    const flash=group(storm,s*10,0,4)
    box(flash,'!#ffdf38',0,-1,0,1.34,7,1.4).rotation.z=-.45
    box(flash,'!#ffdf38',0,-4,0,3.9,1.25,1.3)
    box(flash,'!#ffdf38',0,-6.5,0,1.27,6,1.32).rotation.z=.48
  }
  batch(storm)
  const arch=group(world)
  for(const s of [-1,1]){
    for(let i=0;i<7;i++) {
      const a=i*Math.PI/7
      box(arch,'!#2affa9',s*Math.cos(a)*8,Math.sin(a)*8-3,0,.682,3.34,.6).rotation.z=s*a
    }
  }
  batch(arch)
  return (f,t,menu)=>{
    const lane=f.lane*18
    world.rotation.z=(menu?-.095:f.bank*.015)
    world.rotation.x=menu?.041:-f.pitch*.015
    clouds.position.set(-lane*.37,menu?-4:0,Math.sin(t*.082)*9)
    const approach=f.route>=33
    const distance=f.rollout!==undefined ? 62*(1-Math.exp(-f.rollout)) :
      approach ? -Math.max(0,41-f.route)*17 : Math.min(500,f.route*26)
    land.position.set(-lane,-1.63-(menu?29:f.height*.04),0)
    airport.position.set(-lane,land.position.y,distance)
    storm.visible=arch.visible=f.gateIn!==null && !menu
    if (storm.visible) {
      const z=-14-f.gateIn*9
      storm.position.set(-f.safeSide*14-lane,-3+Math.sin(t*4),z)
      arch.position.set(f.safeSide*14-lane,0,z)
    }
  }
}
