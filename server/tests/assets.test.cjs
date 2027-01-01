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

test('asset migrations preserve the v9 compute schema and reopen without changes', t=>{
  const {DatabaseSync} = require('node:sqlite')
  const {readFileSync} = require('node:fs')
  const {initialize} = require('../migrations.cjs')
  const schema = readFileSync(require.resolve('../schema.sql'),'utf8')
  const db = new DatabaseSync(':memory:')
  t.after(()=>db.close())
  const open = ()=>initialize(db,schema,run=>run())
  open()
  // Recreate the last released schema before the asset library.
  db.exec('DROP TABLE asset_parts; DROP TABLE asset_catalog; PRAGMA user_version=9')
  const definitions = ()=>db.prepare("SELECT name,sql FROM sqlite_master WHERE name LIKE 'compute_%' OR name='calls' ORDER BY name").all()
  const before = definitions()
  assert.ok(before.some(row=>row.name==='compute_accounts'))
  assert.ok(before.some(row=>row.name==='calls' && row.sql.includes('compute_rule')))
  for (let i=0; i<2; i++) {
    open()
    assert.deepEqual(definitions(),before)
    assert.ok(db.prepare('PRAGMA user_version').get().user_version >= 10)
    assert.equal(db.prepare('SELECT count(*) AS n FROM asset_catalog JOIN asset_parts ON asset_id=id').get().n,0)
  }
})
