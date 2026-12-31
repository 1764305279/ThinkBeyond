'use strict'
const {test} = require('node:test')
const assert = require('node:assert/strict')
const {join} = require('node:path')
const Zip = require('jszip')
const {lab,unpack} = require('./lab.cjs')
const {bundle,sources} = require('./package.cjs')

test('PHP publishing preserves every built-in Web game snapshot and remix permission',()=>{
  const {readFileSync}=require('node:fs')
  const {loadEngine}=require('../library.cjs')
  const {builtInGames}=require('../../work/src/catalog.js')
  const {arcadeSeeds}=require('../../work/src/arcade.js')
  const engine=loadEngine(readFileSync(join(__dirname,'../../outputs/ThinkBeyond.html'),'utf8'))
  const games=[...Object.values(builtInGames(engine)).flat(),...arcadeSeeds]
  const {seeds}=require('../../outputs/service-catalog.json')
  assert.equal(Object.keys(seeds).length,games.length)
  for (const game of games) assert.deepEqual(seeds[game.id],game,game.id)
})

test('install a self-contained admin archive with no local data',async t=>{
  const {php,serve,dir} = await lab(t)
  const cwd=join(dir,'site')
  const bytes=await bundle({sha:'a'.repeat(40),revision:10})
  const zip=await Zip.loadAsync(bytes,{checkCRC32:true})
  const manifest=JSON.parse(await zip.file('app/manifest.json').async('string'))
  assert.equal(manifest.revision,10)
  const expected=['README.md','bootstrap.php','install.php','update.php','public/index.php','app/manifest.json',
    'app/target/release/thinkbeyond-rules'+(process.platform==='win32'?'.exe':''),...sources.map(f=>'app/'+f)]
  assert.deepEqual(Object.keys(zip.files).sort(),expected.sort())
  for (const name of Object.keys(zip.files)) {
    assert.doesNotMatch(name,/\.env|\.sqlite|\.log|config|\.ini|\.pem|\.test|HANDOFF|node_modules|private\/|database\.json|install-code/i)
  }
  await unpack(zip,cwd)
  const demo={TB_DEMO:'1'}
  php(['install.php'],demo,0,cwd)
  php(['install.php'],demo,0,cwd)
  const {origin,api}=await serve(demo,cwd,'public')
  for (const path of ['/','/admin/','/admin/ui.js','/admin/ui.css','/admin/ThinkBeyond.svg']) {
    assert.equal((await fetch(origin+path)).status,200)
  }
  assert.equal((await fetch(origin+'/app/manifest.json')).status,404)
  const login=await api('demo',{})
  assert.equal(login.user.role,'admin')
  assert.equal(login.agents,true)
  assert.equal((await api('admin/agents')).settings.main_role,'lead')
  assert.equal((await api('admin/agents/context?id=lead')).skills.length,4)
  await api('admin/models')
})
