'use strict'

// The social connection stays independent from the match and its input stream.
;(()=>{
  const modal=el('social')
  const storage='thinkbeyond.friends.v1'
  const errors={
    unknown:'未找到该好友码，或对方暂时无法接收申请。',self:'不能添加自己。',
    duplicate:'已是好友或已有待处理的申请。',limit:'好友或申请已达上限，请先整理列表。',
    friends:'请先成为好友。',text:'请输入有效文字，昵称最多 12 字，消息最多 160 字。',
    rate:'操作太快，请稍后再试。',closed:'房间已关闭、已满或暂不可用。',offline:'对方已离线，可以先留言。',
    expired:'邀请已失效，请重新邀请。',capacity:'好友服务已满，仍可用房间邀请码对战。'
  }
  const read=new Map()
  const drafts=new Map()
  let offer=null, outbox=null
  let ws,login,me,selected='',pending='',retry,feedbackTimer,toastTimer,received=0,roomBusy=false
  try {login=localStorage.getItem(storage)} catch {}

  function note(text){
    clearTimeout(feedbackTimer)
    el('feedback').textContent=text
    feedbackTimer=setTimeout(()=>{el('feedback').textContent=''},5000)
    if(!modal.open) el('notice').textContent=text
  }
  function write(type,data={}){
    if(!me || ws?.readyState!==WebSocket.OPEN){
      note('好友服务已断开，正在重连。')
      return false
    }
    ws.send(JSON.stringify({type,...data}))
    return true
  }
  function node(tag,text='',className=''){
    const n=document.createElement(tag)
    n.textContent=text
    n.className=className
    return n
  }
  function button(label,action,cls=''){
    const b=node('button',label,cls)
    b.type='button'
    b.onclick=action
    return b
  }
  function friend(id){return me?.friends.find(p=>p.id===id)}
  function lastRead(id){
    if(!read.has(id)){
      try {read.set(id,Number(localStorage.getItem(storage+'.read.'+me.id+'.'+id))||0)} catch {}
    }
    return read.get(id)||0
  }
  function mark(p){
    const n=p.lines.at(-1)?.id||0
    if(n<=lastRead(p.id)) return
    read.set(p.id,n)
    try {localStorage.setItem(storage+'.read.'+me.id+'.'+p.id,String(n))} catch {}
  }
  function unread(p){return p.lines.filter(m=>!m.mine && m.id>lastRead(p.id)).length}
  function available(){return !socket || (state?.phase==='waiting' && ticket && !state.online[1])}
  function invite(peer){
    if(!friend(peer)?.online) return note('好友已离线，可以先留言。')
    if(!available()||pending) return note('请先结束当前对局。')
    if(socket) return deliver(peer)
    const create=el('create')
    if(!create.checkValidity()){
      modal.close()
      create.reportValidity()
      return
    }
    pending=peer
    create.requestSubmit()
    note('正在按首页规则创建房间…')
  }
  function deliver(peer){
    if(!ticket || !write('invite',{peer,code:ticket.code,key:ticket.key})) return
    select(peer)
    note('已请求邀请，等待好友加入。')
  }
  function enter(id){
    if(socket) return note('请先退出当前房间。')
    if(!me || !login) return note('请等好友服务恢复后重试。')
    modal.close()
    el('friendToast').hidden=true
    connect({type:'acceptInvite',id,login})
  }
  function left(m){return Math.max(0,m.left-Math.floor((performance.now()-received)/1000))}
  function toast(text,peer,pass){
    if(modal.open || document.body.classList.contains('fighting')) return
    clearTimeout(toastTimer)
    offer=pass?{peer,id:pass.id}:null
    el('toastOpen').textContent=text
    el('toastOpen').onclick=()=>open(peer)
    el('toastJoin').hidden=!pass || !!socket
    el('toastJoin').onclick=()=>enter(pass.id)
    el('friendToast').hidden=false
    toastTimer=setTimeout(()=>el('friendToast').hidden=true,pass?Math.min(20000,left(pass)*1000):5500)
  }
  function select(id){
    if(selected!==id){
      if(selected) drafts.set(selected,el('message').value)
      selected=id
      el('message').value=drafts.get(id)||''
    }
    el('friendActions').hidden=true
    el('manageFriend').setAttribute('aria-expanded','false')
    renderSocial()
  }
  function open(peer=''){
    el('friendToast').hidden=true
    if(!modal.open)modal.showModal()
    select(peer)
  }
  function item(p,active){
    const row=node('div','','friendRow')
    const info=active?button('',()=>select(p.id),'contact'+(p.id===selected?' selected':'')):node('div','','friendInfo')
    const labels=node('div')
    labels.append(node('strong',p.name),node('small',active?(p.online?'在线':'离线')+' · '+p.id:p.id,p.online?'online':''))
    info.append(node('span',Array.from(p.name)[0],'avatar'),labels)
    if(active && unread(p)) info.append(node('span',String(unread(p)),'unread'))
    row.append(info)
    return row
  }
  function roster(){
    const list=el('roster')
    list.replaceChildren()
    const act=(label,type,peer)=>button(label,()=>write(type,{peer}))
    function group(title,people,controls){
      if(!people.length)return
      list.append(node('h3',title+' · '+people.length))
      for(const p of people) {
        const row=item(p,false)
        for(const [label,type] of controls)row.append(act(label,type,p.id))
        list.append(row)
      }
    }
    group('好友申请',me.requests,[['接受','accept'],['拒绝','remove'],['屏蔽','block']])
    const people=[...me.friends].sort((a,b)=>b.online-a.online || (b.lines.at(-1)?.id||0)-(a.lines.at(-1)?.id||0))
    list.append(node('h3','好友 · '+people.filter(p=>p.online).length+' / '+people.length+' 在线'))
    if(!people.length)list.append(node('p','输入好友码，邀请对方成为好友。','socialHint'))
    for(const p of people){
      const row=item(p,true)
      if(p.online && available())row.append(button('邀请',()=>invite(p.id),'quickInvite'))
      list.append(row)
    }
    group('已发申请',me.sent,[['撤回','remove']])
    group('已屏蔽',me.blocked,[['解除屏蔽','unblock']])
  }
  function card(p,m){
    const bubble=node('div','','bubble pass'+(m.mine?' mine':''))
    const active=left(m)>0
    bubble.append(node('strong',m.mine?'你发起了对战':'邀请你一起玩'),node('span',m.text))
    if(active){
      const bar=node('div')
      if(!m.mine && !socket)bar.append(button('加入对局',()=>enter(m.id),'primary acceptInvite'))
      bar.append(button(m.mine?'撤回邀请':'拒绝邀请',()=>write('dismiss',{peer:p.id,id:m.id})))
      const timer=node('small','邀请将在 '+left(m)+' 秒后失效','remaining')
      timer.dataset.id=m.id
      bubble.append(bar,timer)
    } else bubble.append(node('small','邀请已结束'))
    return bubble
  }
  function conversation(p){
    const chat=el('messages')
    const nearBottom=chat.scrollHeight-chat.scrollTop-chat.clientHeight<50
    const changed=chat.dataset.peer!==p.id
    chat.dataset.peer=p.id
    el('peerName').textContent=p.name
    el('peerStatus').textContent=(p.online?'在线':'离线')+' · '+p.id
    el('chatInvite').hidden=!p.online || !available()
    chat.replaceChildren(node('p','仅双方可见 · 保留最近 24 条','socialHint'))
    for(const m of p.lines){
      chat.append(m.invite?card(p,m):node('div',m.text,'bubble'+(m.mine?' mine':'')))
    }
    if(changed || nearBottom || p.lines.at(-1)?.mine)chat.scrollTop=chat.scrollHeight
  }
  function renderSocial(){
    if(!me)return
    const p=friend(selected)
    if(!p && selected){drafts.delete(selected);selected='';el('message').value=''}
    if(p && modal.open && !document.hidden)mark(p)
    const total=me.requests.length+me.friends.reduce((n,p)=>n+unread(p),0)
    el('friendBadge').textContent=total||''
    el('friendBadge').hidden=!total
    if(!modal.open)return
    el('myCode').textContent=me.id
    if(document.activeElement!==el('nickname'))el('nickname').value=me.name
    roster()
    modal.dataset.chat=p?'yes':'no'
    el('pickFriend').hidden=!!p
    el('thread').hidden=!p
    if(p)conversation(p)
    else el('messages').replaceChildren()
  }
  function update(data){
    const previous=me
    me=data
    received=performance.now()
    el('socialStatus').textContent='已连接'
    if(offer && !friend(offer.peer)?.lines.some(m=>m.id===offer.id && left(m)>0)){
      offer=null
      el('friendToast').hidden=true
    }
    if(outbox && friend(outbox.peer)?.lines.some(m=>m.mine && m.id>outbox.after && m.text===outbox.text)){
      const field=el('message')
      if(selected===outbox.peer && field.value.trim()===outbox.text)field.value=''
      if(drafts.get(outbox.peer)?.trim()===outbox.text)drafts.delete(outbox.peer)
      outbox=null
    }
    for(const p of previous?.friends||[]) if(!friend(p.id))drafts.delete(p.id)
    if(previous && previous.id!==me.id){
      selected='';drafts.clear();read.clear()
      el('message').value=''
      note('服务已重启，已分配新的好友码。')
    }
    if(me.requests.some(p=>!previous?.requests.some(q=>q.id===p.id)))toast('收到新的好友申请','')
    for(const p of me.friends){
      const last=p.lines.at(-1)
      const before=previous?.friends.find(q=>q.id===p.id)?.lines.at(-1)?.id||0
      if(last && !last.mine && last.id>before && unread(p)){
        if(last.invite && left(last))toast(p.name+' 邀请你对战',p.id,last)
        else toast(p.name+' 发来新消息',p.id)
      }
    }
    renderSocial()
  }
  function start(){
    const link=ws=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/friends')
    link.onopen=()=>link.send(JSON.stringify({login}))
    link.onmessage=e=>{
      if(link!==ws)return
      const msg=JSON.parse(e.data)
      if(msg.type==='identity'){
        login=msg.login
        try {localStorage.setItem(storage,login)} catch {}
      } else if(msg.type==='social') update(msg)
      else if(msg.type==='error'){
        outbox=null
        note(errors[msg.reason]||'操作失败，请重试。')
      }
    }
    link.onclose=()=>{
      if(link!==ws)return
      outbox=null
      el('socialStatus').textContent='正在重连…'
      retry=setTimeout(start,2200)
    }
  }

  el('friendsOpen').onclick=()=>open()
  el('roomFriends').onclick=()=>open()
  el('socialClose').onclick=()=>modal.close()
  el('socialBack').onclick=()=>select('')
  el('toastHide').onclick=()=>el('friendToast').hidden=true
  el('rename').onsubmit=e=>{
    e.preventDefault()
    if(write('rename',{name:el('nickname').value.trim()}))el('nickname').blur()
  }
  el('copyFriend').onclick=async()=>{
    if(!me)return
    try {await navigator.clipboard.writeText(me.id);note('好友码已复制。')}
    catch {
      const range=document.createRange()
      range.selectNodeContents(el('myCode'))
      getSelection().removeAllRanges()
      getSelection().addRange(range)
      note('已选中好友码，请手动复制。')
    }
  }
  el('requestFriend').onsubmit=e=>{
    e.preventDefault()
    const peer=el('peerCode').value.trim().toUpperCase()
    if(!/^[A-HJ-NP-Z2-9]{8}$/.test(peer))return note('请输入 8 位好友码。')
    if(write('request',{peer}))el('peerCode').value=''
  }
  el('say').onsubmit=e=>{
    e.preventDefault()
    const text=el('message').value.trim()
    if(outbox)return note('正在发送上一条消息。')
    if(text && selected && write('say',{peer:selected,text})){
      outbox={peer:selected,text,after:friend(selected).lines.at(-1)?.id||0}
      el('message').focus()
    }
  }
  el('chatInvite').onclick=()=>invite(selected)
  el('manageFriend').onclick=()=>{
    const panel=el('friendActions')
    panel.hidden=!panel.hidden
    el('manageFriend').setAttribute('aria-expanded',String(!panel.hidden))
  }
  for(const [id,type] of [['removeFriend','remove'],['blockFriend','block']]){
    el(id).onclick=()=>{
      if(confirm('确定'+el(id).textContent+'？双方的聊天记录和邀请也将清空。'))write(type,{peer:selected})
    }
  }
  window.addEventListener('duelchange',()=>{
    if(!socket)pending=''
    if(socket)el('friendToast').hidden=true
    if(pending && ticket && state?.phase==='waiting' && !state.online[1]){
      const peer=pending
      pending=''
      deliver(peer)
    }
    const busy=state?.phase==='playing' || state?.phase==='countdown'
    if(busy && !roomBusy){
      modal.close()
      el('friendToast').hidden=true
    }
    roomBusy=busy
    if(modal.open)renderSocial()
  })
  window.addEventListener('pagehide',()=>{
    clearTimeout(retry)
    ws?.close()
    ws=null
  })
  window.addEventListener('pageshow',e=>{if(e.persisted)start()})
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)renderSocial()})
  setInterval(()=>{
    if(modal.open && el('messages').querySelector('.remaining')){
      const p=friend(selected)
      if(!p)return
      for(const timer of el('messages').querySelectorAll('.remaining')){
        const card=p.lines.find(m=>String(m.id)===timer.dataset.id)
        if(!card || !left(card)){conversation(p);break}
        timer.textContent='邀请将在 '+left(card)+' 秒后失效'
      }
    }
  },1000)
  start()
})()
