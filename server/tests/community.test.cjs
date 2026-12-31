'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const {execFileSync} = require('node:child_process')
const {createApp} = require('../main.cjs')
const checkCommunity = require('./community-cases.cjs')

test('community branches, history and comments with SQLite and real Git',async t=>{
  const {server,store,gameRepo} = createApp({demo:true})
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  t.after(()=>server.close())
  const origin = 'http://127.0.0.1:'+server.address().port
  function client() {
    let session = ''
    return async (path,body,status=200)=>{
      const res = await fetch(origin+'/api/'+path,{headers:{origin,cookie:session,'content-type':'application/json'},
        method:body?'POST':'GET',body:body&&JSON.stringify(body)})
      if (res.headers.has('set-cookie')) session=res.headers.get('set-cookie').split(';')[0]
      assert.equal(res.status,status,path)
      return res.json()
    }
  }
  const api = client()
  const {user} = await api('demo',{})
  await checkCommunity({api,user,guest:client(),
    git:(...args)=>execFileSync('git',['--git-dir='+gameRepo,...args],{encoding:'utf8'}).trim(),
    id:n=>store.one('SELECT public_id FROM reviews WHERE id=?',n).public_id})
})
