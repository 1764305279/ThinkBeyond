'use strict'
const { randomUUID } = require('node:crypto')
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
  await api('generate',body)
  await api('generate',body)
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
  assert.equal((await fetch(origin+'/play/'+key)).status,200)
  await api('logout',{})
  await api('admin/costs',undefined,401)
})
