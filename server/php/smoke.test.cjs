'use strict'
const { randomUUID, createHash } = require('node:crypto')
const assert = require('node:assert/strict')
const { test } = require('node:test')
const { lab } = require('./lab.cjs')

test('demo dashboard, generation, moderation and sharing against MySQL', async t => {
  const {php,serve,query} = await lab(t)
  const demo = {TB_DEMO:'1',TB_DB_NAME:'tb_demo_test'}
  php(['server/php/install.php'],demo)
  const {api,origin} = await serve(demo)
  for (const path of ['/admin/','/']) assert.equal((await fetch(origin+path)).status,200)
  await api('admin/overview',undefined,401)
  const {user,models} = await api('demo',{})
  for (const page of ['overview','users','settings','ledger','jobs','audit','reviews','models','costs']) {
    await api('admin/'+page)
  }
  const {id:model,revision,price} = models[0]
  const base = {theme:'sky',mode:'collect',item:'star',time:45,target:10,speed:2,lives:3}
  const body = {kind:'create',prompt:'森林中点击 8 只萤火虫',base,forced:'',owner:user.id,model,revision,request:randomUUID()}
  for (const extra of [{prompt:'挖土引水，帮小水獭泡温泉'},{forced:'water'}]) {
    await api('generate',{...body,...extra,request:randomUUID()},400)
  }
  await api('generate',{...body,base:{...base,mode:'water'},request:randomUUID()},422)
  assert.equal(query('SELECT COUNT(*) FROM calls',demo),'[[0]]')
  assert.equal((await api('catalog')).user.balance,user.balance)
  const progress='progress?request='+body.request
  await api('progress?request=bad',undefined,400)
  assert.deepEqual(await api(progress),{status:'unknown'})
  const free = await api('generate',body)
  assert.equal(free.status,'local')
  assert.equal(free.cfg.target,8)
  assert.deepEqual(await api(progress),{status:'unknown'})
  assert.equal(query('SELECT COUNT(*) FROM calls',demo),'[[0]]')
  body.prompt += '，帮新手平衡难度'
  const paid = await api('generate',body)
  assert.deepEqual(await api(progress),{status:'success'})
  const reordered = Object.fromEntries(Object.entries(base).reverse())
  assert.deepEqual(await api('generate',{...body,base:reordered}),paid)
  await api('generate',{...body,prompt:'森林中点击 8 只萤火虫'},409)
  await api('generate',{...body,request:randomUUID(),history:[]},400)
  const {kind,prompt,forced} = body
  // Before canonical ordering, the PHP model endpoint hashed the submitted base order.
  const previous = createHash('sha256').update(JSON.stringify([model,revision,{kind,prompt,base,forced}])).digest('hex')
  query("UPDATE jobs SET fingerprint='"+previous+"' WHERE id="+paid.id,demo)
  assert.deepEqual(await api('generate',body),paid)
  assert.deepEqual(await api('result?id='+paid.id),paid)
  const conflict = await api('generate',{...body,guided:true,forced:base.mode,request:randomUUID()})
  assert.equal(conflict.reason,'preset_conflict')
  const history = (await api('history')).rows[0]
  assert.equal('policy_group' in history,false)
  assert.equal('policy_revision' in history,false)
  const cost = (await api('admin/costs')).rows[0]
  assert.equal(cost.policy_revision,1)
  assert.equal(cost.policy_group,'default')
  assert.ok(cost.call)
  assert.equal((await api('admin/costs?type=review')).total,0)
  assert.equal((await api('catalog')).user.balance,user.balance-price)
  assert.equal(query('SELECT COUNT(*) FROM calls',demo),'[[1]]')
  const release = {id:'fixture-1',v:1,title:'测试游戏',intro:'点击试玩',author:'测试作者',allow:true,cfg:base}
  const {id} = await api('reviews',{owner:user.id,release})
  await api('admin/reviews',{id,action:'approve'})
  for (const [page,term] of [['jobs','管理员'],['ledger','管理员'],['reviews','测试游戏'],['costs','管理员']]) {
    const result=await api('admin/'+page+'?q='+encodeURIComponent(term))
    assert.ok(result.rows.length>0,page+' filtered report')
  }
  const [[key]] = JSON.parse(query('SELECT public_id FROM reviews',demo))
  // Replay an existing numeric PHP flag as a boolean in the shared player.
  query("UPDATE reviews SET snapshot=JSON_SET(snapshot,'$.allow',1) WHERE id="+id,demo)
  const shared=await fetch(origin+'/play/'+key)
  assert.equal(shared.status,200)
  assert.equal(JSON.parse((await shared.text()).match(/id="gift">([^<]+)<\/script>/)[1]).allow,true)
  const feed=async (query='')=>{
    const result=await fetch(origin+'/api/v1/catalog'+query)
    assert.equal(result.status,200)
    assert.equal(result.headers.get('cache-control'),'no-store')
    return result.json()
  }
  const empty={items:[],nextCursor:null}
  const send=(value,code)=>api('reviews',{owner:user.id,release:value},code)
  assert.deepEqual(await feed(),empty)
  await send({...release,listed:true},409)
  for (const listed of [1,'true',null]) await send({...release,listed},400)
  for (const params of ['?limit=0','?limit=51','?cursor=bad']) await api('v1/catalog'+params,undefined,400)
  const listed={...release,id:'visible-1',listed:true}
  const first=await send(listed)
  assert.deepEqual(await send(listed),first)
  await send({...listed,listed:false},409)
  const other=await send({...listed,id:'visible-2',v:2,allow:false})
  assert.deepEqual(await feed(),empty)
  assert.equal((await api('reviews')).rows.find(r=>r.id===first.id).listed,true)
  assert.equal((await api('admin/reviews')).rows.find(r=>r.id===id).listed,false)
  for(const row of [first,other]) await api('admin/reviews',{id:row.id,action:'approve'})
  const page=await feed('?limit=1')
  assert.ok(page.nextCursor)
  const tail=await feed('?limit=1&cursor='+page.nextCursor)
  assert.equal(tail.nextCursor,null)
  const items=(await feed()).items
  assert.deepEqual(items,[...page.items,...tail.items])
  assert.deepEqual(items.map(row=>row.v).sort(),[1,2])
  for (const card of items) {
    const {releaseId,v}=card
    assert.deepEqual(card,{releaseId,v,title:release.title,intro:release.intro,author:release.author,
      allow:v===1,mode:base.mode})
    const player=await fetch(origin+'/play/'+releaseId)
    assert.equal(player.status,200)
    assert.equal(JSON.parse((await player.text()).match(/id="gift">([^<]+)<\/script>/)[1]).allow,v===1)
  }
  await api('reviews/withdraw',{owner:user.id,id:first.id,status:'approved'})
  assert.deepEqual((await feed()).items,items.filter(i=>i.v===2))
  await api('admin/reviews',{id:other.id,action:'remove',reason:'测试下架'})
  assert.deepEqual(await feed(),empty)
  for (const item of items) assert.equal((await fetch(origin+'/play/'+item.releaseId)).status,404)
  await api('logout',{})
  await api('admin/costs',undefined,401)
})
