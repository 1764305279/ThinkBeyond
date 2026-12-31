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
