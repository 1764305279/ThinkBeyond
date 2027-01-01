'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const {execFileSync} = require('node:child_process')
const {lab} = require('./lab.cjs')
const checkCommunity = require('../tests/community-cases.cjs')

test('PHP community branches, history and comments on real MySQL and Git', async t=>{
  const {env,php,serve,query} = await lab(t)
  const settings = {TB_DEMO:'1',TB_DB_NAME:'tb_demo_community'}
  php(['server/php/install.php'],settings)
  const {api} = await serve(settings)
  const {api:guest} = await serve(settings)
  const {user} = await api('demo',{})
  await checkCommunity({api,guest,user,
    git:(...args)=>execFileSync('git',['--git-dir='+env.TB_GAME_GIT,...args],{encoding:'utf8'}).trim(),
    id:n=>JSON.parse(query('SELECT public_id FROM reviews WHERE id='+n,settings))[0][0]})
})

test('PHP catalog groups only public versions and rechecks their status',async t=>{
  const {php,serve}=await lab(t)
  const settings={TB_DEMO:'1',TB_DB_NAME:'tb_demo_catalog'}
  php(['server/php/install.php'],settings)
  const {api,origin}=await serve(settings)
  const {api:guest}=await serve(settings)
  const {user:{id:owner}}=await api('demo',{})
  await require('../tests/work-cases.cjs')({
    send:(release,code)=>api('reviews',{owner,release},code),
    decide:(id,action)=>api('admin/reviews',{id,action,reason:'测试下架'}),
    feed:(q,code)=>guest('v1/catalog'+q,undefined,code),
    play:async id=>{
      const html=await (await fetch(origin+'/play/'+id)).text()
      return JSON.parse(html.match(/id="gift">([^<]+)<\/script>/)[1])
    },
    withdraw:id=>api('reviews/withdraw',{owner,id,status:'approved'})
  })
})
