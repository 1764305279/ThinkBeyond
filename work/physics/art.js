// All coordinates are in the 800 x 450 Rust court.
function drawCourt(ctx, state, aim) {
  const { balls, rim, board, floor, bounds, pockets, pocket_radius: hole, radius: r } = state.court;
  let c = ctx;
  function tint(g, colors) {
    colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
    return g;
  }
  const fade = (a,b,...colors) => tint(c.createLinearGradient(0,a,0,b),colors);
  function box(x,y,w,h,color,round = 0) {
    c.fillStyle = color;
    if (!round) return c.fillRect(x,y,w,h);
    c.beginPath();
    c.roundRect(x,y,w,h,round);
    c.fill();
  }
  function oval(x,y,w,h,color) {
    c.fillStyle = color;
    c.beginPath();
    c.ellipse(x,y,w,h,0,0,Math.PI*2);
    c.fill();
  }
  function line(color,width,...points) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath();
    for (const point of points) c.lineTo(...point);
    c.stroke();
  }
  function club() {
    const [l,t,right,b] = bounds;
    box(0,0,800,450,"#151c26");
    box(3,7,794,436,fade(7,443,"#e7a366","#71382a","#472529","#a7603b","#512927"),26);
    for (let y=12;y<440;y+=4) box(26,y,748,1,"#34181229");
    box(11,15,778,420,"#d9a871",20);
    box(13,17,774,416,"#57332a",19);
    box(l-15,t-15,right-l+30,b-t+30,fade(t,b,"#31836b","#0f3833","#389479"),12);
    box(l,t,right-l,b-t,tint(c.createRadialGradient(380,183,10,400,225,407),
      ["#268669","#176550","#0b443d"]));
    box(l,t,right-l,9,fade(t,t+9,"#00182188","#00182100"));
    box(220,t,1,b-t,"#feefd542");
    for (const x of [130,220,310,490,580,670]) {
      for (const y of [23,427]) oval(x,y,4,2.5,"#f1c994");
    }
    for (const [x,y] of pockets) {
      oval(x,y,hole+5,hole+5,"#342528");
      oval(x,y,hole+3,hole+3,fade(y-hole,y+hole,"#eabc79","#472728","#e0a760"));
      oval(x,y,hole,hole,fade(y-hole,y+hole,"#030914","#131921"));
    }
  }
  function sunset() {
    box(0,0,800,450,fade(0,330,"#465184","#b87c99","#ffab7b","#ffdf9c"));
    oval(236,183,145,145,tint(c.createRadialGradient(236,183,38,236,183,145),["#ffd493bf","#ffd49300"]));
    oval(236,183,43,43,"#fff0bb");
    for (let i=1;i<22;i++) box(i*179%800-45,37+i*87%161,20+i*7%97,i%3+1,"#ffe5c54a",2);
    ["#ac7485","#715977","#404362"].forEach((tone,k) => {
      for (let x=-k*15;x<800;x+=30+k*6) {
        const y = Math.round(183+k*38+Math.sin(x*1.27)*26+Math.cos(x*.037)*31);
        box(x,y,32+k*6,333-y,tone);
        box(x+5,y-7,12,9,tone);
        if (x%4===0) box(x+11,y-23,1,22,tone);
        for (let j=y+8;j<314;j+=12) box(x+6+j%3*7,j,5,4,j%5 ? "#fff5d326" : "#ffd481aa");
      }
    });
    for (let x=-80;x<880;x+=18) {
      for (const d of [-1,1]) line("#151e3959",.8,[x,251],[x+d*65,329]);
    }
    for (let x=24;x<800;x+=104) box(x,245,4,85,"#232d47");
    box(0,249,800,4,"#232d47");
    box(0,317,800,15,"#20293e");
    box(0,332,800,118,fade(332,450,"#bf7664","#925869","#494056"));
    oval(478,397,115,40,"#ffdfb3");
    oval(478,397,111,37,"#9b5962");
    box(478,357,322,80,"#ffdfb3");
    box(481,360,319,74,"#c06551");
    for (let x=0;x<800;x+=53) line("#36183236",1,[x,332],[x*1.46-184,450]);
    for (let y=343;y<450;y+=17) box(0,y,800,1,"#ffc4972b");
    line("#ffe8b4c4",3,[28,450],[123,345],[800,345]);
    line("#ffe8b4c4",3,[104,450],[169,370]);
    const [left,right,h] = rim;
    const [bx,top,bottom] = board;
    oval(715,floor,79,7,"#38243c94");
    line("#18253a",16,[bx+7,110],[766,157],[766,floor]);
    line("#748196",3,[bx+7,113],[760,160],[760,floor]);
    line("#25334b",6,[bx,h],[766,230]);
    box(748,floor-91,36,91,fade(floor-91,floor,"#3d5770","#161f35"),6);
    box(752,floor-85,3,73,"#607488",2);
    box(bx,top,13,bottom-top,"#202d48",3);
    box(bx,top+4,6,bottom-top-8,"#fff4d8");
    box(bx,h-39,6,32,"#ef5936");
    line("#662b32",8,[right,h],[bx,h]);
    line("#ff7748",4,[right,h-2],[bx,h-2]);
    for (let i=0;i<=10;i++) {
      const x = left+(right-left)*i/10;
      const end = left+13+(right-left-26)*i/10;
      line("#fff4dfaf",1.6,[x,h],[end,h+52]);
      if (i<10) line("#fff4dfcf",1.3,[x,h],[end+8,h+26],[end,h+52]);
    }
    line("#fff4dfa8",2,[left+13,h+52],[right-13,h+52]);
    box(left-3,h-3,right-left+6,7,"#8a3025",3);
    box(left-3,h-3,right-left+6,4,"#ff6533",2);
  }
  const geometry = JSON.stringify([rim,board,floor,bounds,pockets,hole]);
  if (drawCourt.backdrop?.geometry !== geometry) {
    const image = document.createElement("canvas");
    image.width = 1600;
    image.height = 900;
    c = image.getContext("2d");
    c.scale(2,2);
    if (balls) club();
    else sunset();
    drawCourt.backdrop = { geometry, image };
    c = ctx;
  }
  c.save();
  c.drawImage(drawCourt.backdrop.image,0,0,800,450);
  c.lineCap = "round";
  if (aim?.points?.length && state.ready) {
    const start = balls ? balls[0] : state.court;
    c.setLineDash(balls ? [9,6] : [2,10]);
    line("#fff5d3",balls ? 2 : 4,[start.x,start.y],...aim.points);
    c.setLineDash([]);
  }
  const colors = ["#fff6df","#ffc532","#4785ff","#ed4639","#a470ec","#ff8836","#3bbd83","#ae2944","#202634"];
  (balls || [state.court]).forEach(({x,y,potted}, i) => {
    if (potted) return;
    oval(x+3,balls ? y+5 : floor,r*1.12,balls ? r : 4,"#0b0d2185");
    oval(x,y,r,r,balls ? colors[i>8 ? i-8 : i] : "#ff772b");
    c.save();
    c.clip();
    if (i > 8) {
      box(x-r,y-r,r*2,r*.52,"#f9f2d8");
      box(x-r,y+r*.48,r*2,r*.52,"#f9f2d8");
    }
    if (!balls) {
      c.strokeStyle = "#5b251e";
      c.lineWidth = 1.7;
      c.translate(x,y);
      c.rotate(x/35);
      for (const offset of [-1.45,1.45]) {
        c.beginPath();
        c.arc(offset*r,0,r,0,Math.PI*2);
        c.stroke();
      }
      line("#5b251e",1.7,[-r,0],[r,0]);
      line("#5b251e",1.7,[0,-r],[0,r]);
    } else if (i) {
      oval(x,y,6,6,"#fff9e9");
      c.fillStyle = "#1c2733";
      c.font = "bold 9px Arial";
      c.textAlign = "center";
      c.fillText(String(i),x,y+3);
    }
    c.restore();
    oval(x,y,r,r,tint(c.createRadialGradient(x-r*.35,y-r*.45,0,x,y,r),
      ["#ffffff66","#ffffff00","#00081900","#00081922","#0008199c"]));
    oval(x-r*.38,y-r*.57,2.4,1.5,"#ffffffc9");
  });
  c.restore();
}
