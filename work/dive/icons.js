const $=id=>document.getElementById(id)
function icon(name) {
  return tile(16,16,()=>{
    if(name==='play') {
      poly(navy,2,1,5,1,14,7,14,9,5,15,2,15)
    } else if(name==='sound'||name==='mute') {
      box(paper,1,6,5,5)
      poly(paper,4,6,8,2,8,15,4,11)
      if(name==='sound') {
        box(paper,10,6,2,5)
        line(paper,2,12,3,14,5,14,11,12,13)
      } else {
        line('#ff836a',2,10,6,14,10)
        line('#ff836a',2,10,10,14,6)
      }
    } else if(name==='full'||name==='exit') {
      for(let i=0;i<4;i++) {
        if(name==='full') {box(paper,1,1,6,2);box(paper,1,1,2,6)}
        else {box(paper,1,5,6,2);box(paper,5,1,2,6)}
        pen.translate(16,0)
        pen.rotate(Math.PI/2)
      }
    } else if(name==='pause') {
      box(paper,3,2,4,12);box(paper,10,2,4,12)
    } else if(name==='pad') {
      box(paper,2,3,12,8);box(paper,0,6,16,7);box(paper,0,12,4,2);box(paper,12,12,4,2)
      box(navy,2,7,5,1);box(navy,4,5,1,5)
      box(red,11,6,2,2);box('#0e93bb',9,8,2,2)
    } else if(name==='book') {
      box(navy,1,2,14,13);box('#ff9147',1,1,14,12)
      box(paper,3,2,10,10);box('#fc8d39',7,1,2,12)
      box('#efb475',4,5,2);box('#efb475',10,5,2)
    } else if(name==='coin') {
      oval('#a65623',8,8,7);oval(sun,8,7,6);oval('#ed8c13',8,7,4)
      box('#fff887',7,4,2,7);box(paper,5,2,4)
    } else if(name==='bag') {
      box('#ecc076',5,2,6,4);box(navy,7,3,2,3)
      box('#fc8644',2,5,12,9);box('#ffc76b',2,5,12,3)
      box('#8e3854',2,8,12);box('#fff2a1',7,7,2,4)
    } else if(name==='rush') {
      for(const x of [2,8]) line(paper,3,x,3,x+4,8,x,13)
    } else if(name==='cup') {
      line(navy,4,3,13,10,6);line('#d88138',2,3,13,10,6)
      oval(navy,9,7,5);oval(red,9,7,4);line(navy,4,5,2,14,11);line('#f44346',2,5,2,14,11)
    }
  })
}
function mountIcons() {
  document.querySelectorAll('[data-icon]').forEach(el=>el.replaceChildren(icon(el.dataset.icon)))
}
function setIcon(id,which,label) {
  $(id).replaceChildren(icon(which))
  $(id).setAttribute('aria-label',label)
  $(id).title=label
}
$('mascot').getContext('2d').drawImage(tile(32,26,()=>duck(13,12)),0,0)
mountIcons()
setIcon('sound','sound','关闭音效')
setIcon('full','full','进入全屏')
setIcon('pause','pause','暂停')
