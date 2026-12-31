import {volume} from './voxel.mjs'
import {architecture} from './architecture.mjs'

export function makeIsland() {
  const grid=volume(), {part,box}=grid
  let seed=20240407
  const rand = n => (seed=(Math.imul(seed,1664525)+1013904223)>>>0) % n
  const pick = array => array[rand(array.length)]
  const {abs, cos, sin, hypot, round, max, min} = Math
  const grasses=['93bc54','aad75c','80b754','9ac851']
  const stones=['625571','615d78','807078','695875','846a77','967978']
  const leaf=['367450','65a048','91c245','438448']
  const moss=['739648','517945','708b43']
  const centered=(x,y,z,w,h,d,c)=>box(x-w/2,y,z-d/2,w,h,d,c)
  function tuft(x,y,z,scale,colors) {
    for(let i=0;i<5;i++) {
      const w=scale+rand(scale),h=scale+rand(scale),d=scale+rand(scale)
      centered(x+rand(scale*2)-scale,y,z+rand(scale*2)-scale,w,h,d,pick(colors))
    }
  }
  function tree(x,z,scale=1) {
    part('sakura')
    function branch(u,v,r,s,y,h,w) {
      const steps=round(max(abs(u-r),abs(v-s),h)/2)
      for(let i=0;i<=steps;i++) {
        const t=i/steps
        centered(x+(u+(r-u)*t)*scale,(y+h*t)*scale,z+(v+(s-v)*t)*scale,
          max(2,w-i/4)*scale,4,max(2,w-i/4)*scale,i%5===1?'78413a':'552d37')
      }
    }
    branch(0,0,5,-3,0,31,9)
    for(let i=0;i<7;i++) {
      const a=i*2.4, l=i===6?3:19+rand(13), u=cos(a)*l, v=sin(a)*l
      const h=i===6?54:31+rand(17)
      branch(3,-2,u,v,16,h-16,5)
      for(let j=0;j<10;j++) {
        const w=(9+rand(13))*scale,d=(9+rand(13))*scale
        const dist=rand(15), angle=rand(63)/10
        const top=(h+11-dist*.45+rand(8))*scale
        const px=x+(u+dist*cos(angle))*scale,pz=z+(v+dist*sin(angle))*scale
        const clr=j<4?['c63b67','e9557e']:j<7?['ff8eac','f97098']:['ffb3c8','ffcada']
        centered(px,top-12*scale,pz,w,12*scale,d,pick(clr))
        if (j>6) centered(px,top,pz,w*.7,scale*4,d*.7,pick(['ffdddf','ffcede','fff0e6']))
        if (j<4) centered(px+w/2,top-16*scale,pz,4,7*scale,4,'f986a3')
      }
    }
  }
  function boundary(x,z) {
    return hypot(x/140,z/119)+.027*cos(x*.17+z*.04)+.04*sin(z*.12-x*.02)+.022*sin(x*.15+z*.11)
  }
  function pool(x,z) {
    return hypot((x-61)/48,(z-46)/48)+.045*sin(z*.16)+.04*cos(x*.2)<1 ||
      z>=64 && x>=39 && x<71
  }
  // Irregular basalt columns taper into a hanging root. Moss follows their rims.
  for(let z=-128;z<128;z+=4) for(let x=-148;x<148;x+=4) {
    const r=boundary(x,z)
    if (r>1 && !(z>=72 && z<108 && x>=40 && x<72)) continue
    const depth=round((1-r)*66+28+rand(10)+6*sin(x*.2)*cos(z*.1))
    const water=pool(x,z)
    const y=water?-8-rand(5):0
    const foot=min(-21,-depth)
    box(x,foot,z,4,y-foot-4,4,pick(stones))
    box(x,y-4,z,4,3,4,water?'457e86':pick(moss))
    box(x,y-1,z,4,1,4,water?pick(['69c8bb','51a4a5','8bcfc2']):pick(grasses))
    if(water) {
      part('pond')
      box(x,y,z,4,-y-1,4,'5dcdc8')
      part('ground')
    } else if(r>.84 && rand(5)===0 && (abs(x+28)>20 || z<0)) {
      tuft(x,0,z,3,leaf)
      if(rand(3)===0) box(x,-12-rand(20),z,2,35,2,pick(leaf))
    }
  }
  for(let i=0;i<92;i++) {
    const a=rand(628)/100,l=rand(93),y=round(-111+l*.84+rand(21))
    centered(cos(a)*l,y,sin(a)*l,5+rand(13),24+rand(17),6+rand(12),pick(stones))
  }
  for(const [u,v,w] of [[-154,30,19],[126,80,12],[-112,-109,15],[146,-48,20],[-50,127,9]]) {
    const y=-12-rand(30)
    for(let i=0;i<4;i++) centered(u,y-i*w/3,v,w-i*w*.2,w*.42,w-i*w*.2,pick(stones))
    centered(u,y+w*.42,v,w,2,w,pick(grasses))
    tuft(u,y+w*.42+2,v,3,leaf)
  }
  // A single clear basin and an open lip. The veil continues below the island.
  part('falls')
  for(let x=40;x<72;x+=2) {
    const len=93+rand(32)
    box(x,-len,107,2,len-1,3+rand(4),pick(['62dbea','9be7fa','4bbbd6','6dd8f0']))
    if (rand(3)) box(x,-3,105,2,3,6,'cbffff')
  }
  part('bank')
  for(let i=0;i<84;i++) {
    const a=i/84*Math.PI*2,x=61+49*cos(a),z=46+48*sin(a)
    if(z>70 && x>32 && x<80) continue
    if(boundary(x,z)>1) continue
    centered(x,-5,z,5+rand(5),6+rand(4),5+rand(5),pick(['998693','bbb1a2','777187']))
    if(rand(4)===0) tuft(x,1,z,3,leaf)
  }
  for (let i=0;i<15;i++) {
    const x=33+rand(50),z=9+rand(60)
    if(pool(x,z)) {
      centered(x,-1,z,3,1,3,'68a850')
      if(rand(2)) centered(x,0,z,1,1,1,'fff2bd')
    }
  }
  part('approach')
  for(let i=0;i<15;i++) {
    for (let j=-2;j<=2;j++) {
      centered(-28+j*6,-1,36+5*i,6,2,5,pick(['e8d5b7','c8bcab','ddd0b9','ccb6a1']))
    }
  }
  for(let i=0;i<5;i++) centered(-28,-2*i-1,110+3*i,32,3,4,i%2?'cfb59f':'ae9b95')
  for (const x of [-46,-10]) {
    for(let z=38;z<=102;z+=8) {
      if(abs(z-84)<7) continue
      centered(x,0,z,3,7,3,'94432e')
      centered(x,7,z,3,1,3,'3b3348')
    }
    centered(x,4,70,2,2,66,'ca3722')
  }
  for(let i=0;i<380;i++) {
    const x=rand(254)-127,z=rand(208)-100
    if(boundary(x,z)>.95 || pool(x,z) || (abs(x+28)<54 && z<25)) continue
    if(abs(x+28)>24 && rand(3)===0) tuft(x,0,z,2+rand(4),leaf)
    else box(x,abs(x+28)<=15?1:0,z,1+rand(2),1,1+rand(2),pick(['ffc4d9','ff829a','fff4d9']))
  }
  for(const treeSpec of [[-99,-42,1.15],[-99,21,1],[-78,68,.65],[82,-42,1.17],[115,2,.76],[-41,-94,.93],[24,-85,.87]]) tree(...treeSpec)
  part('evergreen')
  for(const [x,z] of [[-109,-15],[-83,-77],[102,-53],[47,-71],[94,64],[-113,42],[-69,86],[115,32]]) {
    const h=22+rand(27)
    centered(x,0,z,4,h,4,'623231')
    for(let y=8;y<h+9;y+=5) {
      const w=(h+13-y)*.6
      centered(x,y,z,w,6,w,pick(['235e5c','378568','256758']))
    }
  }
  architecture(grid)
  // Only the modelling source creates this petal, instanced in the renderer.
  part('petal')
  box(82,67,61,1,1,1,'ffadc8')
  return grid.finish()
}
