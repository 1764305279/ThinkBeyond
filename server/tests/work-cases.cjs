'use strict'
const assert = require('node:assert/strict')

// Run the same public contract on disposable SQLite and MySQL services.
module.exports = async function checkWorks({send, decide, feed, play, withdraw, other}) {
  const original = {id:'release-cloud-01',v:1,title:'林间微光',intro:'轻点森林里的微光',author:'白夜',
    cfg:{theme:'wood',mode:'tap',item:'light',time:30,target:12,lives:3,speed:2},
    allow:true,listed:true,workKey:'local-project-001'}
  const works = (q='',code)=>feed('?view=works'+q,code)
  const title = '微光 MOSS 100%_ Écho'
  const first = await send(original)
  assert.deepEqual(await send(original),first)
  await send({...original,workKey:'a-second-key'},409)
  for (const workKey of ['',null,'bad key',1,'x'.repeat(81)]) await send({...original,workKey},400)
  await send({...original,listed:false},400)
  await decide(first.id,'approve')
  const [initial] = (await works()).items
  assert.match(initial.workId,/^work-[0-9a-f-]{36}$/)
  assert.equal(initial.versionCount,1)
  const history = (q='')=>feed('?workId='+initial.workId+q)
  const next = {...original,id:'release-cloud-02',v:2,title,allow:false,cfg:{...original.cfg,target:8}}
  const second = await send(next)
  assert.deepEqual((await works()).items,[initial])
  await decide(second.id,'approve')
  const [latest] = (await works()).items
  assert.deepEqual(latest,{...initial,v:2,title,allow:false,versionCount:2,releaseId:latest.releaseId})
  assert.notEqual(initial.releaseId,latest.releaseId)
  assert.equal((await play(initial.releaseId)).cfg.target,12)
  assert.equal((await play(latest.releaseId)).cfg.target,8)
  const unlisted = await send({...next,workKey:undefined,listed:false,id:'unlisted-03',v:3,title:'链接专用'})
  await decide(unlisted.id,'approve')
  const older = await send({...original,id:'release-cloud-late',v:1,title:'补审旧版'})
  await decide(older.id,'approve')
  const all = (await history()).items
  assert.equal(all.length,3)
  assert.deepEqual(new Set(all.map(v=>v.v)),new Set([1,2]))
  assert.equal((await works()).items[0].releaseId,latest.releaseId)
  const page=await history('&limit=1')
  assert.ok(page.nextCursor)
  assert.deepEqual([...page.items,...(await history('&cursor='+page.nextCursor)).items],all)
  for(const q of ['moss','　moss　','écho','100%_','白夜','森林']) assert.equal((await works('&mode=tap&remix=0&q='+encodeURIComponent(q))).items.length,1,q)
  for(const q of ['林间微光','链接专用','100aa','100%a']) assert.equal((await works('&q='+encodeURIComponent(q))).items.length,0)
  for(const q of ['&remix=1','&mode=collect']) assert.equal((await works(q)).items.length,0)
  for(const q of ['?mode=bad!','?workId=x','?remix=2','?view=wrong','?q='+'x'.repeat(65),'?view=works&workId='+initial.workId]) await feed(q,400)
  const legacy = await send({...original,id:'legacy-release',workKey:undefined})
  await decide(legacy.id,'approve')
  const fork = await send({...original,id:'fork-release',source:initial.releaseId})
  await decide(fork.id,'approve')
  if(other) await other(original)
  const listed = (await works()).items
  assert.equal(new Set(listed.map(i=>i.workId)).size,other?4:3)
  assert.equal(listed.length,other?4:3)
  assert.ok(!JSON.stringify(listed).includes('local-project'))
  const head = await works('&limit=1')
  assert.deepEqual([...head.items,...(await works('&cursor='+head.nextCursor)).items],listed)
  for(const item of listed) {
    const versions=await feed('?workId='+item.workId)
    assert.equal(versions.items.length,item.versionCount)
    assert.ok(versions.items.every(v=>!('workKey' in v)&&!('cfg' in v)&&!('owner' in v)))
  }
  await withdraw(second.id)
  assert.equal((await works()).items.find(i=>i.workId===initial.workId).title,'补审旧版')
  await decide(older.id,'remove')
  assert.deepEqual((await history()).items,[initial])
  await decide(first.id,'remove')
  assert.deepEqual(await history(),{items:[],nextCursor:null})
  assert.equal((await works()).items.length,listed.length-1)
}
