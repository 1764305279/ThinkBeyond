import * as T from 'three';
import {group,mesh,mat,box,cyl,ball,rod,pipe,ring,paint,label,ink} from './kit.js';

const white=0xfffef4, ice=0xd1e8e5, pearl=0xf7f7e9, blue=0x2c5765, dark=0x213f4f;
const steel=0x8aadb2, chrome=0xe5eff0, brass=0xe8ad52, red=0xf6582c, rubber=0x293d47;
const {sin,cos,PI}=Math, tau=2*PI;
const live=o=>{o.userData.live=true; return o;};
const sides=[-1,1];

// Local +Z points to the bow. Stations are measured against half the LOA.
function skin(parent,a,b,finish,start=-1,end=1,n=30) {
  const pos=[],uv=[],index=[];
  for(let i=0;i<=n;i++){
    const u=i/n, s=start+u*(end-start),j=2*i;
    pos.push(...a(s),...b(s)); uv.push(u,0,u,1);
    if(i)index.push(j-2,j-1,j,j-1,j+1,j);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(index); g.computeVertexNormals();
  return mesh(parent,g,finish.isMaterial ? finish : mat(finish,{side:T.DoubleSide}));
}

function buildHull(boat,h,accent,id,name) {
  const beam=[1.08,1.125,1.115][id], t=id===1 ? .035:0;
  const w=s=>beam*(1-.136*Math.pow(Math.max(0,-s),3)-.99*Math.pow(Math.max(0,s),3.2));
  const y=s=>.657+t+.075*s+.225*s*s+.048*s*s*s;
  const P=(sign,s,dy=0,dx=0)=>[sign*Math.max(.003,w(s)+dx),y(s)+dy,s*h];
  const edge=(side,dy,dx)=>s=>P(side,s,dy,dx);
  const course=(side,height,fac,shrink)=>s=>[side*w(s)*fac,height,s*h*shrink];
  const mid=mat(accent,{side:T.DoubleSide}), chalk=mat(white,{side:T.DoubleSide});
  const badge=paint(768,170,(c,W,H)=>{
    c.fillStyle='#21485b';c.font='900 105px "Yu Gothic",sans-serif';c.textAlign='center';
    c.fillText(name,W/2,102);
    c.fillStyle='#b05037';c.font='bold 38px sans-serif';
    c.fillText(['KS 3–2548','KS 3–3206','KS 2–1817'][id],W/2,155);
  });
  const decal=new T.MeshBasicMaterial({map:badge,transparent:true,depthWrite:false,side:T.DoubleSide});
  for(const s of sides) {
    const water=course(s,.054,.89,.968),boot=course(s,-.025,.86,.96),keel=course(s,-.435,.26,.81);
    const cut=(f)=>u=>{
      const p=water(u),v=P(s,u,-.12);
      return p.map((e,k)=>e+(v[k]-e)*f);
    };
    skin(boat,keel,boot,0x295464);
    skin(boat,boot,water,id===2?0xc45643:0x227588);
    skin(boat,water,cut(.36),mid);
    skin(boat,cut(.36),cut(.408),0xe6be6e);
    skin(boat,cut(.408),edge(s,-.12,0),chalk);
    skin(boat,edge(s,-.12,0),edge(s,-.072,.018),accent);
    skin(boat,edge(s,-.072,.018),edge(s,.006,.018),chalk);
    skin(boat,edge(s,.006,.018),edge(s,.036,.023),dark);
    skin(boat,edge(s,.036,.023),edge(s,.036,-.095),chalk);
    skin(boat,edge(s,.036,-.095),course(s,.515,.88,1),ice);
    const print=f=>u=>{const p=cut(f)(.682-s*.186*u);p[0]+=.012*s; return p;};
    skin(boat,print(.472),print(.969),decal,-1,1,16);
    ink(boat,Array.from({length:31},(_,i)=>P(s,i/15-1,.037,.022)),blue);
    // Stainless bow pulpit, bending tightly back to the stem
    const rail=[.32,.56,.74,.9,.97,1].map(u=>P(s,u,.37,-.045*(1-u)));
    pipe(boat,rail,.0155,steel);
    for(const u of [.32,.56,.79,1])rod(boat,P(s,u,.038,-.04*(1-u)),P(s,u,.37,-.04*(1-u)),.014,chrome);
    for(const u of [-.84,.43]){
      const [x,a,z]=P(s,u,.048,-.094);
      box(boat,x,a,z,.1,.045,.19,steel);
      rod(boat,[x,a+.055,z-.16],[x,a+.055,z+.16],.026,dark);
      for(const k of sides)rod(boat,[x,a,z+.055*k],[x,a+.061,z+.062*k],.025,blue);
    }
    for(let j=0;j<3;j++)ball(boat,...cut(.728)(-.73+j*.13),.023,.047,.071,blue,8);
  }
  // Cap the raked stem between the waterline and the flared gunwales.
  const stem=[[.26,-.435,.81],[.86,-.025,.96],[.89,.054,.968],[1,y(1)-.12,1],[2.8,y(1)+.036,1]];
  for(let i=1;i<stem.length;i++){
    const point=([f,a,u])=>k=>[w(1)*f*k,a,h*u];
    skin(boat,point(stem[i-1]),point(stem[i]),i<=2?blue:white,-1,1,1);
  }
  skin(boat,course(1,.519,.924,1),course(-1,.519,.924,1),0xccdddd);
  skin(boat,course(1,-.435,.26,.81),course(-1,-.435,.26,.81),0x295464);
  skin(boat,edge(-1,.023,-.044),edge(1,.023,-.044),white,.49,1);
  skin(boat,edge(-1,.025,-.095),edge(1,.025,-.095),ice,.53,.934);
  const rows=[[-.435,.26,.81],[-.025,.86,.96],[.054,.89,.968],[.25,.934,.982],[y(-1),1,1]];
  rows.slice(1).forEach(([d,f,k],i)=>{
    const [a,b,e]=rows[i];
    skin(boat,x=>[x*b*w(-1),a,-h*e],x=>[x*f*w(-1),d,-h*k],[0x295464,blue,accent,white][i],-1,1,1);
  });
  box(boat,0,y(-1)+.008,-h+.035,w(-1)*2,.062,.108,white);
  // Fore hatch with raised gasket, locking clips & a small windlass
  const hatch=group(boat,0,y(.631)+.08,.631*h);
  hatch.rotation.x=-.166;
  box(hatch,0,0,0,.675,.094,.44,blue,.03);
  box(hatch,0,.043,0,.63,.044,.406,pearl,.018);
  box(hatch,0,.067,0,.43,.012,.294,0x75aeb9);
  for(const i of sides)box(hatch,.2*i,.066,-.212,.085,.03,.036,steel);
  cyl(boat,0,y(.84)+.067,.84*h,.104,.112,.148,steel);
  cyl(boat,0,y(.84)+.14,.84*h,.116,.116,.036,white);
  for(let i=0;i<4;i++)ring(boat,-.01,y(.884)+.048+i*.007,.882*h+i*.069,.04,.012,blue,9,4).rotation.x=i%2*1.5;
  return {P,w,y};
}

function fender(boat,P,s,u,index,update) {
  const a=P(s,u,.064,-.06);
  const g=live(group(boat,...a,s*PI/2));
  pipe(g,[[0,0,0],[0,-.013,.14],[0,-.195,.19]],.017,0xb38e61,7);
  ring(g,0,-.398,.19,.188,.072,rubber,20,8);
  ring(g,0,-.398,.247,.183,.012,0x455a61,20,5);
  for(let i=0;i<3;i++)ring(g,0,-.18,.15+i*.036,.054,.012,0xf5c27a,9,4).rotation.y=PI/2;
  update.push(t=>{
    g.rotation.order='YXZ';
    g.rotation.x=.057*sin(t*1.7+index)+.11*Math.pow(Math.max(0,cos(t*1.35+index)),4);
    g.rotation.z=.042*sin(t*1.96+index);
  });
}

function buoy(p,x,y,z,s,r=.249){
  const b=group(p,x,y,z,s*PI/2);
  ring(b,0,0,0,r,.056,red,28,7);
  ring(b,0,0,0,r+.082,.009,brass,28,4);
  for(let i=0;i<4;i++){
    const a=i*PI/2+PI/4;
    const q=group(b,r*cos(a),r*sin(a),0);
    q.rotation.z=a;
    cyl(q,0,0,0,.062,.062,.12,white,10);
    box(q,.064,0,0,.054,.02,.018,pearl);
  }
}

function glowPanels(){
  return ['#60f6ad','#4ce5ff'].map((color,i)=>paint(220,160,(c,w,h)=>{
    c.fillStyle='#113848';c.fillRect(0,0,w,h);
    c.strokeStyle='#447786'; c.lineWidth=1.4;
    for(let x=0;x<220;x+=20)c.strokeRect(x,0,1,h);
    for(let y=0;y<160;y+=20)c.strokeRect(0,y,w,1);
    c.fillStyle=c.strokeStyle=color; c.font='bold 18px monospace';
    if(!i){
      c.fillText('N',12,23);
      for(let j=1;j<=3;j++){c.beginPath();c.arc(112,80,j*25,0,tau);c.stroke()}
      c.beginPath();c.moveTo(112,80);c.arc(112,80,74,3.95,5.9);c.closePath();
      c.fillStyle='#56fdad66';c.fill();
      c.fillStyle=color;
      for(let j=0;j<7;j++)c.fillRect(110+sin(32*j)*61,78+cos(18*j)*38,5,6);
    }else{
      c.fillText('11.6 m',9,23);c.fillText('FISH',150,24);
      for(let j=0;j<50;j++){
        c.fillStyle=['#73cbf4','#ffe690','#fc8855'][j%3];
        c.fillRect(j*5,119+11*sin(j*.41)+16*cos(j*.17),5,57);
        if(j%4===1)c.fillRect(j*5,68+cos(3*j)*25,11,4);
      }
    }
  }));
}

function interior(g,L,W,id,update){
  const z=L-.239;
  box(g,0,.803,z,2*W-.112,.521,.324,blue,.026);
  box(g,0,1.062,z,2*W-.075,.078,.38,0x71969c,.023);
  const screens=glowPanels();
  for(let i=0;i<2;i++){
    const panel=group(g,-.395+.416*i,1.226,z-.05,PI);
    panel.rotation.x=-.167;
    box(panel,0,0,0,.362,.252,.094,dark,.027);
    const screen=label(panel,-.018,.012,.05,.285,.195,screens[i]);
    screen.material=new T.MeshBasicMaterial({map:screens[i]});
    for(let j=0;j<3;j++)ball(panel,.149,-.06+.067*j,.05,.014,.014,.009,[red,brass,white][j],6);
  }
  const helm=group(g,-.1,1.036,z-.336,PI);
  helm.rotation.x=-.438;
  rod(helm,[0,0,-.303],[0,0,0],.038,steel);
  ring(helm,0,0,0,.194,.021,rubber);
  for(let i=0;i<6;i++)rod(helm,[0,0,0],[.194*sin(i*tau/6),.194*cos(i*tau/6),0],.0095,chrome,5);
  ball(helm,0,0,0,.052,.052,.039,brass);
  ball(helm,.132,.133,.025,.035,.035,.049,dark);
  for(let i=0;i<2;i++){
    rod(g,[.27+.069*i,1.07,z-.08],[.27+.069*i,1.24,z-.182],.012,chrome);
    ball(g,.27+.069*i,1.24,z-.182,.027,.027,.029,i?red:dark);
  }
  // The wheelhouse is open aft with a little fold-down skipper's chair.
  cyl(g,-.11,.716,-.21,.053,.066,.39,steel);
  box(g,-.11,.93,-.21,.384,.092,.366,0x7dbac0,.043);
  box(g,-.11,1.068,-.373,.384,.295,.078,0x468591,.036);
  const chart=paint(320,374,(c,w,h)=>{
    c.fillStyle='#fff4d3'; c.fillRect(0,0,w,h);
    c.fillStyle='#9cd1d4'; c.fillRect(12,12,w-24,205);
    c.beginPath();c.moveTo(12,12);
    for(let k=0;k<35;k++)c.lineTo(119+64*sin(k/4)+39*sin(27*k),12+k*6);
    c.lineTo(12,217);c.fillStyle='#ead595'; c.fill();
    c.strokeStyle='#49929e'; c.lineWidth=2;
    for(let k=0;k<8;k++)c.strokeRect(15+36*k,12,36,205);
    c.fillStyle='#3b5066';c.font='bold 22px sans-serif';c.fillText('潮 汐 表   •   06 / 24',28,250);
    c.font='20px monospace';
    for(let k=0;k<4;k++)c.fillText('0'+(k+1)+'    1.2m    1'+k+':30',21,278+k*24);
  });
  const b=group(g,-W+.084,1.32,-L+.063);
  b.rotation.y=1.31;
  box(b,0,0,-.012,.28,.345,.024,0x9f674b);
  label(b,0,0,.002,.258,.311,chart);
  box(b,0,.15,.016,.111,.043,.018,chrome);
  const tea=group(g,.493,1.102,z+.002);
  cyl(tea,0,.146,0,.065,.07,.289,0xe4a853);
  cyl(tea,0,.289,0,.067,.069,.053,chrome);
  cyl(tea,0,.235,0,.068,.068,.016,blue);
  cyl(tea,-.097,.058,-.119,.059,.051,.117,pearl);
  cyl(tea,-.097,.117,-.119,.053,.053,.008,0x774f37);
  ring(tea,-.097,.121,-.119,.056,.006,blue,14,4).rotation.x=PI/2;
  ring(tea,-.042,.067,-.119,.032,.008,white,10,4);
  const coat=group(g,W-.244,1.6,-L+.085);
  ring(coat,0,.04,0,.037,.009,brass,10,4);
  rod(coat,[0,.071,.022],[0,.071,-.105],.011,steel);
  const lemon=0xffba29;
  ball(coat,0,-.081,.013,.127,.133,.092,lemon);
  const body=cyl(coat,0,-.351,0,.128,.187,.517,lemon,9);
  body.scale.z=.49;
  for(const k of sides)rod(coat,[k*.079,-.135,0],[k*.173,-.456,.046],.068,lemon);
  rod(coat,[0,-.108,.076],[0,-.6,.09],.0075,0xc37922,5);
  box(coat,0,-.53,.085,.296,.031,.014,white);
  const photo=paint(192,137,(c,w,h)=>{
    c.fillStyle='white';c.fillRect(0,0,w,h);
    c.fillStyle='#8bd5e3';c.fillRect(8,7,176,110);
    c.fillStyle='#398c91';c.fillRect(8,65,176,53);
    c.fillStyle='#e1f3e5';c.beginPath();c.ellipse(108,67,62,22,-.31,0,tau);c.fill();
    c.beginPath();c.moveTo(59,83);c.lineTo(24,64);c.lineTo(33,107);c.fill();
    c.fillStyle='#263e50';c.fillRect(148,48,7,7);
  });
  const pic=label(g,W-.057,1.367,L-.061,.186,.133,photo,-PI/2);
  pic.rotation.z=.122;
  pipe(g,[[.169,1.93,L-.056],[.154,1.831,L-.117],[.19,1.774,L-.146]],.006,red,6,4);
  box(g,.19,1.709,L-.146,.09,.144,.025,0xdb5235,.011);
  box(g,.19,1.717,L-.161,.056,.065,.006,brass);
  rod(g,[.19,1.638,L-.146],[.184,1.56,L-.148],.011,0xeec364);
  // Light leaking past the windshield posts. Fade each beam into the cabin.
  const fade=paint(64,64,(c,w,h)=>{
    for(let x=0;x<w;x++)for(let y=0;y<h;y+=2){
      const edge=sin(x*PI/w)**.5;
      c.fillStyle='rgba(255,234,156,'+edge*(1-y/h)+')';
      c.fillRect(x,y,1,2);
    }
  });
  const shafts=new T.MeshBasicMaterial({map:fade,side:T.DoubleSide,transparent:true,opacity:.176,depthWrite:false,blending:T.AdditiveBlending});
  for(const [x,width] of [[-.43,.19],[.094,.069],[.208,.105]]){
    skin(g,u=>[x+.259+width*u*1.4,.719,-.439],u=>[x+width*u,1.787,L-.112],shafts,0,1,1);
  }
  update.push(t=>{shafts.opacity=.176+.043*sin(.477*t+id)});
}
function cabin(boat,id,accent,roof,update,perches) {
  const offset=[.023,-.046,.142][id];
  const g=group(boat,0,0,offset);
  const L=[.717,.854,.927][id],W=[.654,.715,.721][id];
  const pane=mat(0x4aafbd,{transparent:true,opacity:.213,side:T.DoubleSide,depthWrite:false});
  const sheen=mat(0xd6fffa,{transparent:true,opacity:.34,side:T.DoubleSide,depthWrite:false});
  const front=L+.056;
  // Open companionway aft and a sliding starboard door. All windows are separate panes.
  box(g,0,.827,front,2*W,.63,.098,white,.024);
  box(g,0,1.117,front,2*W+.044,.068,.154,accent);
  box(g,0,.984,front+.051,2*W-.023,.037,.017,ice);
  box(g,W-.26,1.215,-L,.52,1.392,.075,ice);
  box(g,-W+.13,1.215,-L,.26,1.392,.075,white);
  for(const s of sides){
    const x=s*W;
    const aft=s===1?-.12:-L;
    box(g,x,.827,(L+aft)/2,.098,.629,L-aft+.086,white,.019);
    box(g,x,1.112,(L+aft)/2,.114,.062,L-aft+.1,accent);
    box(g,x,.568,(L+aft)/2,.146,.092,L-aft+.126,ice,.017);
    box(g,x,1.532,-L,.079,.814,.076,pearl);
    box(g,x,1.483,aft,.067,.94,.072,white);
    box(g,x,1.892,0,.092,.092,2*L+.071,white);
    // Front windshield tapers aft and inwards

    const glassPt=(u,v)=>[s*(.025+(W-.046-.036*v)*u),1.15+.688*v,front-.156*v];
    const frontStrip=(r)=>u=>glassPt(u,r);
    skin(g,frontStrip(0),frontStrip(1),pane,0,1,1);
    const corner=glassPt(1,1);
    rod(g,glassPt(1,0),corner,.046,white);
    rod(g,glassPt(0,1),corner,.047,dark);
    rod(g,glassPt(0,0),glassPt(1,0),.02,blue);
    const sideLo=u=>[x,1.162,aft+(front-aft)*u];
    const sideHi=u=>[x,1.85,aft+(front-aft-.17)*u];
    skin(g,sideLo,sideHi,pane,0,1,1);
    rod(g,sideHi(0),sideHi(1),.026,dark);
    rod(g,sideLo(0),sideLo(1),.014,blue);
    rod(g,sideLo(.43),sideHi(.43),.023,blue);
    for(const edge of [.33,.475]){
      const thickness=edge===.33?.076:.025;
      skin(g,u=>glassPt(edge+.38*u,u),u=>glassPt(edge+thickness+.38*u,u),sheen,0,1,1);
      skin(g,u=>[x+s*.006,1.161+.687*u,aft+edge+.286*u],u=>[x+s*.006,1.161+.687*u,aft+edge+thickness+.286*u],sheen,0,1,1);
    }
    rod(g,[s*.15,1.812,front-.114],[s*.36,1.491,front-.037],.009,blue,5);
    rod(g,[s*.247,1.33,front+.001],[s*.493,1.685,front-.074],.013,dark,5);
    rod(g,[x,1.82,L-.18],[x+s*.161,1.781,L-.12],.014,steel);
    box(g,x+s*.16,1.726,L-.108,.094,.166,.044,steel,.021);
    box(g,s*(W+.058),1.96,L-.255,.101,.084,.135,s===-1?red:0x36b485,.022);
    pipe(g,[[s*(W-.044),2.018,-L+.065],[s*(W-.044),2.184,-L+.121],[s*(W-.044),2.184,L-.132],[s*(W-.044),2.036,L-.072]],.017,steel,12);
    rod(g,[s*(W-.044),2.02,0],[s*(W-.044),2.192,0],.013,chrome);
  }
  box(g,0,1.895,0,W*2,.104,L*2,blue);
  box(g,0,1.955,.04,W*2+.214,.092,2*L+.302,roof,.043);
  box(g,0,2.006,.025,W*2+.181,.045,2*L+.275,white,.02);
  box(g,0,2.045,.02,W*2-.406,.06,2*L-.281,id===1?ice:white,.024);
  rod(g,[0,1.125,front],[0,1.883,front-.156],.031,white);
  rod(g,[0,1.857,front-.136],[0,1.935,front-.136],.043,ice);
  box(g,0,1.896,front-.087,W*2,.084,.165,pearl);
  // Aft sliding door is parked over the solid bulkhead.
  box(g,W-.265,1.212,-L-.063,.481,1.352,.053,white);
  box(g,W-.265,1.482,-L-.098,.356,.519,.034,0x64959f,.016);
  rod(g,[W-.469,1.126,-L-.127],[W-.469,.937,-L-.127],.019,steel);
  interior(g,L,W,id,update);
  const glints=live(group(g,0,1.832,-.016));
  const shine=mat(0xbaffef,{transparent:true,opacity:.45,depthWrite:false});
  for(let j=0;j<4;j++){
    const o=ball(glints,.36*sin(j*4),-.004*j,-.41+j*.219,.218+.028*j,.008,.034,shine,7);
    o.rotation.y=.15*sin(j*17);
  }
  update.push(t=>{glints.position.x=.114*sin(t*1.4+id);glints.position.z=.165*sin(t*1.084+id);shine.opacity=.273+.14*sin(t*3.8+id)});
  perches.push(()=>boat.localToWorld(new T.Vector3(W-.044,2.2,L*.5+offset)));
  const sign=paint(580,96,(c,w,h)=>{
    c.fillStyle=['#227a88','#204e71','#175e7d'][id];c.fillRect(0,0,w,h);
    c.fillStyle='#fff8da';c.font='bold 67px "Yu Gothic",sans-serif';c.textAlign='center';
    c.fillText(['第 八  凪 音 丸','汐 風 丸','あ さ ぎ り'][id],w/2,70);
  });
  label(g,0,1.908,L+.197,.947,.154,sign);
}

function mast(boat,id,accent,update){
  const b=group(boat,0,2.078,[-.171,-.351,.079][id]);
  const h=[1.332,1.106,1.04][id];
  const z=-h*.127;
  rod(b,[0,0,0],[0,h,z],.037,pearl);
  rod(b,[0,h,z],[0,h+.32,z-.03],.012,blue);
  cyl(b,0,h+.033,z,.054,.064,.104,brass,9);
  for(const k of sides){
    rod(b,[k*.223,0,-.244],[0,.669,-.077],.021,steel);
    rod(b,[k*.486,0,-.239],[k*.66,h+.146+(k===1?.415:0),-.551],.0095,dark,5);
    rod(b,[k*.486,0,-.239],[k*.53,.293,-.312],.024,white,6);
    rod(b,[k*.546,h*.548,-.079],[0,h*.548,-.079],.018,blue);
    ball(b,.538*k,h*.548,-.079,.041,.046,.042,k===-1?red:0x66be77,7);
    ink(b,[[k*.544,0,.301],[0,h-.04,z],[k*.568,.041,-.459]],0x617585);
  }
  box(b,0,.315,.111,.47,.052,.513,steel,.015);
  cyl(b,0,.402,.186,.208,.23,.148,white,16);
  cyl(b,0,.441,.186,.213,.219,.035,accent,16);
  if(id===1){
    const rotor=live(group(b,0,.536,.186));box(rotor,0,0,0,.767,.079,.091,white,.023);
    update.push(t=>{rotor.rotation.y=t*.732});
  } else ball(b,0,.478,.186,.209,.143,.207,white,14);
  const horn=group(b,-.266,.194,.214);horn.rotation.x=PI/2;
  cyl(horn,0,0,0,.068,.033,.324,chrome,9);
  cyl(horn,0,.162,0,.051,.051,.006,blue,9);
  rod(b,[-.266,.194,.214],[-.266,0,.214],.016,steel);
  // The pennant cloth follows the same world wind on both arms of the pier
  const flag=live(group(b,0,h-.403,z+.025,-boat.rotation.y+.36));
  const pts=[],ix=[];
  for(let i=0;i<=12;i++){
    const a=i/12;pts.push(.61*a,.158*a,0,.61*a,.348-.15*a,0);
    if(i){const j=i*2;ix.push(j-2,j-1,j,j-1,j+1,j)}
  }
  const geo=new T.BufferGeometry();
  const attr=new T.Float32BufferAttribute(pts,3);geo.setAttribute('position',attr);geo.setIndex(ix);geo.computeVertexNormals();
  const cloth=live(mesh(flag,geo,mat([red,brass,0xf04739][id],{side:T.DoubleSide})));
  cloth.frustumCulled=false;
  update.push(t=>{
    for(let i=0;i<=12;i++){
      const a=i/12;
      for(let k=0;k<2;k++){
        const j=i*2+k;
        attr.setY(j,pts[j*3+1]+a*.062*sin(t*2.9-a*4.7+id));
        attr.setZ(j,a*.096*sin(5.1*t-a*8.2+id)+.018*k*sin(t*3.7+a*7.7));
      }
    }
    attr.needsUpdate=true;geo.computeVertexNormals();
  });
}

function aft(boat,h,id,accent){
  const end=-h+.103;
  for(const k of sides){
    for(const z of [end,-1.05])rod(boat,[k*.896,.65,z],[k*.896,1.053,z],.015,steel);
    rod(boat,[k*.896,1.052,end],[k*.896,1.052,-1.05],.02,chrome);
    rod(boat,[k*.896,1.052,end],[k*.525,1.052,end],.019,chrome);
    rod(boat,[k*.525,1.052,end],[k*.525,.717,end],.017,steel);
  }
  box(boat,0,.628,end+.182,1.689,.215,.326,ice,.035);
  box(boat,0,.756,end+.182,1.719,.06,.359,white,.028);
  // Angled rods with cork grips, brass reels and hairline fishing lines
  if(id!==0)for(const k of sides){
    const a=[k*.711,.783,end+.168],b=[k*1.114,2.406,end-.269];
    rod(boat,a,b,.012,dark,5);
    rod(boat,a,[k*.805,1.188,end+.063],.025,brass,6);
    rod(boat,a,[k*.769,.996,end+.104],.044,steel,8);
    ring(boat,k*.817,1.129,end+.136,.057,.018,dark,12).rotation.y=PI/2;
    ink(boat,[b,[k*.984,1.698,end-.201],[k*.817,1.129,end+.136]],steel);
  }
  if(id!==2){
    // A slightly sagging canvas awning with contrast binding and tubular stays.
    const height=id===1?1.866:1.693;
    const P=(u,v)=>[u*.894,height-.058*(1-u*u)-.034*v*v,-1.555+v*.643];
    skin(boat,u=>P(u,-1),u=>P(u,1),id===1?0x4aa6b0:0x3885a8,-1,1,12);
    for(const k of sides){
      for(const u of [-1,1])rod(boat,[k*.877,.674,P(k,u)[2]],P(k,u),.019,steel);
      rod(boat,P(k,-1),P(k,1),.023,white);
      pipe(boat,[-1,0,1].map(u=>P(u,k)),.025,ice,10,5);
      rod(boat,[.88*k,.97,-2.193],P(k,-.36),.014,steel);
    }
  }else {
    // Pair of motor cowls with painted ventilation slots
    for(const k of sides){
      const m=group(boat,.29*k,0,-h-.04);
      box(m,0,.071,0,.175,.877,.171,blue,.031);
      box(m,0,.68,0,.404,.54,.447,rubber,.086);
      box(m,0,.742,0,.414,.082,.453,ice,.032);
      for(let i=0;i<3;i++)box(m,0,.505+.041*i,-.225,.232,.014,.007,dark);
      ring(m,0,-.327,-.111,.119,.015,steel,10,4);
    }
  }
  // Sea-blue insulated fish chest, mooring line coils and floats
  box(boat,-.414,.728,-1.273,.596,.396,.418,0x55b0be,.039);
  box(boat,-.414,.939,-1.273,.639,.068,.447,white,.022);
  box(boat,-.414,.874,-1.045,.112,.11,.018,steel);
  cyl(boat,.424,.701,-1.456,.181,.149,.371,id===1?brass:0x82bdb9);
  cyl(boat,.424,.883,-1.456,.157,.157,.018,blue);
  ring(boat,.424,.869,-1.456,.181,.012,steel,15,4);
  for(let i=0;i<5;i++){
    ring(boat,.459,.535+.031*i,-1.021,.181+.025*sin(4*i),.019,0xcc935c,14,5).rotation.x=PI/2;
    ball(boat,.838,.979-.069*sin(i*PI/4),end+.086+i*.167,.082,.078,.078,i%2?pearl:red,8);
  }
  pipe(boat,[[.897,1.057,end],[.838,.976,end+.086],[.838,.908,end+.424],[.838,.976,end+.754],[.897,1.057,-1.05]],.012,brass,13,4);
  buoy(boat,-.916,1.092,-1.491,-1);
  buoy(boat,.916,1.095,id===0?-1.497:-1.402,1);
  for(const k of sides){
    rod(boat,[k*.903,.72,-1.408],[k*.903,1.344,-1.408],.016,steel);
  }
}

// The mooring pennants are anchored at both ends. Reuse their vertex buffers
// as the fairleads rise and fall with the boat and the submerged line darkens.
function mooring(root,boat,local,end,phase,update){
  const A=new T.Vector3(...local),B=new T.Vector3(...end),p=new T.Vector3(),d=new T.Vector3();
  const tng=new T.Vector3(),left=new T.Vector3(),up=new T.Vector3(0,1,0),side=new T.Vector3();
  const g=new T.BufferGeometry(), n=21,m=6,ix=[];
  const attr=new T.BufferAttribute(new Float32Array((n+1)*m*3),3);
  for(let i=0;i<n;i++)for(let j=0;j<m;j++){
    const a=i*m+j,b=i*m+(j+1)%m;
    ix.push(a,b,a+m,b,b+m,a+m);
  }
  g.setAttribute('position',attr);g.setIndex(ix);
  const rope=live(mesh(root,g,mat(phase%2 ? 0xb06c43:0xcd8050,{side:T.DoubleSide})));
  rope.frustumCulled=false;
  const move=t=>{
    p.copy(A).applyQuaternion(boat.quaternion).add(boat.position);
    d.subVectors(B,p);
    left.crossVectors(d,up).normalize();
    const sag=.245+.085*sin(t*1.493+phase);
    for(let i=0;i<=n;i++){
      const u=i/n,h=4*u*(1-u);
      tng.copy(d); tng.y-=(4-8*u)*sag;
      side.crossVectors(tng,left).normalize();
      for(let j=0;j<m;j++){
        const x=.021*cos(tau*j/m),z=.021*sin(tau*j/m);
        attr.setXYZ(i*m+j,p.x+u*d.x+x*left.x+z*side.x,p.y+u*d.y-h*sag+z*side.y,p.z+u*d.z+x*left.z+z*side.z);
      }
    }
    attr.needsUpdate=true;g.computeVertexNormals();
  };
  move(0);update.push(move);
}

export function boats(root,update,perches,drips=[]){
  const moorings=[[-5.12,1.25,-5.52],[-5.12,1.25,-1.26],[-5.12,1.25,3.85],[1.44,1.25,5.82],[6.62,1.25,5.82]];
  const fleet=[
    [-3.42,-3.55,0,2.325,0x2d96a1,0xe87747,'第八 凪音丸',0],
    [-3.42, 1.68,0,2.425,0x244e74,0x14899a,'汐風丸',1],
    [4.06,4.16,PI/2,2.625,0x16778a,0x265070,'あさぎり',3]
  ];
  fleet.forEach(([x,z,ry,h,accent,roof,name,pier],id)=>{
    const boat=live(group(root,x,0,z,ry));
    boat.name=name;
    const phase=id*2.193;
    const {P}=buildHull(boat,h,accent,id,name);
    cabin(boat,id,accent,roof,update,perches);
    aft(boat,h,id,accent);
    mast(boat,id,accent,update);
    for(const s of sides){
      const point=new T.Vector3(...P(s,.345,.009,.026));
      drips.push(()=>boat.localToWorld(point.clone()));
      for(const u of [-.541,-.037,.427])fender(boat,P,s,u,phase+u*6.4+s,update);
    }
    boat.rotation.order='YXZ';
    update.push(t=>{
      const slide=.051*sin(t*.844+phase)+[-.017,.042,.071][id];
      boat.position.x=x+slide*cos(ry);
      boat.position.z=z-slide*sin(ry);
      boat.position.y=.035*sin(t*1.471+phase)+.017*cos(t*2.09+phase);
      boat.rotation.x=.015*sin(t*1.176+phase+.7);
      boat.rotation.z=.028*cos(t*1.389+phase);
      boat.rotation.y=ry+.008*sin(t*.764+phase+.21);
    });
    mooring(root,boat,P(-1,-.84,.112,-.093),moorings[pier],id*2,update);
    mooring(root,boat,P(-1,.43,.112,-.093),moorings[pier+1],id*2+1,update);
  });
}
