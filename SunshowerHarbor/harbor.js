import * as T from 'three';
import {rng,group,mesh,mat,box,cyl,ball,rod,pipe,ring,paint,label,ink,glow} from './kit.js';
const PI=Math.PI,tau=PI*2,r=rng(6503),rand=(a,b)=>a+(b-a)*r(),pick=a=>a[Math.floor(r()*a.length)];
const tar=0x283e49, metal=0x536e77, rust=0xa25936, rope=0xe9743a, brass=0xd3a45c, lime=0xf5f4e6,red=0xe34b37;
export const berths=[[-5.12,-5.52],[-5.12,-1.26],[-5.12,3.85],[1.44,5.82],[6.62,5.82]];
const rock=()=>pick([0xabb9b9,0xbec4bc,0xa1b4b6,0xb2bdbc,0xb9c6c6,0xacb7b6]);
function stains(c,w,h,n,f=1){
  for(let i=0;i<n;i++){
    c.fillStyle=pick(['#293b4623','#4a615721','#fffcec59','#fff7d939','#48505416']);
    let x=w*r(),y=h*r(),a=f*(.4+r()**5*2.6);c.fillRect(x,y,a,a*rand(.3,1.5));
    if(r()<.13)for(let j=0;j<5;j++)c.fillRect(x+rand(-6,6),y+rand(-6,6),a*.62,a*.4)
  }
}
function slabTexture(){
  return paint(1024,1024,(c,w,h)=>{
    c.fillStyle='#c3cdce';c.fillRect(0,0,w,h);
    for(let i=0;i<620;i++){
      c.fillStyle=pick(['#fffcdf10','#748b9210','#e8f2eb26','#cfd3b321']);c.beginPath();
      let x=w*r(),y=h*r(),a=rand(4,96);
      for(let j=0;j<17;j++){let th=j*tau/17,d=a*rand(.44,1.25);c.lineTo(x+d*Math.cos(th),y+d*.55*Math.sin(th))}
      c.fill()
    }
    for(let i=0;i<11;i++){
      let x=w*r(),y=h*r();c.strokeStyle='#50616567';c.lineWidth=.8;c.beginPath();c.moveTo(x,y);
      for(let j=0;j<13;j++)c.lineTo(x+=rand(-1,13),y+=rand(-13,6));c.stroke();
    }
    stains(c,w,h,24000)
  })
}
function wallTexture(){
  return paint(1024,512,(c,w,h)=>{
    c.fillStyle='#b2baba';c.fillRect(0,0,w,h);
    for(let i=0;i<270;i++){
      c.fillStyle=pick(['#90887926','#53686918','#4960691d','#fff4dc23']);
      c.fillRect(w*r(),0,r()*19,r()**2*h*.65);
    }
    for(let i=0;i<5;i++){
      c.fillStyle=['#8c9390','#768689','#4c7779','#39686b','#295864'][i];c.beginPath();
      for(let x=-1;x<w+4;x+=3)c.lineTo(x,132+i*33+rand(-4,5)+4*Math.sin(x*.12)+6*Math.sin(x*.02));
      c.lineTo(w,h);c.lineTo(0,h);c.fill()
    }
    for(let y of [8,114,212,309,409]){
      c.fillStyle='#344f5755';c.fillRect(0,y,w,3);
      c.fillStyle='#fcfff868';c.fillRect(0,y+3,w,2);
      for(let x=0;x<w;x+=66){
        for(let q of [21,76]){
          c.fillStyle='#1c3b4277';c.beginPath();c.arc(x+20,y+q,2.7,0,tau);c.fill()
        }
      }
    }
    stains(c,w,h,14000,1.7)
  })
}
function stripeTexture(){
  return paint(1024,128,(c,w,h)=>{
    c.fillStyle='#ffca33';c.fillRect(0,0,w,h);
    c.fillStyle='#263942';
    for(let i=-1;i<6;i++){let x=i*w/5;c.beginPath();c.moveTo(x,0);c.lineTo(x+102,0);c.lineTo(x+24,h);c.lineTo(x-78,h);c.fill()}
    for(let i=0;i<480;i++){c.fillStyle=pick(['#afb4ad','#e6d7b7','#85645382']);c.fillRect(w*r(),r()<.5?h*r()**6:h-h*r()**6,1+r()**6*27,1+r()**6*10)}
    stains(c,w,h,1500)
  })
}
function base(p){
  const concrete=slabTexture(),wet=wallTexture(),caution=stripeTexture();
  function top(x,z,w,d,y=.93){
    const g=group(p,x,0,z);
    box(g,0,y-.142,0,w,.26,d,0xb7c4c1,.023);
    const t=concrete.clone();t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(w/5,d/5);t.needsUpdate=true;
    const a=label(g,0,y,0,w,d,t);a.rotation.x=-PI/2;a.material.polygonOffset=false;
    a.material.side=T.FrontSide;
    const nx=Math.ceil(w/2.8),nz=Math.ceil(d/2.35);
    for(let i=0;i<nx;i++){
      for(let j=0;j<nz;j++){
        let X=-w/2+i*w/nx,Z=-d/2+j*d/nz;
        if(i)box(g,X,y+.001,Z+d/nz/2,.013,.003,d/nz,0x859da3);
        if(j)box(g,X+w/nx/2,y+.001,Z,w/nx,.003,.012,0x95a4a4);
      }
    }
  }
  function wall(x,z,length,angle,H=.93,step=1.63){
    const g=group(p,x,0,z,angle),h=(H+1.66)/5;
    box(g,0,H-.095,-.107,length,.19,.214,0xced4ce,.019);
    for(let k=0;k<5;k++){
      const count=Math.ceil(length/step),w=length/count;
      for(let j=0;j<count+(k%2);j++){
        let W=k%2&&(j===0||j===count)?w*.5:w;
        let X=-length/2+j*w+(k%2?j===0?.25*w:j===count?-.25*w:0:w/2);
        const y=H-(k+.5)*h;
        box(g,X,y,-.19,W-.01,h-.008,.344, k<2?rock():k===2?0x67898a:0x486a73,.012);
        const plane=new T.PlaneGeometry(W-.024,h-.018),uv=plane.attributes.uv;
        for(let l=0;l<4;l++)uv.setXY(l,(X-W*.5+uv.getX(l)*W)/5+7,1-(k+1-uv.getY(l))/5);
        const a=mesh(g,plane,mat(pick([0xffffff,0xeff1ed,0xf1f5f9,0xe6e8e2]),{map:wet}),X,y,-.015);a.castShadow=false;
      }
    }
    for(let i=0;i<length*1.55;i++){
      let X=rand(-length/2+.16,length/2-.16),y=rand(-.58,.075);
      for(let j=0;j<rand(4,10);j++){
        let x=X+rand(-.14,.14),Y=y+rand(-.08,.08),s=rand(.014,.054);
        const o=cyl(g,x,Y,.003,s*.57,s,s*.86,pick([0xe9dcbc,0xc8bda0,0xaeb6a2,0xe0e3d4]),6);
        o.rotation.x=PI/2+rand(-.35,.35);
        if(s>.038)cyl(g,x,Y,.004+s*.45,s*.33,s*.38,.008,0x565f58,6).rotation.x=PI/2;
      }
    }
    for(let x=-length/2+.45;x<length/2-.2;x+=.94){
      box(g,x,H-.078,.003,.012,.16,.011,0x919c97);
      if(r()<.62)box(g,x+.045,H-.005,.006,.14,.013,.017,0xeff4e9)
    }
    return g
  }
  wet.wrapS=T.RepeatWrapping;
  // One continuous foundation, three L-shaped apron surfaces and the slip cut-out.
  box(p,0,-1.785,0,20,.29,20,0x385864,.058);
  box(p,0,-1.918,0,19.91,.083,19.91,0x294955,.032);
  box(p,0,-1.672,0,19.993,.029,19.993,0x709998);
  for(const [x,z,w,d] of [[-7.4,-2.25,5.2,15.5],[-1.45,7.75,17.1,4.5],[8.55,8.9,2.9,2.2]]){
    box(p,x,-.441,z,w-.14,2.39,d-.14,0x699293);
    top(x,z,w,d)
  }
  wall(0,10,20,0);wall(-10,0,20,-PI/2);wall(-7.4,-10,5.2,PI);
  wall(-4.8,-2.25,15.5,PI/2);wall(1.15,5.5,11.9,PI);
  wall(7.1,6.65,2.3,PI/2);wall(10,8.9,2.2,PI/2);
  // Low boarding landing, steps, guide posts, rusty irons
  for(let i=0;i<5;i++){
    let y=.93-i*.14,z=5.38-i*.255;
    box(p,-.47,(y-1.58)/2,z,2.43,y+1.58,.27,rock(),.014);
    box(p,-.47,y-.02,z-.138,2.36,.027,.018,0xebeee1);
    for(let j of [-1.51,.57])box(p,j,y+.005,z,.081,.01,.229,0xf0bf42)
  }
  box(p,-.47,-.636,3.765,2.44,1.76,.965,0x7a9496,.04);
  box(p,-.47,.207,3.765,2.49,.087,.98,0xc7ccc4,.016);
  for(let x of [-1.58,.64]){
    cyl(p,x,.38,3.52,.06,.077,.3,tar);
    cyl(p,x,.53,3.52,.09,.09,.035,metal);
    for(let j of [0,1])rod(p,[x,.25+j*.23,3.53],[x,.25+j*.23,3.66],.02,brass)
  }
  function curb(x,z,w,angle){
    const g=group(p,x,.93,z,angle),m=Math.ceil(w/1.84);
    for(let i=0;i<m;i++){
      let W=w/m-.058,X=-w/2+w/m*(i+.5);
      box(g,X,.084,0,W,.168,.179,0x6f7470,.016);
      for(let k of [-1,1])label(g,X,.087,.091*k,W-.012,.145,caution,k===1?0:PI);
      label(g,X,.17,0,W-.018,.156,caution).rotation.x=-PI/2;
      for(let dx of [-.39,.39])cyl(g,X+dx*W,.174,0,.02,.021,.011,tar,6)
    }
  }
  for(let [a,b] of [[-4.68,-1.87],[.86,1.21],[1.8,4.52],[5.27,6.33],[6.93,7.08]])if(b-a>.18)curb((a+b)/2,5.67,b-a,0);
  for(let [a,b] of [[-7.34,-5.92],[-5.2,-3.83],[-3.05,-1.61],[-.93,1.18],[2.1,3.53],[4.26,5.45]])curb(-4.96,(a+b)/2,b-a,PI/2);
  // Occasional old painted parking marks and storm drains
  for(let x of [-8.4,-6.85,-1.5,2.27,5.75,6.87]){
    for(let z of [8.7,9.48])box(p,x,.934,z,.043,.005,.57,0xf1f1dc);
  }
  for(let x of [-8.84,-2.29,4.86,9.38]){
    let z=9.54;
    box(p,x,.939,z,.57,.015,.276,metal,.007);
    for(let j=-5;j<=5;j++)box(p,x+j*.046,.949,z,.026,.008,.22,tar)
  }
  const stencil=paint(512,128,(c,w,h)=>{
    c.fillStyle='#fffbe1';c.font='bold 107px monospace';c.textAlign='center';c.fillText('03  ◀',w/2,103);
    c.globalCompositeOperation='destination-out';for(let i=0;i<2200;i++)c.fillRect(r()*w,r()*h,r()*6,r()*2)
  });
  label(p,4.34,.939,6.33,1.77,.45,stencil).rotation.x=-PI/2;
  // Access ladders, each bent over the coping.
  for(let [x,z,a] of [[4.89,5.5,PI],[-4.8,1.62,PI/2],[-4.8,-3.46,PI/2],[6.78,10,0],[-7.82,10,0]]){
    const g=group(p,x,0,z,a);
    for(let dx of [-.195,.195]){
      pipe(g,[[dx,-1.08,.133],[dx,.79,.133],[dx,1.066,.125],[dx,1.121,.04],[dx,1.081,-.10],[dx,.93,-.136]],.025,rust,24,8);
      cyl(g,dx,.938,-.136,.057,.058,.021,metal);
      for(let y of [.67,-.52])rod(g,[dx,y,.13],[dx,y,-.03],.024,metal)
    }
    for(let j=0;j<9;j++){
      let y=.84-j*.226;rod(g,[-.2,y,.135],[.2,y,.135],.02,j>4?0x635846:0xae643d);
      rod(g,[-.133,y,.135],[.118,y,.135],.021,0x8e9994)
    }
  }
  for(let [x,z,a] of [[-4.8,2.82,PI/2],[-4.8,-2.45,PI/2],[-4.8,-4.87,PI/2],[2.7,5.5,PI],[5.93,5.5,PI],...[-9.1,-5.51,-2.38,.75,4.05,8.6].map(x=>[x,10,0])]){
    const g=group(p,x,.58,z,a);
    box(g,0,0,0,.188,.215,.048,rust,.012);
    for(let j of [-1,1])for(let k of [-1,1])rod(g,[j*.067,k*.079,0],[j*.067,k*.079,.038],.015,tar);
    ring(g,0,0,.064,.063,.019,metal).rotation.y=PI/2;ring(g,0,-.113,.076,.117,.021,0x654c3a)
  }
}
function mooring(p,x,z,a){
  const g=group(p,x,.93,z,a);
  box(g,0,.022,0,.48,.045,.43,tar,.021);
  for(let j of [-1,1])for(let k of [-1,1])cyl(g,j*.17,.053,k*.14,.025,.029,.021,0x8a7361,6);
  cyl(g,0,.166,0,.101,.149,.264,0x233644,16);
  cyl(g,0,.291,0,.155,.153,.052,tar,16);
  ball(g,.004,.322,0,.164,.049,.141,0x33444b,14);
  for(let i=0;i<3;i++)ring(g,0,.096+.043*i,0,.153-.01*i,.022,i===1?0xbc5629:rope,24).rotation.x=PI/2;
  let cord=pipe(g,[[-.101,.182,0],[-.18,.107,.19],[-.179,-.045,.39],[-.13,-.538,.42],[-.093,-.97,.395],[-.03,-1.15,.479]],.021,0xac4b2e);
  for(let j=0;j<5;j++){
    let loop=ring(g,.11,.019+j*.025,-.45,.186+j*.019,.015,j===0?0x8a5038:rope,32);
    loop.rotation.x=PI/2;loop.scale.y*=.73
  }
  pipe(g,[[.125,.177,0],[.176,.057,-.22],[.05,.031,-.31],[.08,.029,-.5]],.018,rope)
}
function beacon(p,update){
  const g=group(p,2.51,.78,-8.31);
  const masonry=0xf6f6e8;
  cyl(g,0,.085,0,1.02,1.07,.17,0xadb8b3,12);
  cyl(g,0,.218,0,.82,.88,.15,tar,24);
  cyl(g,0,.329,0,.789,.83,.088,red,28);
  let h=.37;
  for(let [len,color] of [[1.13,masonry],[.89,red],[.96,masonry],[.34,red]]){
    let rad=y=>.778-(y-.37)*.086;
    cyl(g,0,h+len/2,0,rad(h+len),rad(h),len,color,32);h+=len;
    cyl(g,0,h,0,rad(h)+.01,rad(h)+.01,.023,color,32);
  }
  for(let i=0;i<4;i++){
    let a=i*PI/2+.29;const k=group(g,0,0,0,a);
    if(!i){
      box(k,0,.89,.742,.469,1.13,.109,masonry,.044);
      box(k,0,.885,.796,.408,1.016,.055,0x3e626a,.031);
      for(let j=0;j<4;j++)box(k,0,1.22-j*.048,.827,.255,.023,.021,tar);
      ball(k,-.141,.78,.843,.029,.029,.023,brass);
      for(let j=0;j<3;j++)box(k,0,.06+j*.12,1.04-.105*j,.63,.12,.252,0xb7bfb7)
    }
    for(let y of [1.805,2.84]){
      const z=.778-(y-.37)*.086;
      let rim=ring(k,0,y,z+.015,.108,.025,y>2?metal:lime,16,6);
      rim.rotation.x=-.082;
      ball(k,0,y,z,.1,.1,.032,0x254653)
    }
    rod(k,[0,3.15,.51],[0,3.7,.791],.032,red);
  }
  cyl(g,0,3.671,0,.819,.722,.14,0xc1382b,32);
  cyl(g,0,3.77,0,.826,.837,.067,red,32);
  for(let i=0;i<14;i++){
    const a=i*tau/14;cyl(g,.774*Math.cos(a),3.99,.774*Math.sin(a),.016,.016,.46,red,6)
  }
  for(let y of [3.89,4.07,4.215])ring(g,0,y,0,.776,.016,red,40).rotation.x=PI/2;
  cyl(g,0,3.987,0,.429,.473,.436,red,24);
  cyl(g,0,4.194,0,.473,.473,.056,tar,24);
  cyl(g,0,4.497,0,.395,.395,.58,mat(0xa2e1dc,{transparent:true,opacity:.36,depthWrite:false}),16);
  for(let i=0;i<8;i++){
    let a=i*PI/4;cyl(g,.4*Math.cos(a),4.496,.4*Math.sin(a),.021,.021,.585,tar,6)
  }
  const lamp=new T.MeshBasicMaterial({color:0xffdd76});
  cyl(g,0,4.48,0,.218,.218,.43,lamp,16);
  for(let i=0;i<5;i++)cyl(g,0,4.31+i*.074,0,.233,.233,.016,0xffffdf,16);
  cyl(g,0,4.8,0,.49,.481,.075,red,24);
  cyl(g,0,4.958,0,.121,.52,.265,red,24);
  cyl(g,0,5.14,0,.078,.115,.124,tar);
  cyl(g,0,5.38,0,.019,.023,.469,brass);
  ball(g,0,5.62,0,.047,.047,.047,brass);
  let halo=glow(g,0,4.57,.374,3.76,3.76);
  update.push(t=>{let v=(t+27)%97;halo.material.opacity=.11+Math.exp(-Math.pow((v-4)/.61,2))*1.65;lamp.color.set(halo.material.opacity>.24?0xffffee:0xffcf64)})
}
function mole(p,update){
  // The high inner spur and the hazy outer breakwater stay inside the square.
  const g=group(p,-.668,0,-8.31);
  box(g,0,-.54,0,8.31,2.15,1.56,0x769499,.04);
  for(let i=0;i<11;i++){
    for(let j=0;j<4;j++){
      const y=.404-j*.368;
      box(g,-3.78+i*.756,y,0,.746,.359,1.667,j>0?j>1?0x4b7076:0x778b8a:rock(),.024)
    }
  }
  box(g,0,.662,0,8.33,.222,1.74,0xcdcebc,.031);
  for(let i=0;i<8;i++)box(g,-3.76+i*1.015,.932,-.713,.997,.327,.275,rock(),.016);
  for(let i=0;i<5;i++){
    const x=-3.81+i*1.11;
    cyl(g,x,1.059,.745,.023,.033,.596,metal);
    if(i>0)for(let y of [1.08,1.332])rod(g,[x,y,.745],[x-1.11,y,.745],.014,0xf3e7cc)
  }
  cyl(g,3.17,-.404,0,1.18,1.23,2.37,0x829a9f,16);
  cyl(g,3.17,.65,0,1.2,1.21,.23,0xcdd2c5,16);
  beacon(p,update);
  for(let i=0;i<9;i++){
    const x=5.1+.53*i;
    box(p,x,-.712,-9.593,.523,1.94,.612,0x8aa6ac,.019);
    box(p,x,.289,-9.593,.534,.112,.632,0xcbd8d4,.012);
    box(p,x,.424,-9.804,.522,.175,.113,0xaabebd)
  }
  cyl(p,5.136,.674,-9.61,.07,.112,.703,0x3f9585);
  cyl(p,5.136,.923,-9.61,.091,.092,.118,lime);
}
function pole(p,x,z,angle,drips){
  const g=group(p,x,.93,z,angle);
  box(g,0,.054,0,.37,.108,.339,metal,.025);
  cyl(g,0,.31,0,.093,.135,.492,metal,12);cyl(g,0,2.33,0,.052,.078,3.72,0x587985,12);
  for(let i=0;i<7;i++)cyl(g,0,.446+i*.092,0,.096,.097,.09,i%2?tar:0xffc130);
  box(g,.089,1.376,0,.123,.434,.224,0x81938e,.019);
  for(let y of [1.146,1.579,3.624,3.95,4.146])cyl(g,0,y,0,.084,.08,.051,tar);
  rod(g,[-.337,4,0],[.337,4,0],.036,tar);
  for(let x of [-.281,.281])for(let y of [4.041,4.13])cyl(g,x,y,0,.054,.066,.081,lime);
  pipe(g,[[0,3.673,0],[.08,3.94,0],[.507,3.98,0],[.825,3.908,0],[.872,3.691,0]],.041,metal);
  rod(g,[0,3.402,0],[.563,3.975,0],.02,tar);
  cyl(g,.872,3.678,0,.089,.136,.178,metal);
  cyl(g,.872,3.535,0,.128,.394,.138,0x446875,24);
  ring(g,.872,3.472,0,.379,.031,tar,32).rotation.x=PI/2;
  ring(g,.872,3.445,0,.323,.021,0xfff0bf,32).rotation.x=PI/2;
  ball(g,.872,3.426,0,.195,.124,.195,new T.MeshBasicMaterial({color:0xfff1bc}),14);
  glow(g,.872,3.412,0,.94,.94,0xffda81,.29);
  const wp=g.localToWorld(new T.Vector3(1.238,3.43,0));
  drips.push(()=>wp);
  return [-.281,.281].map(x=>g.localToWorld(new T.Vector3(x,4.17,0)).toArray())
}
function breeze(p,update){
  let g=group(p,-1.27,.78,-8.38);
  cyl(g,0,1.945,0,.026,.04,3.89,0x566670);
  for(let i=0;i<4;i++)cyl(g,0,3.21+i*.183,0,.035,.035,.174,i%2?red:lime);
  ball(g,0,3.91,0,.066,.065,.066,brass);
  for(let y of [3.31,3.77])rod(g,[0,3.64,0],[.364,y,0],.009,tar);
  ring(g,.37,3.536,0,.217,.016,metal).rotation.y=PI/2;
  const sock=group(g,.365,3.535,0);sock.userData.live=true;
  let segs=[],q=sock;
  for(let i=0;i<7;i++){
    let k=group(q,i?.206:0);k.userData.live=true;
    cyl(k,.103,0,0,.216-.018*(i+1),.216-.018*i,.214,i%2?lime:red,14).rotation.z=-PI/2;
    q=k;segs.push(k)
  }
  update.push(t=>{sock.rotation.y=-.12+.24*Math.sin(t*1.57);segs.forEach((k,i)=>{k.rotation.z=(i?-.044:-.106)+.057*Math.sin(t*4.3-i*.98);k.rotation.y=.083*Math.cos(t*4.3-i*.72)})});
}
export function harbor(p,update,drips){
  base(p);mole(p,update);breeze(p,update);
  for(const [x,z] of berths)mooring(p,x,z,x<0?PI/2:PI);
  let poles=[pole(p,-5.35,-4.686,-.043,drips),pole(p,-5.29,4.373,.05,drips),pole(p,5.98,8.949,PI*.62,drips)];
  for(let j=1;j<poles.length;j++)for(let i=0;i<2;i++){
    const a=new T.Vector3(...poles[j-1][i]),b=new T.Vector3(...poles[j][i]),m=a.clone().lerp(b,.53);
    m.y-=.57+.14*j+i*.089;
    pipe(p,[a,m,b],.011,0x293e49,24,5);
    if(!i)for(let k=0;k<3;k++){
      let point=new T.CatmullRomCurve3([a,m,b]).getPoint(.24+k*.011);
      cyl(p,point.x,point.y,point.z,.023,.023,.079,tar)
    }
  }
}
