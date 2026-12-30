// Render the board supplied by Rust at 960 × 540. Nothing here advances a game.
function arcadeArt(x,board,cfg,sprite){
  function shape(fill,stroke,width=2){
    if(fill){x.fillStyle=fill;x.fill()}
    if(stroke){x.lineWidth=width;x.strokeStyle=stroke;x.stroke()}
  }
  function box(a,b,w,h,r,fill,stroke,width){
    x.beginPath();x.roundRect(a,b,w,h,r);shape(fill,stroke,width)
  }
  function oval(a,b,w,h,fill,stroke,width){
    x.beginPath();x.ellipse(a,b,w,h,0,0,Math.PI*2);shape(fill,stroke,width)
  }
  function path(d,fill,stroke,width=2){
    const p=new Path2D(d)
    if(fill){x.fillStyle=fill;x.fill(p)}
    if(stroke){x.lineWidth=width;x.strokeStyle=stroke;x.stroke(p)}
  }
  function gradient(y,h,...colors){
    const g=x.createLinearGradient(0,y,0,y+h)
    colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color))
    return g
  }
  function local(a,b,fn){
    x.save();x.translate(a,b);fn();x.restore()
  }
  function sparkle(a,b,size,color='#fffbca'){
    local(a,b,()=>{
      x.scale(size/10,size/10)
      path('M0-12Q1-1 10 0Q1 1 0 12Q-1 1-10 0Q-1-1 0-12',color)
    })
  }
  function eyes(space,y,r,ink='#282042'){
    for(const side of [-1,1]){
      oval(space*side,y,r,r*1.26,ink)
      oval(space*side-r*.23,y-r*.47,r*.36,r*.38,'#fff')
    }
  }
  function grid(){
    box(36,76,888,448,14,'#071e2ecd','#a4f3c8af',4)
    for(let row=0;row<10;row++)for(let col=row%2;col<20;col+=2){
      box(41+44*col,81+44*row,42,42,5,'#8fffe214')
    }
  }
  function snake(){
    for(const p of board.food)sprite(cfg.item,p.x,p.y,3)
    for(let i=board.body.length-1;i>=1;i--){
      const {x:a,y:b}=board.body[i],size=i===board.body.length-1?15:20
      box(a-size,b-size+3,2*size,2*size,13,'#103e3e')
      box(a-size,b-size,2*size,2*size,13,gradient(b-size,2*size,i%2?'#dbfc75':'#97f48a','#36c675'),'#124949',2)
      box(a-9,b-12,18,6,3,'#ffffb798')
      oval(a,b+5,4,4,'#f8ff98')
    }
    const [head]=board.body
    local(head.x,head.y,()=>{
      x.rotate(Math.atan2(board.direction[1],board.direction[0]))
      path('M12 0H32L38-5M32 0L38 5',null,'#ff8696',4)
      box(-22,-23,47,46,17,gradient(-25,50,'#f3ff81','#82e958','#44c671'),'#164332',3)
      path('M-13-10Q-43-6-31-29Q-14-26-13-10M-13-10Q-20-32-5-37Q4-21-13-10','#6fdc74','#175539',2)
      x.rotate(Math.PI/2)
      eyes(11,-5,5,'#10283e')
      for(const side of [-1,1])oval(side*15,4,5,3,'#ff917c')
    })
  }
  function bricks(){
    box(32,76,896,451,15,'#090a25a6','#91c7ff95',3)
    const colors=[
      ['#ffb2df','#fa4987','#ab255e'],['#ffdd87','#ff8a44','#cc4732'],
      ['#ffffbc','#ffcc48','#d98431'],['#abffef','#39ddd1','#139a98'],['#d6bcff','#8c78fc','#5541b7']
    ]
    const fills=colors.map(row=>gradient(-13,26,...row))
    for(const brick of board.wall)local(brick.x,brick.y,()=>{
      box(-40,-11,80,27,6,'#090823')
      box(-40,-13,80,26,6,fills[brick.row],colors[brick.row][0],2)
      path('M-33-8H-11L-25 5H-33Z','#ffffff35')
      box(-31,-10,62,3,1.5,'#ffffffa0')
      box(-24,7,48,2,1,'#150b532e')
    })
    local(board.paddle,470,()=>{
      box(-97,2,194,25,11,'#101338','#1a2768',3)
      box(-95,0,190,21,10,gradient(0,21,'#fff','#6effff','#1a8fcb'),'#97faff')
      for(const s of [-1,1]){
        box(79*s-15,-1,30,23,9,gradient(0,24,'#ffe0fa','#ff78d0','#c1388c'),'#ffdcfd',2)
      }
      path('M-14 14L0 5L14 14',null,'#184674',3)
    })
    local(board.ball.x,board.ball.y,()=>{
      const glow=x.createRadialGradient(0,0,7,0,0,35)
      glow.addColorStop(0,'#ffff70');glow.addColorStop(1,'#ff892400')
      oval(0,0,35,35,glow);oval(0,0,11,11,'#fffde2','#ffcb57',2)
      if(board.serve>0)path('M-9-28L0-38L9-28',null,'#fff',4)
    })
  }
  function seaIcon(id){
    const ink='#152948'
    const outline=(d,fill)=>path(d,fill,ink,3.5)
    if(id===0){
      outline('M-12-17L-6-38Q0-51 7-38L14-17L37-16Q52-15 41-4L23 11L28 34Q30 47 17 40L0 27L-22 40Q-34 47-31 33L-24 11L-42-4Q-51-15-37-16Z','#ff903e')
      eyes(11,3,4)
      path('M-5 12Q0 18 5 12',null,ink,3)
    }else if(id===1){
      outline('M-5 38Q-57 1-37-22Q-28-36-16-29Q-1-51 16-29Q31-36 39-20Q53 1 5 38Z','#ff99bd')
      path('M0 31L-16-26M0 31L17-26M0 31L-36-10M0 31L36-10',null,'#ffe2d9',5)
      oval(0,17,13,13,'#fff9de',ink,3);oval(4,13,4,4,'#fff')
    }else if(id===2){
      outline('M-24-9L-44-26L-41 23L-23 10Q10 51 44 0Q10-47-24-9Z','#46d9ef')
      path('M-10-19Q-18-3-10 19M4-22Q-5 1 5 22',null,'#fffcbe',7)
      oval(23,-4,5,6,ink);oval(24,-6,2,2,'#fff')
    }else if(id===3){
      for(const a of [-22,0,22])path('M'+a+' 6q-10 13 0 20t-2 14',null,'#a277f4',9)
      outline('M-37 4C-35-52 35-52 37 4Q34 18 21 10Q11 22 0 11Q-11 22-21 10Q-34 18-37 4','#b893ff')
      eyes(12,-5,4);oval(-14,-20,6,4,'#fffd')
    }else if(id===4){
      oval(0,-27,11,11,null,ink,8)
      path('M0-14V30M-19-9H19M-35 8Q0 63 35 8M-38 23L-35 8L-20 13M38 23L35 8L20 13',null,ink,10)
      path('M0-12V22M-17-9H17',null,'#51b7ff',4)
    }else{
      outline('M-22 0L-44 13L-29 17L-43 33L-22 23L-14 40L-3 25Z','#f65664')
      outline('M22 0L44 13L29 17L43 33L22 23L14 40L3 25Z','#ff7666')
      oval(0,8,29,21,'#ff7258',ink,3)
      for(const a of [-1,1]){
        oval(a*13,-11,9,10,'#fff',ink,3)
        oval(a*13,-10,4,5,ink)
        local(a*35,-9,()=>outline('M-4 14Q-24 1-9-16L0-5L9-16Q25 3 4 14Z','#ff7666'))
      }
      path('M-9 12Q0 19 9 12',null,ink,3)
    }
  }
  function memory(){
    for(const card of board.cards)local(card.x,card.y,()=>{
      const up=card.face!==null
      box(-80,-59,160,128,15,'#071932af')
      box(-80,-64,160,128,15,up?gradient(-64,128,'#f8fff5','#b6f9ff'):gradient(-64,128,'#326baf','#183464'),card.paired?'#64f8bd':'#ffde8a',4)
      box(-72,-56,144,112,10,null,up?'#32a7bc88':'#8dd9f0aa',2)
      if(up)seaIcon(card.face)
      else{
        oval(0,0,34,34,'#132e5c','#fcd780',3)
        path('M20 15C-6 39-35 4-13-15C7-33 31-1 10 9C-4 17-12 0-2-4Q8-6 6 2',null,'#ffe5a1',5)
        sparkle(-46,-27,7);sparkle(46,27,7)
      }
      if(card.paired){
        oval(61,-45,16,16,'#138665','#caffea')
        path('M53-45L60-38L69-51',null,'#fff',4)
      }
    })
  }
  function mole(){
    for(const hole of board.holes)local(hole.x,hole.y,()=>{
      oval(0,43,102,26,'#20183888')
      oval(0,39,98,25,gradient(16,46,'#ffd680','#a84f33'),'#50263e',4)
      oval(0,34,84,21,'#3d2337','#784128',4)
      path('M-80 40Q-105 20-111 20L-94 38L-114 38L-93 48M80 40Q104 20 112 20L94 38L114 38L93 48','#a6e54a','#456334',3)
      if(!hole.open)return
      if(hole.bad){
        sprite('trap',0,-2,7)
      }else{
        oval(0,1,59,48,gradient(-42,90,'#c47f47','#6c3644'),'#4e2533',4)
        for(const s of [-1,1]){
          oval(49*s,-14,14,16,'#99503c','#50263e',3)
          oval(50*s,-14,6,7,'#e88a67')
        }
        oval(0,16,34,22,'#ffe3ae')
        eyes(23,-2,6,'#281c30')
        oval(0,8,13,9,'#ef7b70','#6f2d43',3)
        oval(-4,5,4,2,'#ffe5b4')
        path('M-8 21Q0 27 8 21',null,'#68343c',3)
        path('M-47-24C-45-76 45-76 47-24Z',gradient(-63,45,'#fffb9a','#ffb920'),'#62312d',4)
        box(-55,-30,110,12,5,'#ffbf32','#703637',3)
        oval(0,-36,16,16,'#594465','#653340',3)
        oval(0,-36,11,11,'#fff4ae')
        sparkle(-3,-38,7,'#fff')
        for(const s of [-1,1]){
          oval(45*s,33,19,13,'#ffc083','#542d33',3)
          path('M'+(45*s-5)+' 36v7m9-7v7',null,'#ad6246',2)
        }
      }
      box(-62,59,124,7,4,'#41283a')
      box(-62,59,124*board.remaining/board.period,7,4,hole.bad?'#ff5d70':'#fff372')
    })
  }
  return {snake,grid,bricks,memory,mole,local,sparkle,oval,path,box,gradient}
}

function drawArcade(x,board,cfg,sprite,reef,state){
  const art=arcadeArt(x,board,cfg,sprite)
  x.save()
  x.lineCap='round';x.lineJoin='round'
  if(board.kind==='fish'){
    reef(board,state)
    x.restore()
    return
  }
  x.fillStyle=board.kind==='mole'?'#361e423d':'#030e3261'
  x.fillRect(0,0,960,540)
  if(board.kind==='snake')art.grid()
  art[board.kind]()
  x.restore()
}
