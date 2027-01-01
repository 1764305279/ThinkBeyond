'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const {mkdtempSync, rmSync} = require('node:fs')
const {join} = require('node:path')
const {tmpdir} = require('node:os')
const {createApp} = require('../main.cjs')

const cfg = {theme:'wood',mode:'tap',item:'light',time:30,target:12,speed:2,lives:3}
const release = {id:'local-release-1', v:1, author:'萤火', title:'林间寻宝', intro:'找到十二只萤火虫', allow:true, cfg}
const credentials = name => ({name, password:'test-fixture-only'})
const close = server => new Promise(resolve => server.close(resolve))

async function start(t, file) {
  const {server, store} = createApp({file})
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve))
  t.after(async () => { if (server.listening) await close(server) })
  const base = 'http://127.0.0.1:' + server.address().port
  function client() {
    let session = ''
    return async (path, body, expected=200) => {
      const res = await fetch(base+path, {headers:{origin:base,cookie:session,'Content-Type':'application/json'},
        method:body?'POST':'GET',body:body?JSON.stringify(body):undefined})
      if (res.headers.has('set-cookie')) session=res.headers.get('set-cookie').split(';')[0]
      assert.equal(res.status, expected, path+' status '+res.status)
      assert.equal(res.headers.get('cache-control'),'no-store')
      if (!res.headers.get('content-type').startsWith('text/html')) return res.json()
      const html = await res.text()
      assert.doesNotMatch(html,/测试投稿人|测试审核员|测试举报人|内部退回说明|测试举报说明/)
      return JSON.parse(html.match(/id="gift">([^<]+)<\/script>/)[1])
    }
  }
  return {client,store,server}
}

async function accounts(t, file) {
  const app = await start(t, file)
  const admin=app.client(), a=app.client(), b=app.client(), guest=app.client()
  const root=(await admin('/api/setup', credentials('测试审核员'))).user.id
  const owner=(await a('/api/register', credentials('测试投稿人'))).user.id
  const other=(await b('/api/register', credentials('测试举报人'))).user.id
  return {...app, admin,a,b,guest,root,owner,other}
}

test('only the submitted public fields pass validation, retries are unique, decisions are atomic',async t=>{
  const {admin,a,b,guest,root,owner,other,store}=await accounts(t)
  const send=(value, code)=>a('/api/reviews',{owner,release:value},code)
  await guest('/api/reviews',null,401)
  await guest('/api/reviews',{owner,release},401)
  await admin('/api/reviews',{owner:root,release},403)
  await a('/api/reviews',{owner:other,release},409)
  for (const patch of [{title:'  '},{intro:'长'.repeat(161)},{v:0},{allow:1},{cfg:{...cfg,target:0}},
    {cfg:{...cfg,prompt:'私有内容'}},{cfg:[1,2,3]},{line:[]},{status:'approved'},{ui:{tone:'purple'}},
    {cfg:{mode:'scene',version:2,theme:'sea',time:30,entities:[],rules:[]}}]) {
    await send({...release,...patch},400)
  }
  await send({...release,source:'sea'},409)
  await send({...release,source:'missing'},409)
  const entry = {...release, title:"萤火</script>$&$'山谷", source:'wood'}
  const [first,retry]=await Promise.all([send(entry),send(entry)])
  assert.deepEqual(first,retry)
  assert.equal(first.status,'pending')
  const {id}=first
  await send({...entry,title:'新标题'},409)
  const own=await a('/api/reviews')
  assert.equal(own.total,1)
  assert.ok(!own.rows[0].url && !own.rows[0].snapshot && !own.rows[0].username)
  assert.equal((await b('/api/reviews')).total,0)
  await a('/api/admin/reviews',null,403)
  await a('/api/admin/reviews',{id,action:'approve'},403)
  await b('/api/reviews/withdraw',{owner:other,id,status:'pending'},404)
  await guest('/admin/preview/'+id,null,403)
  await b('/admin/preview/'+id,null,403)
  const preview=await admin('/admin/preview/'+id)
  assert.equal(preview.title,entry.title)
  assert.equal(preview.line[0].title,'萤火森语')
  const link='/play/'+preview.id
  await guest(link,null,404)
  await admin('/api/admin/reviews',{id,action:'reject',reason:'  '},400)
  await admin('/api/admin/reviews',{id,action:'remove',reason:'禁止越级'},409)
  await admin('/api/admin/reviews',{id,action:'approve'})
  await admin('/api/admin/reviews',{id,action:'reject',reason:'内部退回说明'},409)
  await a('/api/reviews/withdraw',{owner,id,status:'pending'},409)
  assert.deepEqual(await guest(link),preview)
  assert.equal((await a('/api/reviews')).rows[0].url,link)
  assert.equal((await admin('/api/admin/reviews?filter=pending')).total,0)
  assert.equal((await admin('/api/admin/reviews?q='+encodeURIComponent('山谷'))).total,1)
  assert.equal(store.one("SELECT count(*) n FROM audit WHERE action='审核通过'").n,1)
  assert.equal(store.account(owner).balance,0)
  await admin('/api/admin/status',{owner,enabled:false})
  await guest(link,null,404)
  await admin('/api/admin/status',{owner,enabled:true})
  await guest(link)
})

test('anonymous catalog requires explicit opt-in, paginates tied decisions and respects live moderation',async t=>{
  const {admin,a,guest,owner,store}=await accounts(t)
  const send=(value,code)=>a('/api/reviews',{owner,release:value},code)
  const feed=(query='',code)=>guest('/api/v1/catalog'+query,null,code)
  const empty={items:[],nextCursor:null}
  for (const query of ['?cursor=','?cursor=no','?limit=0','?limit=51','?limit=1.5']) await feed(query,400)
  for (const listed of [1,'true',null]) await send({...release,listed},400)
  const link=await send(release)
  assert.deepEqual(await send({...release,listed:false}),link)
  await send({...release,listed:true},409)
  await admin('/api/admin/reviews',{id:link.id,action:'approve'})
  const listed={...release,listed:true,id:'public-first'}
  const first=await send(listed)
  assert.deepEqual(await send(listed),first)
  await send({...listed,listed:false},409)
  const second=await send({...listed,id:'public-second',v:2,allow:false})
  const rejected=await send({...listed,id:'public-rejected'})
  await admin('/api/admin/reviews',{id:rejected.id,action:'reject',reason:'内部退回说明'})
  assert.deepEqual(await feed(),empty)
  assert.equal((await a('/api/reviews')).rows.find(r=>r.id===first.id).listed,true)
  assert.equal((await admin('/api/admin/reviews')).rows.find(r=>r.id===link.id).listed,false)
  for (const {id} of [first,second]) await admin('/api/admin/reviews',{id,action:'approve'})
  store.run("UPDATE reviews SET decided=1234567890000 WHERE status='approved'")
  const page=await feed('?limit=1')
  assert.equal(page.items.length,1)
  assert.ok(page.nextCursor)
  const tail=await feed('?limit=1&cursor='+page.nextCursor)
  assert.equal(tail.nextCursor,null)
  const all=(await feed()).items
  assert.deepEqual(all,[...page.items,...tail.items])
  assert.ok(all[0].releaseId>all[1].releaseId)
  assert.deepEqual(all.map(i=>i.v).sort(),[1,2])
  for (const card of all) {
    const {releaseId,v}=card
    assert.deepEqual(card,{releaseId,v,author:release.author,title:release.title,intro:release.intro,
      mode:cfg.mode,allow:v===1})
    const game=await guest('/play/'+releaseId)
    assert.equal(game.v,v)
    assert.ok(!Object.hasOwn(game,'listed'))
  }
  await a('/api/reviews/withdraw',{owner,id:first.id,status:'approved'})
  assert.deepEqual((await feed()).items,all.filter(i=>i.v===2))
  await admin('/api/admin/status',{owner,enabled:false})
  assert.deepEqual(await feed(),empty)
  await admin('/api/admin/status',{owner,enabled:true})
  await a('/api/reviews',null,401)
  assert.deepEqual((await feed()).items,all.filter(i=>i.v===2))
  await admin('/api/admin/reviews',{id:second.id,action:'remove',reason:'作者署名需核对'})
  assert.deepEqual(await feed(),empty)
  for (const card of all) await guest('/play/'+card.releaseId,null,404)
})

test('independent remixes, private reports, takedown and author withdrawal survive restart',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'thinkbeyond-review-'))
  // Windows keeps the SQLite files locked until the final server has closed.
  const instances = []
  t.after(async () => {
    for (const app of instances) if (app.server.listening) await close(app.server)
    rmSync(dir,{recursive:true,force:true})
  })
  const file=join(dir,'example.sqlite')
  const initial=await accounts(t,file)
  instances.push(initial)
  const {admin,a,b,guest,owner,other,server}=initial
  const decision=(id,action,reason,code)=>admin('/api/admin/reviews',{id,action,reason},code)
  const {id}=await a('/api/reviews',{owner,release})
  await decision(id,'approve')
  const original=(await a('/api/reviews')).rows[0].url
  const source=(await guest(original)).id
  const remix={...release,author:'纸鸢',source,allow:false,cfg:{...cfg,target:8}}
  const send=(r,code)=>b('/api/reviews',{owner:other,release:r},code)
  const copy=await send(remix)
  await decision(copy.id,'reject','内部退回说明')
  assert.equal((await b('/api/reviews')).rows[0].reason,'内部退回说明')
  await decision(copy.id,'approve',undefined,409)
  const revision=await send({...remix,id:'local-release-2',v:2})
  await decision(revision.id,'approve')
  const link=(await b('/api/reviews')).rows[0].url
  const second=await guest(link)
  assert.equal(second.cfg.target,8)
  assert.equal(second.line[0].author,release.author)
  assert.equal((await guest(original)).cfg.target,12)
  await send({...remix,id:'blocked-child',source:second.id},409)
  const report={id:source,owner:other,reason:'测试举报说明'}
  await guest('/api/reviews/report',report,401)
  await b('/api/reviews/report',report)
  assert.equal((await b('/api/reviews/report',report)).duplicate,true)
  assert.equal((await admin('/api/admin/reviews?filter=reported')).total,1)
  await b('/api/admin/reports?id='+id,null,403)
  const reports=await admin('/api/admin/reports?id='+id)
  assert.equal(reports.rows.length,1)
  assert.equal(reports.rows[0].reason,report.reason)
  assert.ok(!JSON.stringify(await a('/api/reviews')).includes(report.reason))
  await admin('/api/admin/reviews',{id,action:'dismiss',report:reports.rows[0].id})
  assert.equal((await admin('/api/admin/reviews?filter=reported')).total,0)
  const pending=await send({...remix,id:'more-remixes'})
  await decision(id,'remove',' ',400)
  await decision(id,'remove','作者署名需核对')
  await guest(original,null,404)
  await decision(pending.id,'approve',undefined,409)
  await send({...remix,id:'unavailable-source'},409)
  await b('/api/reviews/withdraw',{owner:other,id:pending.id,status:'pending'})
  await b('/api/reviews/withdraw',{owner:other,id:revision.id,status:'approved'})
  await guest(link,null,404)
  await close(server)
  const next=await start(t,file)
  instances.push(next)
  const reader=next.client()
  await reader(original,null,404)
  await reader(link,null,404)
  await reader('/api/login',credentials('测试投稿人'))
  const record=(await reader('/api/reviews')).rows[0]
  assert.equal(record.status,'removed')
  assert.equal(record.reason,'作者署名需核对')
})

test('public work discovery groups versions by owner, project and source, then filters defaults',async t=>{
  const {a,b,admin,guest,owner,other}=await accounts(t)
  const decide=(id,action)=>admin('/api/admin/reviews',{id,action,reason:'测试下架'})
  await require('./work-cases.cjs')({
    send:(release,code)=>a('/api/reviews',{owner,release},code),
    decide,feed:(q,code)=>guest('/api/v1/catalog'+q,null,code),
    play:id=>guest('/play/'+id),
    withdraw:id=>a('/api/reviews/withdraw',{owner,id,status:'approved'}),
    other:async release=>decide((await b('/api/reviews',{owner:other,release})).id,'approve')
  })
  await admin('/api/admin/status',{owner,enabled:false})
  assert.equal((await guest('/api/v1/catalog?view=works')).items.length,1)
})
