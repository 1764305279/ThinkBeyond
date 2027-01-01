'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const {once}=require('node:events')
const start=require('./start.cjs')

async function client(t,url,path,first) {
  const socket=new WebSocket(url+path,{headers:{Origin:url}})
  t.after(()=>socket.close())
  const queue=[]
  let check=()=>{}
  socket.onmessage=e=>{queue.push(JSON.parse(e.data));check()}
  const write=message=>socket.send(JSON.stringify(message))
  await once(socket,'open')
  write(first)
  function next(type,filter=()=>true) {
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(new Error('未收到 '+type)),7500)
      check=()=>{
        while(queue.length){
          const item=queue.shift()
          if(item.type===type && filter(item)){
            clearTimeout(timer);check=()=>{};resolve(item);break
          }
        }
      }
      check()
    })
  }
  return {write,next}
}
test('friends only, intended recipient only, a single seat and no direct message on the game stream',async t=>{
  const url=await start(t)
  async function member(){
    const link=await client(t,url,'/friends',{})
    const {login}=await link.next('identity')
    const {id}=await link.next('social')
    return {...link,id,login}
  }
  const a=await member(), b=await member(), stranger=await member()
  a.write({type:'request',peer:b.id})
  await b.next('social',s=>s.requests.some(p=>p.id===a.id))
  b.write({type:'accept',peer:a.id})
  await a.next('social',s=>s.friends.length===1)
  const text='仅好友可见的虚构消息'
  a.write({type:'say',peer:b.id,text})
  await b.next('social',s=>s.friends[0]?.lines[0]?.text===text)
  stranger.write({type:'say',peer:b.id,text})
  assert.equal((await stranger.next('error')).reason,'friends')
  const host=await client(t,url,'/ws',{type:'create',cfg:{mode:'duel',time:30,hp:50}})
  const {code,key}=await host.next('welcome')
  a.write({type:'invite',peer:b.id,code,key})
  const card=await b.next('social',s=>s.friends[0]?.lines[1]?.invite)
  const data=JSON.stringify(card)
  assert.ok(!data.includes(code)&&!data.includes(key)&&!data.includes(a.login))
  const id=card.friends[0].lines[1].id
  const enter=login=>client(t,url,'/ws',{type:'acceptInvite',id,login})
  assert.equal((await (await enter(stranger.login)).next('error')).reason,'expired')
  const guest=await enter(b.login)
  assert.equal((await guest.next('welcome')).seat,1)
  const snapshot=await guest.next('state')
  assert.deepEqual(snapshot.online,[true,true])
  assert.ok(!JSON.stringify(snapshot).includes(text))
  assert.equal((await (await enter(b.login)).next('error')).reason,'expired')
  a.write({type:'invite',peer:b.id,code,key})
  assert.equal((await a.next('error')).reason,'closed')
})
