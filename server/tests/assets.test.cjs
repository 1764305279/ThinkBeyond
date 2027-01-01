'use strict'
const {test} = require('node:test')
const assert = require('node:assert/strict')
const {request} = require('playwright')
const {createApp} = require('../main.cjs')
const {exerciseAssets} = require('./asset-cases.cjs')

test('admin assets keep UI sets atomic, annotate files and limit Agent discovery',async t=>{
  const {server,store} = createApp({demo:true})
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  const baseURL = 'http://127.0.0.1:'+server.address().port
  const client = await request.newContext({baseURL,extraHTTPHeaders:{Origin:baseURL}})
  t.after(async()=>{
    await client.dispose()
    await new Promise(resolve=>server.close(resolve))
  })
  await exerciseAssets(async (path,data,status=200)=>{
    const res = await client.fetch('/api/'+path,{method:data?'POST':'GET',data})
    assert.equal(res.status(),status,path)
    return res.json()
  })
  assert.equal(store.one('SELECT count(*) AS n FROM asset_catalog').n,4)
  assert.equal(store.one('SELECT count(*) AS n FROM asset_parts').n,5)
  assert.equal(store.one("SELECT count(*) AS n FROM audit WHERE action IN ('编辑素材','新增素材')").n,6)
})
