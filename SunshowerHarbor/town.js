import * as T from 'three';
import {group,mesh,mat,box,cyl,ball,rod,pipe,ring,paint,label,ink} from './kit.js';

// The buildings are drawn in local coordinates, with the open facade facing +Z.
const PI=Math.PI, cream=0xfff3d5, white=0xf6fcf7, pine=0x35636a, wood=0xbd7b47,
  trim=0x446078, iron=0x344957, steel=0x849ba3, teal=0x3c9799, yellow=0xffbd3e, red=0xe55834;
let seed=4401;
function r(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
const choose=a=>a[Math.floor(r()*a.length)];
function word(c,s,x,y,size,color,align='center'){
  c.textBaseline='middle';c.textAlign=align;c.font='bold '+size+'px "Yu Gothic","Microsoft YaHei",sans-serif';
  c.fillStyle=color;c.fillText(s,x,y);
}
function badge(c,x,y,S,color){
  c.save();c.translate(x,y);c.scale(S,S);c.lineWidth=.08;c.strokeStyle=c.fillStyle=color;
  c.beginPath();c.arc(0,0,.96,0,PI*2);c.stroke();
  c.beginPath();c.moveTo(-.78,-.32);c.quadraticCurveTo(.25,.52,.79,-.09);
  c.quadraticCurveTo(.2,-.67,-.78,.29);c.closePath();c.fill();
  c.fillStyle='ivory';c.beginPath();c.arc(.5,-.14,.067,0,PI*2);c.fill();
  c.beginPath();c.moveTo(-.67,.45);c.bezierCurveTo(-.31,.08,.18,.65,.69,.26);c.stroke();c.restore();
}
function board(type){
  const wide=type==='port'||type==='wait';
  return paint(wide?1024:512,wide?210:600,(c,w,h)=>{
    const color=type==='auction'?'#265552':type==='flag'?'#dc5030':'#fffcdf';
    c.fillStyle=color;c.fillRect(0,0,w,h);
    c.strokeStyle=wide?'#569993':'#dcbe8e'; c.lineWidth=7;c.strokeRect(8,8,w-16,h-16);
    if(wide){
      badge(c,115,105,80,type==='port'?'#248693':'#c9553d');
      word(c,type==='port'?'汐 音 港 漁 協':'汐 音 港 待 合 所',597,83,99,'#174a65');
      word(c,type==='port'?'S H I O N E     /     F I S H E R Y':'S H I O N E     /     F E R R Y',601,162,31,'#b26336');
    }else if(type==='flag'){
      badge(c,256,143,100,'#fffbe3'); word(c,'大漁',256,381,202,'#fffbe3');word(c,'し お ね',256,531,51,'#fffbe3');
    }else if(type==='poster'){
      c.fillStyle='#addeda';c.fillRect(19,19,474,454);c.fillStyle='#ff8652';
      c.beginPath();c.arc(370,202,73,0,PI*2);c.fill();
      for(let j=0;j<4;j++){
        c.fillStyle=['#75bdb3','#45989b','#13627d','#388eab'][j];c.beginPath();c.moveTo(19,448);
        for(let i=0;i<=474;i+=3)c.lineTo(i+19,282+j*39+Math.sin(i*.013+j*2)*(59-j*16));c.lineTo(493,473);c.lineTo(19,473);c.fill();
      }
      word(c,'海へ。',149,89,65,'#fffcea'); word(c,'汐音島 夏まつり',256,529,51,'#175275');
    }else{
      const price=type==='auction',fg=price?'#fff5c5':'#1e5480',accent=price?'#fba974':'#e56335';
      word(c,price?'本 日 の 競 り':'運 航 時 刻 表',256,72,50,fg);
      const rows=price?['真 鯛      ¥ 1,400','ア ジ        ¥ 520','イ カ        ¥ 960','サ バ        ¥ 760','カ ツ オ    ¥ 1,850']:['汐音島  →  本 島','07:15    08:00','10:30    11:20','14:10    15:30','17:25    18:10'];
      rows.forEach((s,i)=>{c.fillStyle=fg;c.fillRect(42,120+i*91,428,2);word(c,s,256,165+i*91,43,i===0||i===4?accent:fg);});
    }
    for(let i=0;i<1600;i++){c.fillStyle=i%2?'rgba(255,255,240,.27)':'rgba(55,64,51,.12)';c.fillRect(w*r(),h*r(),1+r()*6,1+r()*2);}
  });
}
function framed(p,type,x,y,z,w,h){
  box(p,x,y,z,w+.04,h+.04,.036,wood);return label(p,x,y,z+.021,w,h,board(type));
}
function makePane(p,x,y,z,w,h,glass){
  box(p,x,y,z,w,h,.013,glass);
  for(const t of [-1,1]){box(p,x+t*w/2,y,z,.038,h+.04,.05,trim);box(p,x,y+t*h/2,z,w,.038,.05,trim);}
  ink(p,[[x-w*.4,y+h*.29,z+.008],[x-w*.22,y+h*.43,z+.008]],white);
}
function triangle(p,width,h,z,color){
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute([-width/2,0,z,width/2,0,z,0,h,z],3));g.computeVertexNormals();
  return mesh(p,g,mat(color,{side:T.DoubleSide}));
}
function roof(p,width,depth,h,rise,color,dark,tile=false){
  const a=Math.atan2(rise,width/2),L=Math.hypot(rise,width/2);
  for(const s of [-1,1]){
    const half=group(p,s*width/4,h+rise*.5,0);half.rotation.z=-s*a;
    box(half,0,0,0,L,.074,depth,color);
    box(half,s*L*.5,-.039,0,.067,.112,depth+.04,dark);
    for(const j of [-1,1]){
      box(half,0,-.027,j*depth/2,L,.107,.059,dark);
      box(half,0,-.048,j*(depth/2+.031),L,.033,.009,cream);
    }
    const bays=Math.ceil(depth/(tile?.092:.26));
    for(let j=0;j<bays;j++){
      const z=(j+.5)*depth/bays-depth/2;
      box(half,0,.047,z,L+.011,tile?.024:.028,tile?.03:.018,tile?dark:0x81bbb9);
      if(!tile){
        const len=.08+r()*L*.32;
        box(half,s*(L/2-len*.5),.038,z-.045,len,.002,.034,choose([color,dark,0x97b9b5]));
        if(r()<.4)box(half,s*(L/2-.057),.04,z+.012,.11,.004,.013,0xb37451);
      }
    }
    if(tile)for(let i=1;i<L/.145;i++)box(half,s*(i*.145-L/2),.046,0,.013,.014,depth,dark);
  }
  box(p,0,h+rise+.023,0,.148,.106,depth+.09,dark);
  box(p,0,h+rise+.073,0,.089,.019,depth+.11,color);
}
function outdoor(p,x,y,z,scale=1){
  const unit=group(p,x,y,z); unit.scale.z=scale; p=unit;x=y=z=0;
  box(p,x,y,z,.74,.48,.34,0xe1e1ca);
  ball(p,x-.087,y,z+.17,.202,.201,.014,trim);
  for(let i=0;i<7;i++)ring(p,x-.087,y,z+.19,.026*i+.026,.006,cream,18,4);
  for(let i=0;i<3;i++)box(p,x+.242,y+i*.052,z+.171,.134,.021,.01,steel);
  box(p,x+.237,y-.124,z+.171,.097,.035,.01,teal);
  for(const s of [-1,1])box(p,x+s*.239,y-.272,z,.083,.066,.39,trim);
}
function lamp(p,x,y,z,len){
  rod(p,[x,y,z],[x,y-len,z],.012,iron);
  cyl(p,x,y-len,z,.041,.176,.089,pine);
  ball(p,x,y-len-.055,z,.095,.062,.095,mat(0xfff2b7,{emissive:0xffdb8b,emissiveIntensity:.72}));
}
function crate(p,x,y,z,c){
  const k=group(p,x,y,z);
  box(k,0,.089,0,.555,.174,.363,c);
  box(k,0,.17,0,.499,.024,.31,c===white?0xadc8c8:0x275767);
  for(const j of [-1,1]){
    box(k,0,.17,j*.174,.575,.052,.035,c);
    box(k,j*.269,.17,0,.035,.052,.345,c);
    box(k,0,.106,j*.183,.134,.033,.005,trim);
    for(const a of [-1,1])box(k,a*.227,.077,.182,.021,.132,.014,c);
  }
  return k;
}
function beam(p,x,y,z,amp,update){
  const light=paint(128,512,(c,w,h)=>{
    const g=c.createLinearGradient(0,0,w,0);
    for (const [t,a] of [[0,0],[.23,.25],[.38,.76],[.45,.3],[.51,.6],[.91,.21],[1,0]])g.addColorStop(t,'rgba(255,232,145,'+a+')');
    c.fillStyle=g;c.fillRect(0,0,w,h);
    const v=c.createLinearGradient(0,0,0,h);
    v.addColorStop(0,'#fff');v.addColorStop(1,'#ffffff00');c.globalCompositeOperation='destination-in';c.fillStyle=v;c.fillRect(0,0,w,h);
  });
  const m=new T.MeshBasicMaterial({map:light,side:T.DoubleSide,transparent:true,depthWrite:false,blending:T.AdditiveBlending});
  const b=mesh(p,new T.PlaneGeometry(amp,2.342),m,x,y,z);b.rotation.order='YXZ';b.rotation.y=.5;b.rotation.z=.74;
  b.castShadow=false;b.receiveShadow=false;b.userData.live=true;
  update.push(t=>m.opacity=.19+.067*Math.sin(t*.8+x*1.7));
}
function warehouse(root,glass,update){
  const p=group(root,-7.955,.93,-2.165,PI/2);p.name='汐音港漁協';
  const w=4.42,d=3.24,H=2.37;
  box(p,0,.046,0,w,.092,d,0x91aeb4);
  box(p,0,1.21,-1.58,w,2.34,.092,0xd1ded6);
  box(p,0,.43,-1.523,w,.74,.04,pine);
  box(p,0,2.336,0,4.276,.041,3.178,0xf3e8c9);
  // Corrugated siding, clerestory and patched paint on the inland facade.
  const rear=group(p,0,0,-1.639,PI);
  box(rear,0,.427,0,w,.751,.027,teal);
  for(let j=0;j<37;j++){
    const x=-2.111+j*.117;
    box(rear,x,1.554,.009,.019,1.543,.022,0xb2c4bd);
    box(rear,x,.438,.016,.019,.727,.022,0x448786);
    if(j%5===2)box(rear,x,1.05,.022,.011,.497,.011,0xb77b53);
  }
  for(const x of [-1.27,0,1.27]){
    makePane(rear,x,1.839,.041,1.146,.585,0x669aad);
    box(rear,x,1.798,.076,.029,.673,.037,cream);
    box(rear,x,2.201,.099,1.241,.064,.198,trim).rotation.x=.138;
  }
  label(rear,.196,.988,.067,.451,.537,board('poster'));
  for(const s of [-1,1]){
    const g=group(p,s*2.161,0,0,s*PI/2);
    box(g,0,.6,0,d,1.18,.094,cream);box(g,0,.32,.041,d,.46,.039,teal);
    box(g,0,2.202,0,d,.378,.091,cream);
    for(let j=-1;j<=1;j++)makePane(g,j*.932,1.595,0,.932,.84,glass);
    for(let j of [-1,1])box(g,j*1.515,1.57,0,.231,1.214,.093,cream);
    box(g,0,1.162,0,d,.05,.194,pine);
    for(let i=0;i<19;i++)box(g,i*.17-1.52,.8,.051,.016,.69,.021,0xdcdcc9);
    for(const j of [-1,1])box(g,j*1.572,1.21,.054,.08,2.404,.103,trim);
    box(g,0,2.355,.178,3.674,.084,.097,steel);
    pipe(g,[[-1.405,2.354,.18],[-1.405,2.247,.18],[-1.405,2.05,.094],[-1.405,.15,.094],[-1.405,.064,.188]],.04,steel);
    if(s<0){
      outdoor(g,.8,.352,.156,.574);
      box(g,.243,.832,.121,.255,.307,.13,steel);
      ball(g,.243,.845,.188,.081,.081,.029,iron);
      pipe(g,[[.241,.952,.081],[.242,1.057,.081],[.46,1.07,.085],[.63,.584,.115]],.014,iron);
      label(g,-.831,.801,.067,.496,.6,board('poster'));
    }
    triangle(p,w,.845,s*1.594,cream).position.y=H;
    box(p,s*1.907,1.22,1.566,.608,2.34,.11,cream);
    box(p,s*1.907,.343,1.611,.608,.523,.08,teal);
    for(let i=0;i<6;i++)box(p,s*(1.633+i*.1),1.293,1.628,.021,1.375,.021,0xe3e0c5);
    box(p,s*1.59,1.01,1.645,.092,1.995,.104,trim);
    for(let j=0;j<5;j++)box(p,s*1.59,.19+j*.145,1.698,.092,.07,.008,j%2?iron:yellow);
    box(p,s*1.59,.06,1.645,.175,.119,.166,steel);
    for(let j=0;j<5;j++)box(p,s*1.953,.65+j*.173,1.651,.293,.016,.012,j%2?0xb89777:0xd9d6bb);
    makePane(p,s*.791,2.167,1.576,1.538,.306,glass);
    for(let i of [-1,1])box(p,s*.791+i*.29,2.164,1.583,.029,.308,.046,pine);
    box(p,s*1.934,2.213,1.643,.48,.36,.087,cream);
  }
  roof(p,4.787,3.662,2.354,.893,0x489298,0x326878);
  // Roof skylights on the southern slope.
  const sky=group(p,-1.191,2.872,0);sky.rotation.z=Math.atan2(.893,2.405);
  for(const z of [-.916,.62]){
    box(sky,0,.02,z,.708,.074,.94,trim);
    box(sky,0,.059,z,.628,.036,.863,0xbbe6e0);
    for(const j of [-1,1])box(sky,0,.087,z+j*.159,.681,.027,.039,white);
    box(sky,.19,.088,z,.042,.014,.863,white);
  }
  framed(p,'port',0,2.604,1.649,2.214,.443);
  label(p,-1.923,1.57,1.652,.497,.588,board('flag'));
  label(p,1.921,1.21,1.653,.395,.477,board('poster'));
  box(p,0,1.962,1.641,3.41,.119,.249,trim);
  for(let i=0;i<9;i++)box(p,0,1.562+i*.046,1.59,3.164,.043,.056,i%2?0xb8caca:0xcbd5cf);
  box(p,0,1.54,1.594,3.166,.04,.093,steel);
  for(const x of [-1.07,1.07]){
    lamp(p,x,2.39,.36,.442);
    box(p,x,2.357,0,.065,.111,3.118,wood);
    beam(p,x-.288,1.2,.825,.673,update);
  }
  // Auction floor, refrigerator, analog scale and rubber boots.
  framed(p,'auction',.04,1.364,-1.49,1.115,1.226);
  for(const x of [-1.821,-.691,.691,1.821])box(p,x,1.197,-1.492,.071,2.26,.079,wood);
  box(p,1.37,.435,-1.079,1.144,.696,.775,white);
  for(const s of [-1,1]){
    box(p,1.37+s*.286,.812,-1.079,.567,.066,.807,0xd2e4df);
    box(p,1.37+s*.286,.774,-.679,.209,.056,.045,trim);
  }
  for(let i=0;i<6;i++)box(p,1.725,.179+i*.028,-.685,.261,.01,.023,steel);
  box(p,1.381,1.881,-1.429,1.154,.073,.102,wood);
  for(let i=0;i<4;i++){
    const x=.99+i*.237,c=i<2?yellow:pine;
    rod(p,[x,1.91,-1.45],[x,1.744,-1.29],.013,iron);
    cyl(p,x,1.55,-1.29,.091,.074,.403,c);
    cyl(p,x,1.74,-1.29,.099,.099,.043,trim);
    box(p,x,1.345,-1.233,.155,.12,.298,c);
    box(p,x,1.282,-1.233,.164,.031,.317,iron);
  }
  const sc=group(p,.724,.093,.695,-.225);
  box(sc,0,.039,0,.52,.077,.488,trim);box(sc,0,.096,0,.446,.05,.411,white);
  box(sc,0,.337,-.183,.161,.599,.088,teal);
  ball(sc,0,.664,-.162,.253,.253,.085,teal);
  ball(sc,0,.664,-.1,.213,.213,.039,cream);
  for(let i=0;i<17;i++){
    const a=(i-8)*.29;
    rod(sc,[.16*Math.sin(a),.664+.16*Math.cos(a),-.062],[.191*Math.sin(a),.664+.191*Math.cos(a),-.062],.006,iron,4);
  }
  rod(sc,[0,.664,-.05],[-.127,.755,-.05],.012,red);
  for(const [x,z,n] of [[-1.7,-1.15,6],[-1.73,-.69,4],[-1.095,-1.17,5],[-1.68,.389,3],[-1.06,.78,3],[-1.694,.877,5],[1.72,.267,4],[1.709,.731,2]]){
    for(let i=0;i<n;i++)crate(p,x,.092+i*.197,z,i%3===1?0x4399bd:white).rotation.y=r()*.145-.07;
  }
  const k=crate(p,-.493,.092,-.06,0x227a92);
  for(let i=0;i<4;i++){
    const c=i%2?0x778da2:0x9dc4c7;
    ball(k,0,.216,i*.075-.116,.184,.038,.044,c);
    ball(k,.133,.241,i*.075-.116,.014,.011,.012,iron,6);
  }
  for(let i=0;i<20;i++){
    const a=r()*PI*2,b=.22+r()*.37;
    const ice=box(p,-.49+b*Math.cos(a),.128,b*Math.sin(a),.069,.061,.054,i%2?white:0xacdae1);
    ice.rotation.set(r(),r(),r());
  }
  for(const [x,z,w,d] of [[.03,.83,.399,.241],[-.591,-.06,.611,.337],[1.13,-.169,.574,.269]]){
    ball(p,x,.095,z,w,.003,d,0xb1d6d9,12);
    for(let j=0;j<5;j++)box(p,x+r()*w*.79-w*.39,.1,z+r()*d*.84-d*.42,r()*.173,.002,.013,white);
  }
  const glow=new T.MeshBasicMaterial({color:0xddfff3,transparent:true,opacity:.32,depthWrite:false,blending:T.AdditiveBlending});
  for(let j=0;j<7;j++){
    const b=ball(p,0,2.304,-1.1+j*.31,.171+r()*.374,.014,.074,glow,8);b.userData.live=true;b.castShadow=false;
    update.push(t=>{b.position.x=.84*Math.sin(t*.58+j);b.scale.z=.05+.04*Math.cos(.97*t+j);});
  }
}
function bench(p,x,z,angle){
  const b=group(p,x,.073,z,angle);
  for(let j=0;j<4;j++){
    box(b,0,.312,-.132+j*.087,1.422,.048,.081,j%2?0xcf8c4a:0xe6ac67);
    if(j<3)box(b,0,.442+j*.092,-.159-j*.016,1.397,.081,.032,j===1?0xcf8c4a:0xe6aa64);
  }
  for(const t of [-1,1]){
    const x=t*.549;
    rod(b,[x,.277,-.123],[x,.688,-.226],.026,pine);
    box(b,x,.269,0,.066,.047,.393,pine);
    for(const j of [-1,1])rod(b,[x,0,j*.164],[x,.32,j*.116],.024,pine);
    for(let j=0;j<3;j++)ball(b,x,.443+j*.092,-.142-j*.016,.011,.011,.008,iron,6);
  }
}
function radio(p,x,y,z){
  const b=group(p,x,y,z,-.273);
  box(b,0,.123,0,.375,.246,.175,0x8d5436);
  box(b,0,.123,.093,.342,.198,.017,0xf6d49d);
  for(let i=0;i<8;i++)box(b,-.067,.047+i*.021,.106,.171,.011,.007,iron);
  for(let i=0;i<2;i++)ball(b,.103,.064+i*.063,.113,.028,.028,.024,trim);
  box(b,.107,.187,.107,.099,.027,.011,teal);
  box(b,.083,.187,.114,.006,.023,.003,red);
  rod(b,[-.121,.223,0],[-.214,.552,0],.006,steel);
  for(let i=0;i<5;i++)box(b,-.119+i*.035,.249,.036,.029,.021,.056,i===4?red:cream);
  pipe(b,[[-.127,.247,0],[-.121,.311,0],[.123,.311,0],[.127,.247,0]],.012,wood);
}
function kettle(p,x,y,z){
  const b=group(p,x,y,z,.296);
  cyl(b,0,.159,0,.089,.124,.268,cream,16);cyl(b,0,.032,0,.13,.123,.061,iron);
  cyl(b,0,.301,0,.088,.093,.029,red,16);
  cyl(b,0,.311,0,.023,.026,.047,trim);
  pipe(b,[[.08,.259,0],[.176,.231,0],[.172,.117,0],[.078,.093,0]],.016,red);
  const spout=cyl(b,-.117,.219,0,.037,.059,.134,cream);spout.rotation.z=.911;
  for(const t of [-1,1]){
    const x=t*.085;
    cyl(b,x,.044,.226,.043,.037,.089,white);
    cyl(b,x,.091,.226,.045,.045,.008,trim);
    ring(b,x+.043,.051,.227,.025,.007,cream,10);
  }
}
function pothos(p,x,y,z){
  const b=group(p,x,y,z);
  cyl(b,0,.145,0,.158,.107,.29,0xcd7957);
  cyl(b,0,.272,0,.179,.181,.077,0xef9468);
  cyl(b,0,.314,0,.156,.156,.009,0x765a46);
  for(let i=0;i<11;i++){
    const a=i*2.394,h=.39+r()*.35,span=.194+r()*.1;
    const dx=span*Math.cos(a),dz=span*Math.sin(a);
    const drop=i%3===0?.21:.05;
    pipe(b,[[0,.311,0],[dx*.3,h,dz*.3],[dx,h-drop,dz]],.008,0x698942,7,5);
    for(let j=0;j<2;j++){
      const leaf=ball(b,dx*(j?.94:.62),h-(j?drop:.006),dz*(j?.94:.62),.104,.022,.061,choose([0x79a948,0x91bc44,0xc3d848,0x40876a]),7);
      leaf.rotation.set(j?-.13:.33,-a,j?-.9:.24,'YXZ');
    }
  }
}
function clockface(p,x,y,z){
  const b=group(p,x,y,z);b.rotation.z=-.13;
  const tex=paint(256,256,(c)=>{
    c.fillStyle='#213f57';c.beginPath();c.arc(128,128,127,0,2*PI);c.fill();
    c.fillStyle='#fffbde';c.beginPath();c.arc(128,128,113,0,2*PI);c.fill();
    for(let i=1;i<=12;i++)word(c,String(i),128+89*Math.sin(i*PI/6),128-89*Math.cos(i*PI/6),24,'#173750');
    c.fillStyle='#275679';c.fillRect(123,94,10,38);
    c.save();c.translate(128,128);c.rotate(1.775);c.fillRect(-5,-59,10,63);c.restore();
    c.save();c.translate(128,128);c.rotate(4.13);c.fillStyle='#da5640';c.fillRect(-2,-70,4,82);c.restore();
    c.fillStyle='#da5640';c.beginPath();c.arc(128,128,7,0,2*PI);c.fill();
  });
  const clock=cyl(b,0,0,-.042,.222,.222,.08,iron,24);clock.rotation.x=PI/2;
  label(b,0,0,.001,.455,.455,tex);
}
function waiting(root,glass,update){
  const p=group(root,-7.909,.93,2.233,PI/2);
  p.name='汐音港待合所';
  const W=2.994,D=3.154,H=1.827;
  box(p,0,.049,0,W,.098,D,0xc6bfae);
  for(let i=0;i<13;i++)box(p,i*.229-1.375,.098,0,.22,.014,3.099,i%2?0xe3c898:0xe9cf9f);
  box(p,0,.946,-1.546,W,H,.075,cream);
  box(p,1.46,.946,0,.073,H,D,cream);
  for(let i=0;i<10;i++){
    box(p,0,.398+i*.146,-1.591,2.92,.135,.033,i%3?0xf9efcf:0xe6dfc2);
    box(p,1.506,.398+i*.146,0,.039,.135,3.138,i%3?0xf9efcf:0xe6dfc2);
  }
  // Facing the sea and the square are separate floor-to-ceiling window frames.
  for(let side=0;side<2;side++){
    const wall=side?group(p,-1.46,0,0,-PI/2):group(p,0,0,1.546);
    const width=side?D:W;
    box(wall,0,.137,0,width,.206,.076,pine);
    box(wall,0,1.719,0,width,.217,.076,cream);
    box(wall,0,1.623,.046,width,.058,.063,teal);
    box(wall,0,1.356,0,width,.04,.069,teal);
    for(let i=0;i<4;i++){
      const x=width*(i-1.5)/4;
      if(!side && i===2){
        const slider=group(wall,width*.222,0,.074);
        makePane(slider,x,.919,0,width*.25,1.378,glass);
        box(slider,x,.181,0,width*.25,.153,.032,pine);
        box(slider,x-.267,.792,.023,.022,.207,.038,cream);
      }else{
        makePane(wall,x,.919,0,width*.25,1.378,glass);
        if(i%2===0)box(wall,x,.778,.018,width*.25,.049,.014,0xcfece4);
      }
    }
    for(const s of [-1,1])box(wall,s*(width/2-.058),.939,0,.097,1.807,.117,pine);
  }
  box(p,0,1.857,0,3.049,.069,D,0xece1be);
  const top=group(p,0,0,0,PI/2);
  for(const s of [-1,1]){
    triangle(top,D,.744,s*1.445,cream).position.y=H;
    box(top,0,1.863,s*1.472,D,.081,.09,pine);
    for(let j=0;j<5;j++)box(top,0,1.968+j*.073,s*1.481,.687,.042,.053,0xa68a62);
  }
  roof(top,3.573,3.309,1.827,.798,0x6085a4,0x435d78,true);
  box(p,0,1.603,1.651,3.282,.078,.396,teal);
  box(p,0,1.587,1.865,3.297,.086,.048,pine);
  for(const x of [-1.329,1.329])rod(p,[x,1.327,1.581],[x,1.568,1.81],.021,pine);
  framed(p,'wait',-.097,1.805,1.848,1.715,.344);
  for(let j=0;j<4;j++){
    const x=-1.254+j*.266;
    const flag=box(p,x,1.403,1.839,.248,.31,.015,j===3?0xdda34f:0x2d6b8c);flag.rotation.x=.034+j*.023;
    if(j<3)label(p,x,1.397,1.858,.232,.267,paint(128,144,c=>{word(c,['き','っ','ぷ'][j],63,72,88,'#fdfad2');}));
  }
  const south=group(p,-1.538,0,0,-PI/2);
  label(south,-1.046,.901,.056,.437,.525,board('poster'));
  pipe(south,[[-1.489,1.786,.137],[-1.479,1.551,.097],[-1.471,.125,.114],[-1.32,.048,.119]],.034,steel);
  frameDetails(p);
  bench(p,-.524,-1.089,0);bench(p,1.054,.213,-PI/2);
  framed(p,'timetable',-.655,1.164,-1.46,.839,1.026);
  clockface(p,.278,1.422,-1.384);
  const side=group(p,1.391,0,.428,-PI/2);
  label(side,.181,1.21,.029,.676,.802,board('poster'));
  box(p,.893,.603,-1.12,.939,.049,.594,wood);
  for(let j of [-1,1])box(p,.893+j*.401,.327,-1.12,.063,.563,.565,wood);
  box(p,.893,.207,-1.12,.939,.042,.594,wood);
  for(let j=0;j<5;j++)box(p,.656,.249+j*.057,-1.148,.337,.051,.34,choose([white,teal,red,cream])).rotation.y=r()*.263;
  radio(p,.677,.631,-1.121);kettle(p,1.141,.634,-1.183);
  pothos(p,-1.113,.113,1.11);
  for(const z of [-.836,.651])lamp(p,.01,1.81,z,.21);
  beam(p,-.566,1.088,.411,.545,update);
  const stripes=[];
  for(let j=0;j<6;j++){
    const glint=box(p,.081,1.813,.396+j*.157,.554,.006,.028,0xfffcdb);
    glint.userData.live=true;glint.castShadow=false;stripes.push(glint);
  }
  update.push(t=>stripes.forEach((o,i)=>{o.position.x=Math.sin(t*.65+i*2.5)*.79;o.scale.x=.59+.37*Math.sin(t*.7+i);}));
}
function frameDetails(p){
  const wall=group(p,0,0,-1.606,PI);
  outdoor(wall,-.838,.36,.171,.81);
  for(let j of [-1,1]){
    makePane(wall,j*.41,1.216,.049,.8,.619,0x78a7ba);
    box(wall,j*.41,1.226,.076,.033,.61,.036,wood);
  }
  box(wall,0,1.592,.15,1.885,.049,.303,teal);
  box(wall,.954,.76,.081,.327,.402,.159,steel);
  pipe(wall,[[1.052,.604,.136],[1.072,.304,.141],[1.294,.146,.122],[1.312,.053,.114]],.017,trim);
}
function home(p,x,y,z,w,d,h,angle,style){
  const b=group(p,x,y,z,angle);
  const tile=[0x496882,0x908170,0x54818e][style],edge=[0x3e5068,0x77544b,0x345d76][style],
    timber=style===2?0x875345:0x7f6752,wall=[0xfff6d9,0xffe5bf,0xf7f0d3][style],win=0x467384;
  box(b,0,.06,0,w+.091,.12,d+.044,steel);
  box(b,0,h*.5+.069,0,w,h-.107,d,wall);
  for(const s of [-1,1]){
    triangle(b,w,.467,s*d/2,wall).position.y=h;
    for(const j of [-1,1])box(b,s*w*.49,h*.503,j*d*.495,.055,h,.055,timber);
    box(b,0,h,s*d*.511,w,.059,.051,timber);
    box(b,0,.266,s*d*.507,w,.28,.051,timber);
    for(let j=0;j<3;j++)box(b,0,h+.061+j*.061,s*(d/2+.007),.202,.024,.024,timber);
    const side=group(b,s*(w*.5+.007),0,0,s*PI/2);
    box(side,0,.268,0,d,.303,.029,timber);
    for(const j of [-1,1]){
      box(side,j*d*.214,h*.674,.007,d*.34,h*.363,.032,win);
      for(let t of [-1,1])box(side,j*d*.214,h*.674+t*h*.181,.031,d*.356,.037,.042,timber);
      box(side,j*d*.214,h*.674,.024,.024,h*.355,.023,cream);
    }
    box(side,0,h*.894,.067,d-.114,.046,.163,tile);
  }
  const back=group(b,0,0,-d/2-.035,PI);
  box(back,0,h*.66,.002,w*.711,h*.399,.031,win);
  for(let i=-3;i<=3;i++)box(back,i*w*.119,h*.66,.022,.027,h*.423,.029,timber);
  box(back,0,h*.894,.037,w*.828,.051,.11,edge);
  box(back,0,h*.641,.021,w*.719,.021,.029,cream);
  const face=d/2+.027;
  box(b,-w*.322,.462,face,w*.261,.747,.053,timber);
  for(let j=0;j<4;j++)box(b,-w*.406+j*w*.055,.545,face+.029,w*.042,.453,.014,j%2?0xefbb7d:0xd6ac74);
  box(b,-w*.321,.147,face+.071,w*.29,.071,.193,steel);
  box(b,w*.135,.629,face,w*.487,.467,.031,win);
  for(let j=0;j<5;j++)box(b,(j*.122-.109)*w,.629,face+.026,.022,.478,.012,timber);
  box(b,w*.135,.656,face+.026,w*.485,.023,.013,cream);
  box(b,w*.135,.411,face+.026,w*.505,.039,.068,timber);
  box(b,-.038,.903,face+.034,w*.91,.059,.243,edge).rotation.x=.14;
  if(style===0){
    box(b,.002,1.183,face,w*.718,.372,.031,win);
    for(let j=0;j<8;j++)box(b,(j*.102-.357)*w,1.185,face+.026,.019,.374,.019,cream);
    box(b,0,1.02,face+.113,w*.8,.053,.245,timber);
    for(let j=0;j<11;j++)box(b,(j*.079-.395)*w,1.134,face+.22,.022,.214,.024,timber);
    box(b,0,1.241,face+.219,w*.786,.025,.024,timber);
    for(let i=0;i<3;i++)box(b,-.419+i*.226,1.155,face+.239,.211,.233,.024,[cream,0xed9e66,0xa5d2da][i]);
    rod(b,[.293,h+.163,-.191],[.293,h+.991,-.191],.013,trim);
    rod(b,[-.012,h+.948,-.203],[.597,h+.948,-.203],.012,iron);
    for(let j=0;j<6;j++)rod(b,[.047+j*.097,h+.948,-.367],[.047+j*.097,h+.948,-.018],.009,trim,5);
  }
  if(style===2){
    const awning=group(b,0,.883,face+.144);awning.rotation.x=.263;
    for(let j=0;j<9;j++){
      const x=(j-4)*w*.097,c=j%2?cream:0xd96345;
      box(awning,x,0,0,w*.098,.021,.268,c);
      box(awning,x,-.045,.137,w*.098,.103,.024,c);
    }
  }
  roof(b,w+.302,d+.293,h-.008,.533,tile,edge,true);
}
// Stacked masonry, chamfered landings and stepped paths through the canopy.
function terrace(p,w,d,h,y,cut){
  const path=new T.Shape();
  path.moveTo(0,0);path.lineTo(w,0);path.lineTo(w,-d+cut);path.lineTo(w-cut,-d);path.lineTo(0,-d);path.closePath();
  const base=mesh(p,new T.ExtrudeGeometry(path,{depth:h,bevelEnabled:false}),0x728075,0,y,0);
  base.rotation.x=-PI/2;
  const lawn=mesh(p,new T.ShapeGeometry(path),0x9cbd62,0,y+h+.003,0);
  lawn.rotation.x=-PI/2;
  // Rough stone facing continues around the two exposed cut edges.
  for (const [x,z,span,angle] of [[0,0,d,-PI/2],[w,0,w,PI]]) {
    const retaining=group(p,x,0,z,angle);
    const courses=Math.round(h/.291);
    for(let i=0;i<courses;i++){
      const n=Math.ceil(span/.619)+(i%2);
      for(let j=0;j<n;j++){
        const gray=[0x91a19b,0x94a490,0x849690,0x8d9b86][(i*2+j*3)%4];
        box(retaining,(j+.5)*span/n,y+(i+.5)*h/courses,.006,span/n-.014,h/courses-.015,.014,gray);
      }
    }
    box(retaining,span/2,y+h,.001,span,.057,.033,0xbac1a5);
  }
  const m=Math.round(h/.284);
  for(const [x,z,L,a] of [[0,d,w-cut,0],[w,d-cut,d-cut,PI/2],[w-cut,d,cut*Math.SQRT2,PI/4]]){
    const side=group(p,x,0,z,a);
    for(let i=0;i<m;i++){
      const count=Math.ceil(L/.548);
      for(let j=0;j<count;j++){
        const b=L/count;
        const c=choose([0x8b9588,0x9ba092,0x79908b,0x879582,0x9da393]);
        box(side,(j+.5)*b,y+h*(i+.5)/m,.013,b-.017,h/m-.018,.057+r()*.039,c);
      }
    }
    box(side,L/2,y+h,.028,L,.065,.127,0x9eab8d);
  }
}
function steps(p,x,y,z,h,L){
  const n=10;
  for(let j=0;j<n;j++){
    box(p,x,y+h*.5*(j+1)/n,z-L*(j+.5)/n,.637,h*(j+1)/n,L/n+.004,0xbcc6bd);
    box(p,x,y+h*(j+1)/n,z-L*j/n,.631,.019,.037,0xe3dfcc);
  }
  for(const side of [-1,1]){
    const a=x+side*.322;
    for(let j=0;j<=4;j++)rod(p,[a,y+h*j/4,z-L*j/4],[a,y+h*j/4+.464,z-L*j/4],.017,pine);
    rod(p,[a,y+.464,z+.027],[a,y+h+.464,z-L-.027],.024,cream);
  }
}
const crown=new T.DodecahedronGeometry(1);
function bush(p,x,y,z,radius,c,h=radius*.91){
  if(p.name==='汐音坂'){x=Math.max(x,radius+.011);z=Math.max(z,radius+.011);y=Math.max(h*.82,y);}
  const b=mesh(p,crown,c,x,y,z);
  b.scale.set(radius,h,radius*(.86+.2*r()));b.rotation.set(.24*r(),6*r(),.22*r());return b;
}
function tree(p,x,y,z,size,evergreen=false){
  const b=group(p,x,y,z,PI*r());b.scale.setScalar(size);
  cyl(b,0,.511,0,.047,.096,1.031,0x6c5b44,7);
  if(evergreen){
    const t=r()>.5?[0x226665,0x318068,0x57a263]:[0x347068,0x438463,0x82b454];
    for(let j=0;j<3;j++)cyl(b,0,.989+j*.319,0,.014,.454-j*.077,.973,t[j],8);
  }else{
    const tint=r()>.52?[0x3c8259,0x65a750,0xb3cf54]:[0x337765,0x56985a,0x83ba48];
    bush(b,0,1.032,0,.536,tint[0]);
    for(let j=0;j<7;j++){
      const dx=Math.sin(j*2.395)*.331,dz=Math.cos(j*2.395)*.328,h=.931+r()*.291;
      rod(b,[0,.446,0],[dx,h,dz],.032,0x725e47,5);
      bush(b,dx,h,dz,.266+r()*.106,tint[j%2]);
      if(j%2)bush(b,dx,h+.204,dz,.235,tint[2]);
    }
    bush(b,.071,1.394,.017,.331,tint[1]);
    bush(b,-.051,1.534,.017,.249,tint[2]);
  }
}
function hillside(root){
  const p=group(root,-9.941,.93,-9.94);p.name='汐音坂';
  terrace(p,4.296,3.917,1.254,0,1.004);
  terrace(p,4.024,2.186,.777,1.254,.31);
  terrace(p,1.937,2.186,.704,2.031,.376);
  // Two flights turn between a shuttered house, a corner shop and a garden.
  steps(p,2.446,0,4.946,1.254,1.044);
  steps(p,2.446,1.256,3.439,.779,1.299);
  box(p,2.446,1.296,3.685,.625,.041,.561,0xc8c7ad);
  box(p,2.446,2.063,1.419,.638,.058,1.449,0xc8c7ad);
  // Short stone stair against the garden wall.
  for(let j=0;j<6;j++)box(p,2.017,2.032+.058*(j+1),1.904-j*.138,.288,.116*(j+1),.151,0xacb1a3);
  box(p,1.973,2.69,1.028,.38,.113,.297,0xc1c5b7);
  home(p,1.006,2.753,1.037,1.625,1.303,1.528,0,0);
  home(p,3.425,2.061,1.034,1.489,1.005,1.117,PI/2,1);
  home(p,1.098,1.288,3.203,1.612,1.046,1.157,.013,2);
  for(let j=0;j<9;j++)box(p,.287+j*.192,1.29,3.797,.174,.028,.22,0xddd3b8);
  for(let j=0;j<6;j++){
    box(p,3.681,1.461,2.337+.182*j,.067,.422,.037,cream);
    if(j<5)box(p,3.681,1.583,2.424+.182*j,.047,.052,.199,cream);
  }
  for(const [x,y,z,s,e] of [
    [.37,2.75,.39,.621,true],[2.312,2.04,.527,.963,true],[2.72,2.04,.462,.822,true],
    [.41,1.29,2.603,.628],[1.791,1.29,2.575,.601,true],[3.273,1.296,2.639,.904],
    [3.414,1.294,3.212,.644],[4.531,.036,.745,.743,true],[4.544,.015,1.424,.574],
    [4.245,.019,2.048,.737],[4.25,.031,2.783,.719,true],[4.102,.029,3.652,.897],
    [.619,.02,4.475,.703],[1.918,.024,4.428,.52,true]
  ])tree(p,x,y,z,s,e);
  for(const [x,y,z] of [[.561,1.287,3.877],[1.805,1.293,3.833],[1.795,2.79,1.844],[.433,2.77,1.79],
    [3.382,2.08,1.942],[3.949,2.082,1.84],[4.509,.07,.351],[4.531,.065,1.762],
    [4.36,.09,2.747],[4.177,.049,3.655],[3.878,.058,4.243],[3.283,.053,4.57],[2.991,.051,4.122],
    [.552,.047,4.404],[1.284,.08,4.443],[1.858,.077,4.385]]){
    const colors=[0x377b57,0x70a84d,0xabc94d,0x659741];
    for(let i=0;i<7;i++){
      const a=i*2.399,dx=Math.sin(a)*.186,dz=Math.cos(a)*.191;
      const R=.101+r()*.169;
      bush(p,x+dx,y+.119,z+dz,R,choose(colors),R*1.127);
      if(i%3===0)bush(p,x+dx,y+.131+R,z+dz,.057,choose([0xffeda8,0xffb045,0xf98769,0xffefe0]));
    }
  }
  for(let j=0;j<33;j++){
    const a=.286+j*.115;
    for(const side of [false,true]){
      const x=side?4.285:Math.min(a,3.31),z=side?Math.min(a,2.968):3.927;
      const k=.118+r()*.172;
      if(!side&&Math.abs(x-2.446)<.374)continue;
      bush(p,x,k*.771,z,k,choose([0x788670,0x9ea39a,0x598061]),k*1.367);
      if(j%3===0)bush(p,x,1.18,z,.153,0x719544,.258);
    }
  }
}
export function town(root,update){
  seed=4401;
  const glass=mat(0x8fe1ec,{transparent:true,opacity:.137,depthWrite:false});
  warehouse(root,glass,update);
  waiting(root,glass,update);
  hillside(root);
}
