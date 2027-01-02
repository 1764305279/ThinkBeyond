'use strict'
const {test} = require('node:test')
const assert = require('node:assert/strict')
const {join} = require('node:path')
const Zip = require('jszip')
const {lab,unpack} = require('./lab.cjs')
const {bundle,sources} = require('./package.cjs')
const {checkDownload,checkEntry} = require('./package-limits.cjs')
const {execFileSync} = require('node:child_process')

// Exercise the PHP updater's actual limits, including both large HTML pages.
function checkUpdateSizes(download, entries, checksums=16384) {
  execFileSync('php', ['-r', String.raw`
    namespace ThinkBeyond;
    require 'updates.php';
    [$download, $entries, $checksums] = json_decode(stream_get_contents(STDIN), true, flags: JSON_THROW_ON_ERROR);
    if (!validUpdateAssetSize(ADMIN_ASSET, $download)) exit(1);
    if (!validUpdateAssetSize(CHECKSUMS, $checksums)) exit(3);
    $total = 0;
    foreach ($entries as [$name, $size]) {
        $total += $size;
        if (!validUpdateEntrySize($name, $size, $total)) exit(2);
    }
  `], {cwd:__dirname, input:JSON.stringify([download,entries,checksums]), stdio:'pipe'})
}

test('updater accepts full pages and rejects excess download, entry and total sizes',()=>{
  const mib=1024**2
  const pages=['outputs/ThinkBeyond.html','outputs/ThinkBeyond-Service.html']
  const full=pages.map(name=>[name,64*mib])
  const rules=['target/release/thinkbeyond-rules','target/release/thinkbeyond-rules.exe']
  const maximum=[...full,...rules.map(name=>[name,16*mib])]
  for (const size of [1,64*mib+1,67_272_056,96*mib]) {
    checkUpdateSizes(size,maximum)
    checkDownload(size)
  }
  let total=0
  for (const [name,size] of maximum) checkEntry(name,size,total+=size)
  for (const size of [0,96*mib+1]) {
    assert.throws(()=>checkUpdateSizes(size,[]),{status:1})
    assert.throws(()=>checkDownload(size),/Admin archive/)
  }
  for (const size of [0,16385]) {
    assert.throws(()=>checkUpdateSizes(1,[],size),{status:3})
  }
  for (const entries of [ ...pages.map(name=>[[name,64*mib+1]]), [['server/php/core.php',16*mib+1]],
    [[pages[1],0]], [...maximum,['server/php/core.php',1]]]) {
    assert.throws(()=>checkUpdateSizes(1,entries),{status:2})
    const [name,size]=entries.at(-1)
    assert.throws(()=>checkEntry(name,size,entries.reduce((sum,entry)=>sum+entry[1],0)),/Admin content/)
  }
})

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
  const entries=[]
  for (const name of Object.keys(manifest.files)) {
    const data=await zip.file('app/'+name).async('nodebuffer')
    entries.push([name,data.length])
  }
  checkUpdateSizes(bytes.length,entries)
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
