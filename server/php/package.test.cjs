'use strict'
const {test} = require('node:test')
const assert = require('node:assert/strict')
const {join} = require('node:path')
const Zip = require('jszip')
const {lab,unpack} = require('./lab.cjs')
const {bundle,sources} = require('./package.cjs')

test('service catalog preserves the offline titles, credits and remix permissions',()=>{
  const {seedData} = require('../../work/src/catalog.js')
  const {seeds} = require('../../outputs/service-catalog.json')
  assert.deepEqual(Object.keys(seeds).sort(),seedData.map(row=>row[0]).sort())
  for(const [id, , title, author, ...fields] of seedData) {
    assert.deepEqual(seeds[id],{id,title,author,allow:fields.at(-1),v:1,line:[]})
  }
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
  assert.equal((await api('demo',{})).user.role,'admin')
  await api('admin/models')
})
