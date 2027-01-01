// 汐音港 • the working dock, and the traces of two visitors.
import * as T from 'three';
import {group,mesh,mat,box,cyl,ball,rod,pipe,ring,paint,label} from './kit.js';

const TAU = Math.PI * 2, {sin,cos}=Math;
const iron=0x415363, rubbed=0x768a90, ivory=0xfff8e8, sun=0xffb037;
const brass=0xc3884c, rust=0xb3543a, coral=0xf05631, teal=0x328992, wood=0xb8794a;
let seed=112923;
const rand=() => (seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296;
function surface(vertices,indices) {
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}
const fabric=(color,opts={})=>mat(color,{side:T.DoubleSide,...opts});
const vanish=(color,opacity)=>new T.MeshBasicMaterial({color,transparent:true,opacity,side:T.DoubleSide,depthWrite:false,forceSinglePass:true});
const shine=(color)=>new T.MeshBasicMaterial({color});
function script(c,text,x,y,size,color,weight=800,align='center') {
  c.textAlign=align;
  c.textBaseline='middle';
  c.fillStyle=color;
  c.font=weight+' '+size+'px "Yu Gothic","Microsoft YaHei","Noto Sans CJK JP",sans-serif';
  c.fillText(text,x,y);
}
function patina(c,w,h,n) {
  for(let j=0;j<n;j++) {
    c.fillStyle=rand()>.65?'#fffdf055':'#6d422933';
    c.fillRect(w*rand(),h*(rand()>.48?1-rand()**4:rand()**4),1+rand()*20,1+rand()*3);
  }
}
let aoMap,shadows=[];
function shade(p,x,z,sx,sz,y=.003) {
  aoMap??=paint(96,96,(c)=>{
    const grad=c.createRadialGradient(48,48,6,48,48,48);
    grad.addColorStop(0,'rgba(26,54,75,.32)');
    grad.addColorStop(.63,'rgba(33,71,88,.19)');
    grad.addColorStop(1,'rgba(45,86,99,0)');
    c.fillStyle=grad;c.fillRect(0,0,96,96);
  });
  shadows.push({p,x,y,z,sx,sz});
}
function contactShadows(root) {
  root.updateMatrixWorld(true);
  const inv=root.matrixWorld.clone().invert(),vert=[],uv=[],idx=[];
  for(const {p,x,y,z,sx,sz} of shadows) {
    const a=vert.length/3;
    for(const [u,v] of [[0,0],[1,0],[0,1],[1,1]]) {
      const corner=new T.Vector3(x+sx*(u-.5),y,z+sz*(.5-v));
      vert.push(...corner.applyMatrix4(p.matrixWorld).applyMatrix4(inv).toArray());
      uv.push(u,v);
    }
    idx.push(a,a+1,a+2,a+2,a+1,a+3);
  }
  const g=surface(vert,idx);
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  mesh(root,g,new T.MeshBasicMaterial({map:aoMap,transparent:true,depthWrite:false})).renderOrder=-1;
  shadows=[];
}

// Formed aluminium cases. The stepped profile makes the rim, gasket and lid visible at grazing angles.
function music(p) {
  const pair=group(p,.59,0,7.65,-.49);
  for(let i=0;i<2;i++) {
    const g=group(pair,i?.365:-.365,0,i?-.03:.03,i?.054:-.04);
    const pearl=i?0xc0cbd5:0xd2d9db;
    const profile=i ?
      [[0,.024],[.04,.103],[.115,.126],[.32,.143],[.46,.175],[.64,.209],[.83,.224],[.935,.192],[.996,.089],[1,.02]]:
      [[0,.03],[.017,.1],[.058,.115],[.24,.106],[.31,.132],[.366,.204],[.44,.219],[.544,.185],[.602,.18],[.723,.264],[.81,.28],[.918,.254],[.982,.141],[1,.024]];
    const len=i?1.16:1.51;
    const side=profile.map(([a,b])=>new T.Vector3(b,0,(a-.5)*len));
    const outline=new T.CatmullRomCurve3([...side,...side.slice().reverse().map(v=>new T.Vector3(-v.x,0,v.z))],true);
    const points=outline.getSpacedPoints(60).slice(0,-1);
    shade(g,0,.075,i?.69:.82,len*1.36);
    const wall=(y1,y2,r1,r2,color)=>{
      const pos=[],ind=[];
      points.forEach(({x,z},k)=>{
        pos.push(x*r1,y1,z*r1,x*r2,y2,z*r2);
        const a=k*2,b=(a+2)%(points.length*2);
        ind.push(a,a+1,b,b,a+1,b+1);
      });
      mesh(g,surface(pos,ind),fabric(color));
    };
    const face=(y,r,color)=>{
      const shape=new T.Shape(points.map(v=>new T.Vector2(v.x*r,-v.z*r)));
      mesh(g,new T.ShapeGeometry(shape),color,0,y,0).rotation.x=-Math.PI/2;
    };
    face(.009,.91,iron);
    wall(.008,.038,.91,1,0x8497a2);
    wall(.038,.114,1,1,pearl);
    wall(.114,.126,1.012,1.012,ivory);
    wall(.126,.143,1.012,1.012,iron);
    wall(.143,.156,1.012,1.012,0xf6f5e8);
    wall(.156,.192,1,1,pearl);
    wall(.192,.222,1,.927,0xe3eaed);
    wall(.222,.238,.927,.85,pearl);
    face(.238,.85,pearl);
    wall(.238,.241,.8,.79,0x9baebd);
    face(.241,.79,i?0xb9c6d0:0xd5dcdf);
    for(const u of [-1,1]) {
      box(g,u*.055,.245,-len*.155,.014,.01,len*.43,0xeaf3f4,.004);
      box(g,u*.084,.245,len*.26,.018,.012,len*.25,0xe6eef1,.005);
    }
    for (const [a,b] of profile.filter(([a])=>a>.11&&a<.96&&!(a>.37&&a<.7))) {
      const z=(a-.5)*len;
      box(g,b,.131,z,.023,.084,.054,rubbed,.005);
      box(g,b+.013,.142,z,.011,.039,.042,ivory);
      box(g,b+.017,.118,z,.013,.021,.035,brass);
      box(g,-b,.13,z,.028,.048,.066,iron,.006);
    }
    for (const z of [-.112,.112]) {
      box(g,.206,.115,z,.06,.066,.052,iron,.007);
      rod(g,[.205,.117,z],[.298,.117,z],.018,rubbed);
    }
    rod(g,[.292,.117,-.122],[.292,.117,.122],.026,0x24384a,10);
    box(g,0,.247,.27,.125,.012,.06,iron,.005);
    box(g,0,.254,.27,.105,.004,.043,0xdab27d);
    const badge=paint(140,140,(c)=>{
      c.fillStyle=i?'#247488':'#da684a';c.beginPath();c.arc(70,70,68,0,TAU);c.fill();
      c.strokeStyle='#fff6da';c.lineWidth=5;c.beginPath();c.arc(70,70,57,0,TAU);c.stroke();
      script(c,i?'♪':'♬',66,69,77,'#fff6da');
    });
    const mark=label(g,.025,.25,-.125,.11,.11,badge);
    mark.rotation.set(-Math.PI/2,0,.25);
  }
}

function umbrella(p,update) {
  const lean=.778, yaw=.32;
  const stand=group(p,-.685,0,5.63,yaw),g=group(stand,0,.689,0);
  g.rotation.x=lean;
  const R=.655,h=.295,n=8,D=TAU/n;
  const at=(i,u,v,bias=0)=>{
    const a=(i+v)*D,fold=sin(Math.PI*v);
    const r=R*u*(1-.054*fold*u);
    return [r*cos(a),-h*(.21*u+.79*u*u)+.034*fold*u+bias,r*sin(a)];
  };
  const clear=vanish(0xcafaff,.29), sky=vanish(0xf9ffff,.40),rim=vanish(0xffffff,.22);
  const layers=new Map();
  function panel(i,u1,u2,v1,v2,material,offset=0) {
    if(!layers.has(material))layers.set(material,{verts:[],tris:[]});
    const {verts,tris}=layers.get(material),base=verts.length/3;
    for(let j=0;j<=7;j++) for(let k=0;k<=5;k++) {
      verts.push(...at(i,u1+(u2-u1)*j/7,v1+(v2-v1)*k/5,offset));
      const a=base+j*6+k;if(j*k)tris.push(a-7,a-6,a,a-7,a,a-1);
    }
  }
  shade(stand,0,-.09,1.46,1.0);
  rod(g,[0,.09,0],[0,-1.165,0],.014,iron);
  rod(g,[0,-1.03,0],[0,-1.2,0],.029,0xa87750);
  pipe(g,[[0,-1.17,0],[0,-1.26,0],[.06,-1.308,0],[.134,-1.279,0],[.148,-1.21,0]],.028,0xb57b48);
  ring(g,0,-1.045,0,.029,.006,brass).rotation.x=Math.PI/2;
  cyl(g,0,-.334,0,.035,.029,.105,0xecf3ec);
  cyl(g,0,.013,0,.032,.051,.04,ivory);
  ball(g,0,.096,0,.019,.032,.019,iron,7);
  for(let i=0;i<n;i++) {
    panel(i,0,1,0,1,i%3?clear:sky);
    panel(i,.91,1,0,1,rim,.002);
    if(i%3===1) {
      panel(i,.27,.85,.17,.24,sky,.004);
      panel(i,.34,.72,.275,.317,sky,.004);
    }
    const rib=Array.from({length:7},(_,k)=>at(i,k/6,0));
    const edge=Array.from({length:8},(_,k)=>at(i,1,k/7));
    pipe(g,rib,.006,0x668599,10,5);
    pipe(g,edge,.008,ivory,9,5);
    rod(g,[0,-.34,0],at(i,.46,0),.005,iron);
    ball(g,...at(i,1,0),.015,.021,.015,0x779bac,7);
    for(let j=0;j<11;j++){
      const [x,y,z]=at(i,.26+.74*Math.sqrt(rand()),rand(),.008);
      const r=.004+rand()**3*.014;
      ball(g,x,y,z,r,.86*r,r,0x83c3d2,5);
      ball(g,x+.25*r,y+.65*r,z+.29*r,r*.59,r*.34,r*.49,shine(0xffffff),5);
    }
  }
  for(const [material,{verts,tris}] of layers)mesh(g,surface(verts,tris),material).renderOrder=3;
  g.updateWorldMatrix(true,false);
  for(let i=0;i<5;i++){
    const tip=p.worldToLocal(g.localToWorld(new T.Vector3(...at([0,1,3,4,7][i],1,0))));
    const drop=ball(p,tip.x,0,tip.z,.012,.035,.012,shine(0xfff9d1),6);
    const ripple=ring(p,tip.x,.009,tip.z,.086,.005,vanish(0xf5ffff,.62),17,4);
    drop.userData.live=ripple.userData.live=true;
    ripple.rotation.x=Math.PI/2;
    const low=-.14*Math.max(0,Math.round((5.38-tip.z)/.255));
    ripple.position.y=low+.01;
    update.push(t=>{
      const s=(t*.54+i*.746)%1;
      drop.visible=s<.19;
      if(drop.visible)drop.position.y=tip.y+(low-tip.y)*(s/.19)**2;
      const d=(s-.19)/.19;
      ripple.visible=d>=0&&d<=1;
      if(ripple.visible){ripple.scale.setScalar(.086*(.12+d));ripple.material.opacity=.72*(1-d);}
    });
  }
}

// A cut through the slipway follows the same stone and tide bands as the quay.
function slipway(root) {
  const x1=7.1,x2=10,z1=3.9,z2=7.8;
  const grade=1.08/(z2-z1),angle=Math.atan(grade),L=(z2-z1)/cos(angle);
  const sl=group(root,(x1+x2)/2,.39,(z1+z2)/2);
  sl.rotation.x=-angle;
  const deck=(z)=>-.15+(z-z1)*grade;
  function slice(zA,zB,lo,hiA,hiB,color){
    const verts=[],idx=[];
    for(const x of [x1,x2]){
      verts.push(x,lo,zA, x,lo,zB, x,hiB,zB, x,hiA,zA);
    }
    idx.push(0,1,2,2,3,0,4,7,6,6,5,4,0,3,7,0,7,4,1,5,6,1,6,2,0,4,5,0,5,1);
    mesh(root,surface(verts,idx),fabric(color));
  }
  slice(z1,z2,-1.65,-1.24,-1.24,0x416978);
  slice(z1,z2,-1.24,-.69,-.69,0x507783);
  slice(z1,z2,-.69,-.155,-.155,0x587e81);
  const mid=z1+.415/grade;
  slice(z1,mid,-.155,deck(z1),.265,0x799394);
  slice(mid,z2,-.155,.265,.265,0x799394);
  slice(mid,z2,.265,.265,.93,0xb9c2bf);
  for(let i=0;i<6;i++) {
    const z=(i+.5)*L/6-L/2;
    box(sl,0,-.042,z,2.896,.084,L/6-.002,[0x709799,0x809e9e,0x99afae,0xa7b8b5,0xb7c2bf,0xc2c8c6][i]);
    for(const s of [-1,1]) {
      box(sl,s*1.35,.047,z,.18,.126,L/6-.018,i<2?0x638889:0xc2c8c6,.012);
      box(sl,s*1.35,.112,z,.097,.006,L/6-.062,i%2===0?0xe2b54a:0x415764);
    }
  }
  for(let i=0;i<25;i++){
    const z=-L/2+(i+.5)*L/25;
    for(const s of [-1,1])box(sl,s*.662,.003,z,1.16,.01,.021,i<9?0x618e90:0x91a2a4).rotation.y=s*.102;
  }
  for(const s of [-1,1]) {
    box(sl,s*.47,.033,.01,.094,.075,L-.06,0x876449,.015);
    box(sl,s*.47,.075,.01,.034,.009,L-.06,0x7c8583);
    for(let j=0;j<7;j++) box(sl,s*.47,.08,-1.86+.54*j,.145,.015,.068,iron);
  }
  const boat=group(sl,.03,.083,-.244,.086);
  shade(boat,0,.09,1.93,3.46,-.064);
  // longitudinal plank seams, curved garboards and a narrow rubbing strip
  const shape=[
    [-1.54,.38,.025,.29],[-1.22,.528,.012,.392],[-.7,.626,.006,.446],
    [0,.665,0,.49],[.55,.605,.021,.505],[.99,.44,.063,.491],
    [1.32,.263,.123,.465],[1.53,.095,.173,.425],[1.64,.012,.215,.403]
  ];
  const section=[[1,0],[.97,.17],[.90,.38],[.77,.65],[.59,.87],[.32,.98],[0,1]];
  function plank(i,k,s) {
    const [z,w,l,t]=shape[i], [u,v]=section[k];
    return [w*s*u,l+(t-l)*v,z];
  }
  const colors=[0x357d80,0xefe3b9,0xd49964,0xc28251,0xd39a65,0xe3b381];
  for(const s of [-1,1]) for(let k=0;k<6;k++) {
    const v=[],idx=[],path=[];
    for(let i=0;i<shape.length;i++) {
      const P=plank(i,k,s),Q=plank(i,k+1,s);
      path.push(P);v.push(...P,...Q);
      const a=i*2;
      if(i)idx.push(a-2,a-1,a,a,a-1,a+1);
      if(k>0 && i<7 && i>0 && k%2)ball(boat,(P[0]+Q[0])*.515,(P[1]+Q[1])*.51,P[2],.011,.013,.01,iron,5);
    }
    mesh(boat,surface(v,idx),fabric(colors[k]));
    pipe(boat,path,k===0?.025:.006,k===0?0x205764:0x97633d,20,5);
  }
  for(const i of [0,shape.length-1]) {
    const contour=[...section.map((_,k)=>plank(i,k,1)),...section.map((_,k)=>plank(i,k,-1)).reverse()];
    const idx=[];
    for(let k=1;k<contour.length-1;k++)idx.push(0,k,k+1);
    mesh(boat,surface(contour.flat(),idx),fabric(0x9b6240));
  }
  pipe(boat,shape.map(([z,w,l,t])=>[0,t+.01,z]),.035,0x925033);
  pipe(boat,[[0,.306,1.64],[0,.428,1.65],[0,.481,1.32],[0,.523,.55],[0,.507,0],[0,.468,-.7],[0,.316,-1.54]],.019,0xf3d093);
  // Long pale scrapes down the keel-side planks, iron nails and two ash oars.
  for(const s of [-1,1])for(let i=0;i<6;i++)for(let j=0;j<2;j++){
    const k=2+(i+j*2)%4,f=.22+rand()*.56;
    const start=new T.Vector3(...plank(i,k,s)).lerp(new T.Vector3(...plank(i,k+1,s)),f);
    const end=new T.Vector3(...plank(i+1,k,s)).lerp(new T.Vector3(...plank(i+1,k+1,s)),f);
    for(const point of [start,end]){point.x+=s*.003;point.y+=.002;}
    rod(boat,start.clone().lerp(end,.08+rand()*.19),end.lerp(start,.04+rand()*.47),.004,j?0xbc794e:0xefbd89,4);
  }
  for(let j=0;j<2;j++) {
    const oar=group(sl,.879+.183*j,.046,.435-.176*j,.057);
    oar.rotation.x=.006;
    rod(oar,[0,0,-.812],[0,0,1.095],.023,0xb57b4a,8);
    rod(oar,[0,0,.391],[0,0,.541],.033,0x534c43,8);
    rod(oar,[0,0,1.07],[0,0,1.237],.032,0xf0cf97,8);
    box(oar,0,0,-.937,.143,.036,.621,0xcb8756,.017);
    box(oar,0,.019,-1.137,.132,.003,.079,0x397978);
    box(oar,0,.019,-1.063,.132,.003,.034,0xf7eac7);
    rod(oar,[0,.022,-1.082],[0,.007,-.551],.012,0xdca168,6);
  }
  for(const z of [-.96,.76]){
    const pts=[...section.map((_,k)=>plank(z<0?2:4,k,1)),...section.map((_,k)=>plank(z<0?2:4,k,-1)).reverse()];
    pipe(boat,pts.map(([x,y])=>[x*1.03,y*1.04+.01,z<0?-.7:.55]),.016,0xb75830,24,6);
  }
  const pin=group(root,8.96,.93,8.52);
  box(pin,0,.02,0,.39,.055,.29,iron,.016);
  cyl(pin,0,.107,0,.065,.082,.156,rubbed);
  rod(pin,[-.233,.162,0],[.233,.162,0],.046,iron);
  const bow=root.worldToLocal(boat.localToWorld(new T.Vector3(0,.391,1.64)));
  pipe(root,[bow.toArray(),[8.77,.963,7.64],[8.83,.96,8.06],[8.96,1.045,8.46]],.019,0xb66d34);
  for(let i=0;i<3;i++)ring(pin,0,.068+i*.029,0,.097,.018,0xce853d).rotation.x=Math.PI/2;
  for(let i=0;i<5;i++)ring(pin,-.72,.025+i*.024,.22,.225-i*.008,.021,0xc77a38).rotation.x=Math.PI/2;
}


// A little shed of galvanized sheet and angle iron shelters the drinks.
function kiosk(p) {
  const g=group(p,-8.943,0,5.467,.47);
  shade(g,0,.02,1.61,1.098);
  const legs=[-.595,.595];
  for(const x of legs) {
    box(g,x,.087,-.363,.16,.174,.17,0xb8c4c4);
    box(g,x,.852,-.365,.061,1.693,.061,0x866655);
    rod(g,[x,1.244,-.345],[x,1.7,.33],.024,0xa17764);
  }
  for(const x of [-.337,.337]) {
    box(g,x,.049,0,.129,.098,.56,iron);
    box(g,x,.086,0,.12,.057,.545,rubbed);
  }
  box(g,0,.788,0,.939,1.386,.62,0xdb4333,.032);
  box(g,0,.808,.305,.894,1.324,.048,0xf25b3f,.018);
  box(g,0,1.059,.334,.833,.711,.035,0x6c4843,.011);
  const glow=mat(0xf2fdff,{emissive:0xa5d6ec,emissiveIntensity:.55});
  box(g,0,1.057,.353,.804,.68,.015,glow);
  const cans=[0x3393ad,0x34a67d,0xda4936,0x345593,0xeeae30,0xe6f1ef,0x43342e,0x8cc351,0xef6d30,0xf5d390];
  for(let row=0;row<3;row++) {
    let y=.741+row*.22;
    box(g,0,y+.021,.374,.812,.042,.055,0x2c607b);
    box(g,0,y+.052,.381,.82,.016,.065,0xe3eff0);
    box(g,-.342,y+.041,.41,.107,.014,.012,row===0?0xfe6b25:0x2c88bc);
    for(let i=0;i<9;i++) {
      const x=(i-4)*.085,h=.097+((i+row)%3)*.012,clr=cans[(i+4*row)%cans.length];
      cyl(g,x,y+h/2+.059,.377,.029,.032,h,clr,8);
      cyl(g,x,y+.058+h,.377,i%3?.027:.012,.027,i%3?.007:.025,ivory,8);
      cyl(g,x,y+.112,.377,.032,.032,.022,i%3===0?0xa1342e:ivory,8);
      box(g,x+.009,y+.114,.408,.008,.091,.003,0xffedde);
      box(g,x,y+.022,.403,.043,.018,.014,0xb0e9da,.004);
    }
  }
  const poster=paint(440,720,(c,w,h)=>{
    c.fillStyle='#e54838';c.fillRect(0,0,w,h);
    c.fillStyle='#fcf0ce';c.beginPath();c.arc(222,217,162,0,TAU);c.fill();
    c.fillStyle='#faab43';c.beginPath();c.arc(205,227,91,0,TAU);c.fill();
    for(const [i,color] of ['#98dad3','#3a95a6','#1a5c74'].entries()){
      c.fillStyle=color;
      c.beginPath();c.moveTo(0,220+41*i);
      for(let x=0;x<=w;x++)c.lineTo(x,233+41*i+19*sin(x*.029+i));
      c.lineTo(w,372);c.lineTo(0,372);c.fill();
    }
    script(c,'汐音',220,478,128,'#fff5d9');
    script(c,'サイダー',220,590,78,'#fff5d9');
    script(c,'S H I O N E    S O D A',220,666,28,'#f6deb9');
    patina(c,w,h,220);
  });
  for(const s of [-1,1])label(g,.471*s,.803,0,.586,1.078,poster,s*Math.PI/2);
  const blue=paint(432,182,(c,w,h)=>{
    c.fillStyle='#d9e9c6';c.fillRect(0,0,w,h);
    c.fillStyle='#84c4c7';c.fillRect(6,6,w-12,h-12);
    c.fillStyle='#29849b';
    for(let j=0;j<24;j++){
      c.beginPath();c.arc(rand()*w,rand()*h,6*rand()+2,0,TAU);c.fill();
    }
    script(c,'ラムネ',216,79,102,'#fff7ce');
    script(c,'冷 た い 飲 み も の',216,147,29,'#225673');
  });
  label(g,-.129,.579,.335,.534,.218,blue);
  box(g,.286,.56,.334,.201,.262,.026,0xb7cccb,.009);
  box(g,.291,.646,.358,.166,.054,.024,iron);
  box(g,.277,.647,.371,.082,.019,.008,0x9bca9a);
  box(g,.278,.581,.355,.134,.029,.027,0x29333c);
  cyl(g,.312,.512,.367,.031,.031,.022,coral).rotation.x=Math.PI/2;
  box(g,.29,.465,.358,.166,.024,.012,iron);
  box(g,-.087,.337,.333,.613,.188,.043,0xf1ede0,.022);
  box(g,-.087,.319,.36,.556,.124,.016,0x243946,.014);
  box(g,-.087,.34,.373,.54,.063,.017,rubbed,.01);
  for(let i=0;i<6;i++)box(g,.308,.233+.025*i,.335,.136,.008,.014,0x6c4d42);
  box(g,0,.158,.333,.808,.018,.023,ivory);
  const roof=group(g,0,1.74,.034);
  roof.rotation.x=.139;
  box(roof,0,0,0,1.51,.035,1.092,0x558488);
  for(let i=-9;i<=9;i++) {
    const x=i*.078;
    box(roof,x,.024,0,.021,.027,1.082,i%5?0x78a4a5:0xa87553);
    box(roof,x,.021,.539-rand()*.142,.044,.013,.091,i%2?0x945948:0xc38b68);
  }
  for(const x of [-.746,.746])box(roof,x,-.016,0,.031,.078,1.124,0x896654);
  box(roof,0,-.035,.533,1.54,.062,.049,0x724d40);
  for(let i=0;i<14;i++){
    const x=(rand()-.5)*1.42;
    box(roof,x,-.032,.561,.016+.082*rand(),.014+rand()*.053,.009,i%3?0xb97850:0x558488);
  }
  box(roof,0,-.043,.362,1.12,.029,.041,shine(0xfff8c8));
}

// The warning is part of the weathered enamel, never an overlay.
function notice(p) {
  const g=group(p,-4.12,0,8.95,.053);
  const sign=paint(1080,455,(c,w,h)=>{
    c.fillStyle='#bcbcb3';c.fillRect(0,0,w,h);
    c.fillStyle='#f4e8ce';c.fillRect(5,5,w-10,h-10);
    c.fillStyle='#246272';c.fillRect(17,17,w-34,226);
    c.fillStyle='#e4b248';c.fillRect(17,255,w-34,183);
    c.fillStyle='#25495a';c.beginPath();c.arc(153,130,95,0,TAU);c.fill();
    c.strokeStyle='#f4e8ce';c.lineWidth=11;c.lineCap='round';
    c.beginPath();c.arc(153,74,21,0,TAU);c.moveTo(153,95);c.lineTo(153,191);
    c.moveTo(111,106);c.lineTo(195,106);c.moveTo(96,143);c.quadraticCurveTo(153,230,211,143);c.stroke();
    script(c,'汐 音 港',648,111,157,'#fff7e0');
    script(c,'S H I O N E    F I S H I N G    P O R T',649,208,32,'#d3e8de');
    c.fillStyle='#51433b';c.beginPath();c.moveTo(153,267);c.lineTo(242,414);c.lineTo(64,414);c.closePath();c.fill();
    script(c,'!',153,360,102,'#e6b855');
    script(c,'注意落水',657,353,139,'#974832');
    patina(c,w,h,950);
    for(let i=0;i<130;i++){
      const x=rand()*w,y=rand()<.5?rand()*21:h-rand()*21;
      c.fillStyle=i%2?'#764d33aa':'#913a2588';c.fillRect(x,y,rand()*36,rand()*7);
    }
    for(let x of [40,w-40])for(let y of [40,h-40]){
      c.fillStyle='#894b34';c.beginPath();c.arc(x,y,13,0,TAU);c.fill();
      c.fillStyle='#dad3bc';c.beginPath();c.arc(x-2,y-3,8,0,TAU);c.fill();
    }
  });
  for(const x of [-.726,.726]) {
    shade(g,x,0,.57,.44);
    box(g,x,.099,0,.185,.198,.202,0xadb4ad,.015);
    cyl(g,x,.682,0,.042,.044,1.263,rubbed,8);
    cyl(g,x,.201,0,.054,.06,.073,0x955744,8);
    cyl(g,x,1.311,0,.041,.046,.024,0xb7c6c6,8);
    for(const y of [.554,1.153])cyl(g,x,y,0,.052,.052,.038,rust,8);
  }
  box(g,0,.879,.063,1.966,.829,.062,0x788e8f,.018);
  label(g,0,.879,.096,1.948,.815,sign);
  for(const y of [.555,1.164])box(g,0,y,-.052,1.87,.044,.035,0x665049);
  for(const x of [-.847,.847])for(const y of [.55,1.2])ball(g,x,y,.098,.019,.019,.012,brass,6);
}


function davit(p) {
  const g=group(p,-3.08,0,6.39,.314);
  const enamel=0xe7a242;
  shade(g,0,0,1.43,1.223);
  box(g,0,.046,0,.779,.113,.765,0x9caaa9,.018);
  cyl(g,0,.133,0,.331,.348,.074,iron,16);
  cyl(g,0,.202,0,.279,.293,.082,brass,16);
  for(let i=0;i<8;i++)cyl(g,.299*cos(TAU*i/8),.193,.299*sin(TAU*i/8),.021,.023,.069,rubbed,6);
  cyl(g,0,.516,0,.166,.21,.606,enamel);
  cyl(g,0,.279,0,.221,.223,.046,rust);
  cyl(g,0,.558,0,.188,.19,.068,rust);
  cyl(g,0,.785,0,.218,.219,.084,0x9f653c);
  const boom=[[0,.838,.081],[0,1.708,-1.526]];
  for(const x of [-.158,.158]) {
    box(g,x,.914,.072,.063,.704,.461,enamel,.013);
    box(g,x,1.259,.08,.066,.025,.469,rust);
    box(g,x,.712,.053,.068,.046,.419,0xb65e37);
    rod(g,[x,.912,-.101],[x*.32,1.71,-1.531],.05,enamel);
    rod(g,[x,.899,-.075],[x,1.207,.278],.043,rust);
    for(const z of [-.055,.215])ball(g,x*1.23,.815,z,.023,.031,.031,iron,6);
  }
  rod(g,...boom,.086,0xd98439,8);
  rod(g,[0,1.289,.092],[0,1.84,-1.515],.027,rubbed);
  rod(g,[0,.873,.105],[0,1.753,.182],.041,enamel);
  rod(g,[0,1.753,.182],[0,1.741,-1.531],.011,iron);
  for(const x of [-.074,.074]){
    cyl(g,x,1.723,-1.534,.112,.112,.033,0x9f5335,12).rotation.z=Math.PI/2;
    ball(g,x*1.23,1.723,-1.534,.024,.028,.028,ivory,6);
  }
  cyl(g,0,1.723,-1.534,.098,.098,.111,iron).rotation.z=Math.PI/2;
  rod(g,[0,1.73,-1.621],[0,.763,-1.621],.011,iron);
  cyl(g,0,.813,-1.621,.051,.07,.116,iron,8);
  cyl(g,0,.813,-1.621,.054,.066,.053,enamel,8);
  pipe(g,[[0,.757,-1.621],[0,.651,-1.621],[.068,.637,-1.621],[.089,.697,-1.621]],.018,rust);
  for(const x of [-.225,.225]) {
    cyl(g,x,1.058,.234,.209,.209,.045,rust,18).rotation.z=Math.PI/2;
    ring(g,x*1.121,1.058,.234,.188,.017,iron).rotation.y=Math.PI/2;
  }
  cyl(g,0,1.058,.234,.126,.126,.47,iron,16).rotation.z=Math.PI/2;
  for(let i=-6;i<=6;i++)ring(g,i*.032,1.058,.234,.136,.021,i%3?0xe17c31:0xc6632a,16).rotation.y=Math.PI/2;
  rod(g,[-.331,1.058,.234],[.36,1.058,.234],.049,iron);
  for(let j=0;j<6;j++)rod(g,[.28,1.058,.234],[.28,1.058+.159*cos(j*TAU/6),.234+.159*sin(j*TAU/6)],.012,rust);
  ring(g,.285,1.058,.234,.161,.023,rust).rotation.y=Math.PI/2;
  rod(g,[.329,1.058,.234],[.329,.814,.403],.025,iron);
  rod(g,[.329,.814,.403],[.523,.814,.403],.036,wood);
  const tag=paint(256,90,c=>{
    c.fillStyle='#353d40';c.fillRect(0,0,256,90);
    script(c,'荷重 250kg',128,48,41,'#f2dcba');
  });
  label(g,0,.438,.201,.237,.09,tag);
  for(let i=0;i<5;i++){
    const coil=ring(g,-.729,.025+i*.027,.351,.232-.009*i,.019,0xd96b33,22,5);
    coil.rotation.x=Math.PI/2;
    coil.scale.y*=1.38;
  }
  pipe(g,[[-.52,.121,.42],[-.37,.035,.73],[-.56,.023,.87],[-1.07,.02,.728],[-1.169,.02,.398]],.018,0x9e5130);
}

let crateTex;
function crate(p,x,z,y,hue,rot=0,lid=false){
  const g=group(p,x,y,z,rot),white=hue===ivory;
  const w=.511,d=.342,h=.204,alt=white?0xd1dbd6:0x166791;
  box(g,0,.019,0,w-.02,.039,d-.02,alt);
  for(const s of [-1,1]){
    box(g,0,.091,s*(d-.02)/2,w,.132,.019,hue);
    box(g,0,.168,s*d/2,w,.028,.017,hue);
    box(g,0,.194,s*d/2,w+.025,.026,.035,hue);
    box(g,s*(w-.02)/2,.104,0,.019,.179,d,hue);
    box(g,s*(w-.001)/2,.194,0,.03,.026,d+.019,hue);
    box(g,s*(w+.004)/2,.151,0,.008,.043,.126,alt);
    box(g,s*(w+.013)/2,.156,0,.005,.021,.102,iron);
    for(let i=-2;i<=2;i++)box(g,i*.11,.093,s*d/2,.016,.157,.017,white?0xf8f7ec:0x54b6d6);
  }
  if(white){
    crateTex??=paint(168,46,c=>{
      c.fillStyle='#e9efe5';c.fillRect(0,0,168,46);
      script(c,' 汐 音 漁 協 ',84,25,27,'#287187');
    });
    label(g,0,.104,.184,.203,.056,crateTex);
  }else for(let i=-4;i<=4;i++)for(let j=0;j<2;j++)box(g,i*.048,.061+j*.052,.178,.031,.016,.005,alt);
  if(lid) {
    box(g,0,.221,0,w+.029,.034,d+.029,hue,.004);
    for(const x of [-.138,.138])box(g,x,.241,0,.015,.006,d+.012,white?0x62aab3:0xf8e6a7);
  }else if(white){
    for(let i=0;i<7;i++)ball(g,-.171+rand()*.339,.115,rand()*.199-.09,.058,.059,.047,0xbce4e5,6);
    for(let i=-1;i<=1;i++){
      const fish=group(g,.003,.147,i*.088,.074*i);
      ball(fish,0,0,0,.134,.044,.035,0x829ea7,8);
      ball(fish,0,.021,.012,.12,.025,.024,0xc5dbdb,7);
      ball(fish,.103,.033,.015,.009,.009,.009,iron,5);
      cyl(fish,-.149,0,0,.018,.049,.072,0x6d8892,4).rotation.z=-Math.PI/2;
    }
  }
}
function bucket(p,x,z,color) {
  const g=group(p,x,0,z);
  shade(g,0,0,.533,.533);
  cyl(g,0,.122,0,.145,.112,.236,color,14);
  cyl(g,0,.244,0,.129,.129,.009,0x3a717a,14);
  ring(g,0,.251,0,.144,.011,ivory,16,5).rotation.x=Math.PI/2;
  ring(g,0,.038,0,.116,.008,rubbed,16,5).rotation.x=Math.PI/2;
  pipe(g,[[-.137,.211,0],[-.166,.149,.051],[-.08,.121,.136],[.08,.121,.136],[.166,.149,.051],[.137,.211,0]],.007,iron,13,4);
  rod(g,[-.049,.111,.149],[.049,.111,.149],.013,wood);
}


// The hanging seine uses one flexible open mesh. All floats follow the same upper rope.
function twine(color,counts) {
  return paint(512,512,(c,w,h)=>{
    c.lineWidth=3.5;c.strokeStyle=color;
    const step=w/counts;
    c.beginPath();
    for(let k=-counts;k<=counts*2;k++) {
      c.moveTo(k*step,0);c.lineTo(k*step+w,h);
      c.moveTo(k*step,0);c.lineTo(k*step-w,h);
    }
    c.stroke();
    for(let i=0;i<2*counts;i++)for(let j=i%2;j<2*counts;j+=2) {
      c.fillStyle='#e7edd095';c.fillRect(step*i/2-3,step*j/2-3,7,7);
    }
  });
}
function rack(p,update) {
  const g=group(p,-6.962,0,5.036,.194);
  for(const s of [-1,1]) {
    shade(g,s*1.117,0,.72,1.07);
    box(g,s*1.119,.069,0,.204,.139,.568,0xadb5aa,.014);
    rod(g,[s*1.119,.075,-.189],[s*1.119,1.732,0],.028,iron);
    rod(g,[s*1.119,.075,.18],[s*1.119,1.443,-.028],.027,rubbed);
    for(const y of [.16,.287,1.51,1.688])cyl(g,s*1.119,y,(y-1.732)*.11,.035,.035,.059,rust,8);
    ball(g,s*1.119,1.742,0,.047,.033,.044,ivory,6);
  }
  rod(g,[-1.224,1.638,0],[1.224,1.638,0],.028,rubbed);
  rod(g,[-1.224,.275,-.183],[1.224,.275,-.183],.024,rust);
  const nets=[twine('#054d50ca',17),twine('#376267cd',12)];
  for(let i=0;i<2;i++){
    const W=i?.805:1.228,H=i?1.226:1.039,X=i?.619:-.431;
    const cloth=new T.PlaneGeometry(1,1,22,12);
    const m=new T.MeshBasicMaterial({map:nets[i],side:T.DoubleSide,transparent:true,depthWrite:false,forceSinglePass:true});
    const node=mesh(g,cloth,m);
    node.userData.live=true;
    const pos=cloth.attributes.position,uv=cloth.attributes.uv;
    const deform=(t)=>{
      for(let k=0;k<pos.count;k++) {
        const u=uv.getX(k),v=1-uv.getY(k);
        const x=X+W*(u-.5)+.023*v*sin(1.32*t+4*u);
        const y=1.623-H*v-.155*sin(Math.PI*u)+.05*v*sin(13*u+1.23*t);
        const z=.037+.048*sin(29*u+v)+.147*v*v*(.64+sin(1.77*t+4*u+v));
        pos.setXYZ(k,x,y,z);
      }
      pos.needsUpdate=true;
    };
    deform(0);update.push(deform);
    for(let j=0;j<=5;j++) {
      const x=X+W*(j/5-.5);
      ring(g,x,1.636,.003,.043,.009,brass,9,4).rotation.y=Math.PI/2;
      rod(g,[x,1.617,0],[x,1.623-.155*sin(j/5*Math.PI),.052],.008,iron);
    }
    pipe(g,Array.from({length:12},(_,j)=>[X+W*(j/11-.5),1.623-.155*sin(Math.PI*j/11),.05]),.011,0xa77849);
  }
  const line=(u)=>[-1.117+u*2.234,1.258-.35*sin(Math.PI*u)+.092*u,.159+.072*sin(Math.PI*u)];
  const floats=group(g);
  floats.userData.live=true;
  pipe(floats,Array.from({length:18},(_,k)=>line(k/17)),.013,0x98502d,20,5);
  for(let i=0;i<13;i++) {
    const u=(i+.5)/13,[x,y,z]=line(u);
    const f=group(floats,x,y,z);
    f.rotation.z=Math.PI/2-.48*cos(Math.PI*u);
    const color=i%3===0?ivory:i%3===1?coral:sun;
    ball(f,0,0,0,.057,.081,.055,color,9);
    cyl(f,0,0,0,.057,.057,.026,i%3?ivory:teal,9);
  }
  for(const u of [0,1]){
    const [x,y,z]=line(u);
    rod(g,[x,y,-.035],[x,y,z],.012,0x773f2e);
  }
  update.push(t=>{floats.position.z=.031*sin(1.78*t);floats.position.y=.018*cos(1.78*t);});
  const netMat=fabric(0x315963,{map:twine('#2e495bd8',9),transparent:true,depthWrite:false});
  for(let i=0;i<2;i++){
    const a=group(g,-.945+i*.247,.053,.732,i?-.297:.188);
    a.rotation.x=-.295;a.rotation.z=i?-.161:.136;
    const L=i?1.439:1.068;
    cyl(a,0,L*.5,0,.019,.019,L,i?0xba874d:0x4c7584,7);
    cyl(a,0,.127,0,.025,.025,.211,iron,7);
    cyl(a,0,L,0,.025,.025,.091,iron,7);
    const head=ring(a,0,L+.207,0,.208,.015,i?brass:rubbed,20,6);
    head.scale.x*=.842;
    const net=mesh(a,new T.ConeGeometry(.204,.243,16,2,true),netMat,0,L+.207,.119);
    net.rotation.x=Math.PI/2;net.scale.x=.842;
  }
  bucket(g,-.333,1.159,0xe9eee4);bucket(g,-.764,1.305,0x4c9eb7);
}
function shoreGoods(p) {
  for(const [x,z,n,angle] of [[-5.664,-3.848,2,.058],[-5.697,-3.219,3,.044],[-5.677,-.147,3,-.063],[-5.721,.503,1,.019],[-5.726,2.672,1,-.093],[-5.877,6.326,2,-1.547],[-6.481,6.261,3,-1.38],[-6.178,6.786,1,-1.45],[-9.298,6.71,3,-1.271],[-8.664,6.681,1,-1.561]]) {
    shade(p,x,z,.711,.824);
    for(let j=0;j<n;j++){
      const white=j===n-1||rand()<.39;
      crate(p,x+.022*j,z+.013*j,j*.207,white?ivory:0x288db7,Math.PI/2+angle+.067*j,j===n-1&&n>1);
    }
  }
}
export function props(root,update) {
  seed=112923;
  const p=group(root,0,.93,0);
  p.name='汐音港 • 港の片隅';
  music(p);
  umbrella(p,update);
  kiosk(p);
  notice(p);
  davit(p);
  rack(p,update);
  shoreGoods(p);
  slipway(root);
  contactShadows(root);
}
