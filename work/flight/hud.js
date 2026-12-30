function mission(f) {
  if (f.phase==='landed') return '接地 · 减速滑行'
  if (f.phase==='ready') return '驾驶岗 · 按「起飞」开始滑跑'
  if (!f.power) {
    if (f.cart.docked) return '电池已接入 · 换维修岗合闸'
    if (f.cart.z<=.75) return '到达接电区 · 餐车岗立即刹车'
    if (!f.cart.brake && f.cart.z<2.65) return '松开前推 · 距机头 0.75 米内刹车'
    return f.cart.brake?'紧急断电 · 换餐车岗松刹车':'把餐车推向机头，在黄区刹车'
  }
  if (f.gateIn!==null) {
    const safe=f.lane*f.safeSide>=.45
    return (safe?'保持绿区':f.safeSide<0?'← 向左避雷':'向右避雷 →')+'  ·  '+Math.ceil(f.gateIn)+' 秒'
  }
  if (f.phase==='approach' || f.phase==='runway') {
    if (f.height>90) return '压低机头，下降至 90 米内'
    if (Math.abs(f.lane)>.24) return f.lane>0?'← 左转对准跑道':'右转对准跑道 →'
    if (Math.abs(f.pitch)>6 || Math.abs(f.bank)>5) return '松开方向键，保持水平'
    return f.canLand?'已对准 · 驾驶岗按「降落」':'保持水平 · 等待进入跑道'
  }
  if (f.phase==='takeoff') return '正在爬升 · 准备转向避雷'
  if (f.order!==null && f.cart.serving) return '餐车就位 · 换送餐岗服务 01A'
  if (f.repaired && f.order!==null) return '推回餐车 · 停在 01A 青色区'
  return '航向稳定 · 注意下一段航程'
}

function task(f,role,c) {
  const [l,r,u,d]=c
  if(role==='pilot') {
    if(!f.power) return ['等待供电','换岗协助接电']
    if(f.phase==='ready') return ['起飞',l+' '+r+' 转向　'+u+' 压头　'+d+' 抬头']
    if(f.canLand) return ['降落','轻轻着陆！']
    return ['待降落',l+' '+r+' 转向　'+u+' 压头　'+d+' 抬头']
  }
  if(role==='cart') return [f.cart.brake?'松刹车':'刹车',u+' 推向机头　'+d+' 拉回机尾']
  if(role==='service') return [f.order===null?'等候点单':'递上'+orders[f.order],f.cart.serving?'餐车已就位':'先把餐车停在 01A 区']
  return ['合闸',f.power?'主电源正常':f.cart.docked?'备用电池就绪':'等待餐车在机头刹停']
}

function makePane(id,controls) {
  const pane=document.createElement('section'), c=caps[id]
  pane.className='pane'
  pane.dataset.id=id
  const key=(cmd,title,text)=>'<button data-cmd="'+cmd+'"><kbd>'+title+'</kbd><span>'+text+'</span></button>'
  pane.innerHTML=`
    <div class="ident"><em>P${id+1}</em><b></b><span></span></div>
    <div class="health"><span></span><b></b></div>
    <div class="mission"></div>
    <div class="track"><div></div><i></i></div>
    <div class="telemetry"></div>
    <div class="talk"></div>
    <div class="hint"></div>
    <div class="dpad">${commands.slice(0,4).map((cmd,i)=>key(cmd,c[i],['左','右','压','抬'][i])).join('')}</div>
    <div class="station">${titles.map((job,i)=>key(i,i+1,job)).join('')}</div>
    <div class="ops">${key('next',c[5],'换岗')}${key('act',c[4],'操作')}</div>
    <div class="feedback" role="status"></div>`
  const el=selector=>pane.querySelector(selector)
  const name=el('.ident b'),phase=el('.ident span'),hp=el('.health span'),timer=el('.health b')
  const target=el('.mission'),meter=el('.track'),zone=el('.track div'),mark=el('.track i')
  const data=el('.telemetry'), talk=el('.talk'),hint=el('.hint'),act=el('[data-cmd=act] span')
  const tabs=[...pane.querySelectorAll('.station button')], feedback=el('.feedback')
  let until=-1
  const set=(node,text)=>{ if(node.textContent!==text) node.textContent=text }
  const pressed=(f,role)=>{
    if(f.phase==='ready' && role!=='pilot') return '等待驾驶员起飞'
    if(role==='pilot' && !f.canLand && f.phase!=='ready') return '请先完成进近并对准跑道'
    if(role==='service') return f.order===null?'乘客暂未点单':f.cart.serving?'已送达 '+orders[f.order]:'把餐车停在 01A 区并刹车'
    if(role==='repair') return f.power?'电力正常':f.cart.docked?'供电恢复':'请先停好应急电池车'
    return ''
  }
  function update(f,prev,input) {
    const role=f.roles[id], cart=role==='cart', pilot=role==='pilot'
    const landing=f.phase==='approach' || f.phase==='runway'
    const [action,tip]=task(f,role,c)
    if(pane.dataset.role!==role) pane.dataset.role=role
    pane.classList.toggle('ready-act',(pilot && (f.phase==='ready' || f.canLand)) ||
      (cart && !f.cart.brake && (f.power?Math.abs(f.cart.z-4.6)<=.85:f.cart.z<=.75)) ||
      (role==='service' && f.order!==null && f.cart.serving) ||
      (role==='repair' && f.cart.docked && !f.power))
    pane.classList.toggle('emergency',!f.power)
    set(name,titles[jobs.indexOf(role)])
    set(phase,phases[f.phase])
    set(hp,'♥'.repeat(f.hp)+'♡'.repeat(3-f.hp))
    set(timer,(f.power?'燃油 ':'备用 ')+Math.ceil(f.power?f.fuel:f.reserve)+'s')
    set(target,mission(f))
    set(act,action)
    set(hint,tip)
    tabs.forEach((button,i)=>button.classList.toggle('current',jobs[i]===role))
    meter.hidden=!(cart || (pilot && (f.gateIn!==null || landing)))
    if(!meter.hidden){
      const left=cart?(f.power?46.875:0):landing?38:f.safeSide<0?0:72.5
      zone.style.left=left+'%'
      zone.style.width=(cart?(f.power?21.25:9.375):landing?24:27.5)+'%'
      mark.style.left=(cart?f.cart.z/8:(f.lane+1)/2)*100+'%'
    }
    set(data,cart?(f.cart.brake?'已刹停':Math.abs(f.cart.speed).toFixed(1)+' m/s')+
        '　机头 '+f.cart.z.toFixed(1)+' m　01A  4.6 m':
      pilot?'高度 '+Math.round(f.height)+' m　俯仰 '+Math.round(f.pitch)+'°':
      role==='repair'?(f.power?'供电正常':f.cart.docked?'电池已连接':'电池未接入'):
      f.order===null?'已服务 '+f.served+' 次':'点单 · '+orders[f.order])
    talk.hidden=role!=='service' && (f.order===null || (f.wait%11>4 && f.power))
    if(!talk.hidden) set(talk,'01A '+passengers[f.persona]+'　'+say(f))
    if(prev?.hp>f.hp) {
      set(feedback,prev.gates!==f.gates?'撞上雷云！机身 −1':'餐车撞击！机身 −1')
      until=f.time+2
    } else if(prev?.served<f.served) {
      set(feedback,'已送达 · '+orders[prev.order])
      until=f.time+1.35
    } else if(prev?.avoided<f.avoided) {
      set(feedback,'成功避开雷云！')
      until=f.time+1.25
    } else if(input?.act) {
      const message=pressed(prev,role)
      if(message) {set(feedback,message);until=f.time+1.66}
    } else if(prev?.roles[id]!==role) until=-1
    feedback.hidden=f.time>until
  }
  controls.attach(pane,id)
  pane.update=update
  return pane
}
