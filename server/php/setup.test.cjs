'use strict'
const {test} = require('node:test')
const assert = require('node:assert/strict')
const {join} = require('node:path')
const {existsSync, readFileSync, renameSync, writeFileSync} = require('node:fs')
const {request} = require('node:http')
const Zip = require('jszip')
const {lab,port,unpack} = require('./lab.cjs')
const {bundle} = require('./package.cjs')
const launch = require('../../work/browser.cjs')

// Model an HTTPS-terminating proxy, forwarding only to a disposable loopback server.
function viaProxy(origin, path, body, source='https://fixture.invalid') {
  return new Promise((resolve,reject)=>{
    const req=request(origin+path,{method:body?'POST':'GET',
      headers:{host:'fixture.invalid',origin:source,'content-type':'application/json'}},res=>{
      res.resume()
      resolve(res.statusCode)
    })
    req.on('error',reject)
    req.end(body && JSON.stringify(body))
  })
}

test('first visit, protected browser install, restart, interrupted activation and closed installer',async t=>{
  const {dir,env,noDatabase,query,php,serve}=await lab(t)
  const cwd=join(dir,'site')
  const root=join(cwd,'private')
  const codePath=join(root,'install-code.txt')
  const saved=join(root,'installed/database.json')
  const zip=await Zip.loadAsync(await bundle({sha:'d'.repeat(40),revision:7}),{checkCRC32:true})
  await unpack(zip,cwd)
  const admin={name:'测试站长',password:'fixture-admin-only'}
  const data={...admin,confirm:admin.password,host:'127.0.0.1',port:env.TB_DB_PORT,
    database:env.TB_DB_NAME,user:env.TB_DB_USER,dbPassword:env.TB_DB_PASSWORD}

  // Even incomplete environment settings must not expose installation on an existing site.
  const configured=await serve({...noDatabase,TB_DB_NAME:'fixture_only'},cwd,'public')
  await configured.api('install',data,409)
  await configured.api('install/check',data,409)
  await configured.stop()
  const site=await serve(noDatabase,cwd,'public')
  await site.api('install',data,403)
  await site.api('setup',admin,503)
  await site.api('catalog',undefined,503)
  const install=await fetch(site.origin+'/install')
  assert.equal(install.status,200)
  assert.equal(install.headers.get('cache-control'),'no-store')
  const code=readFileSync(codePath,'utf8').trim()
  const html=await install.text()
  assert.ok(code.length===32 && !html.includes(code))
  assert.match(html,/环境检测/)
  assert.doesNotMatch(html,/pdo_mysql|proc_open|mbstring|SQLSTATE|PHP 8\.6\./i)
  const input={...data,code}
  await site.api('install/check',undefined,405)
  await site.api('install/check',{code:'invalid'},403)
  const health=await site.api('install/check',{code})
  assert.equal(health.ok,true)
  assert.ok(health.checks.every(row=>row.ok))
  assert.ok(health.checks.some(row=>row.label==='pdo_mysql'))
  const limited=await serve(noDatabase,cwd,'public',['-n','-d','disable_functions=proc_open,putenv'])
  const checks=await limited.api('install/check',{code})
  assert.equal(checks.ok,false)
  assert.ok(checks.checks.some(row=>row.label==='proc_open' && !row.ok))
  assert.ok(checks.checks.some(row=>row.label==='pdo_mysql' && !row.ok))
  await limited.api('install',input,503)
  await limited.stop()
  const checkDb=(override={},status=200)=>site.api('install/check',{...input,...override},status)
  const missing=await checkDb()
  assert.equal(missing.database.state,'missing')
  assert.match(missing.database.version,/^(5\.7|8\.\d+)\.\d+$/)
  const wrong=await checkDb({dbPassword:'wrong-fixture'},400)
  assert.equal(wrong.code,'mysql_auth')
  const offline=await checkDb({port:String(await port())},400)
  assert.equal(offline.code,'mysql_connect')
  for (const result of [health,checks,wrong,offline,missing]) {
    const output=JSON.stringify(result)
    for (const value of [code,data.dbPassword,admin.password,'SQLSTATE','fixture','127.0.0.1',dir,'wrong-fixture']) {
      assert.ok(!output.includes(JSON.stringify(value).slice(1,-1)),'installation diagnostics must be redacted')
    }
  }
  const readonly={database:'fixture_readonly',user:'fixture_reader'}
  query('CREATE DATABASE fixture_readonly',{TB_DB_NAME:'information_schema'})
  assert.equal((await checkDb(readonly)).database.state,'empty')
  const denied=await site.api('install',{...input,...readonly},400)
  assert.equal(denied.code,'mysql_permission')
  assert.match(denied.error,/建表/)
  assert.equal(query('SHOW TABLES',{TB_DB_NAME:readonly.database}),'[]')
  assert.equal((await checkDb({user:'fixture_reader',database:'fixture_other'},400)).code,'mysql_permission')
  const post=body=>fetch(site.origin+'/api/install',{method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify(body)})
  assert.equal((await post(input)).status,403)
  await site.api('install',{...input,code:'incorrect-fixture'},403)
  await site.api('install',{...input,host:'invalid;host'},400)
  await site.api('install',{...input,port:'65536'},400)
  await site.api('install',{...input,name:'x'},400)
  await site.api('install',{...input,database:'invalid-db'},400)
  assert.equal(existsSync(saved),false)
  assert.equal(query("SELECT COUNT(*) FROM schemata WHERE schema_name='tb_live_test'",
    {TB_DB_NAME:'information_schema'}),'[[0]]')
  query('CREATE DATABASE fixture_existing',{TB_DB_NAME:'information_schema'})
  const old={TB_DB_NAME:'fixture_existing'}
  php(['install.php'],old,0,cwd)
  await checkDb({database:old.TB_DB_NAME},409)
  await site.api('install',{...input,database:old.TB_DB_NAME},400)
  assert.equal(query('SELECT COUNT(*) FROM accounts',old),'[[0]]')

  const browser=await launch()
  try {
    const page=await browser.newPage({viewport:{width:1280,height:830}})
    page.setDefaultTimeout(10000)
    await page.goto(site.origin+'/')
    await page.getByRole('heading',{name:'安装管理后台'}).waitFor()
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    await page.setViewportSize({width:375,height:812})
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    const field=key=>page.locator('input[name="'+key+'"]')
    for (const [key,value] of Object.entries(input)) await field(key).fill(value)
    await page.locator('#checks').filter({hasText:'pdo_mysql'}).waitFor()
    await page.getByRole('button',{name:'检测数据库'}).click()
    await page.locator('#database-status').filter({hasText:'尚未创建'}).waitFor()
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    assert.equal(query("SELECT COUNT(*) FROM schemata WHERE schema_name='tb_live_test'",
      {TB_DB_NAME:'information_schema'}),'[[0]]')
    const button=page.getByRole('button',{name:'安装并进入后台'})
    const alert=page.getByRole('alert')
    await field('confirm').fill('mismatched-fixture')
    await button.click()
    await alert.filter({hasText:'不一致'}).waitFor()
    await field('confirm').fill(admin.password)
    await field('dbPassword').fill('invalid-fixture')
    await button.click()
    await alert.filter({hasText:'认证失败'}).waitFor()
    assert.equal(existsSync(saved),false)
    assert.equal(existsSync(join(root,'pending/database.json')),false)
    await field('dbPassword').fill(data.dbPassword)
    // Creating the schema on a busy test host can take longer than a normal UI action.
    await Promise.all([page.waitForURL(site.origin+'/admin/',{timeout:60000}),button.click()])
    await page.locator('a[href="#overview"]').waitFor({state:'attached'})
    assert.equal(await page.evaluate(async()=> (await (await fetch('/api/catalog')).json()).user.role),'admin')
  } finally {
    await browser.close()
  }
  assert.equal(existsSync(codePath),false)
  assert.ok(existsSync(saved))
  assert.ok(!readFileSync(saved,'utf8').includes(admin.password))
  assert.equal(query('SELECT COUNT(*) FROM models'),'[[3]]')
  assert.equal(query("SELECT COUNT(*) FROM accounts WHERE role='admin'"),'[[1]]')
  await site.api('install',input,409)
  await site.api('install/check',{code},409)
  await site.api('setup',admin,403)
  for (const path of ['/private/installed/database.json','/private/install-code.txt','/install.php']) {
    assert.equal((await fetch(site.origin+path)).status,404)
  }
  await site.stop()

  php(['install.php','--upgrade'],noDatabase,0,cwd)
  const restarted=await serve(noDatabase,cwd,'public')
  assert.equal((await restarted.api('catalog')).setup,false)
  await restarted.api('login',admin)
  await restarted.api('admin/overview')
  assert.equal((await fetch(restarted.origin+'/install')).status,409)
  renameSync(saved,saved+'.backup')
  await restarted.api('catalog',undefined,503)
  await restarted.api('install',input,409)
  renameSync(saved+'.backup',saved)
  await restarted.stop()

  // Simulate a process stop after the database commit but before publishing the directory.
  renameSync(join(root,'installed'),join(root,'pending'))
  const entry=join(cwd,'public/index.php')
  writeFileSync(entry,readFileSync(entry,'utf8').replace('<?php',"<?php\ndefine('TB_SITE_ORIGIN','https://fixture.invalid');"))
  const remote=await serve({...noDatabase,WEFT_ORIGIN:'https://unused.invalid'},cwd,'public',['-d','disable_functions=putenv'])
  assert.equal((await fetch(remote.origin+'/')).status,403)
  assert.equal(await viaProxy(remote.origin,'/admin/'),200)
  const retry={...input,code:readFileSync(codePath,'utf8').trim()}
  assert.equal(await viaProxy(remote.origin,'/api/install/check',retry,'http://fixture.invalid'),403)
  assert.equal(await viaProxy(remote.origin,'/api/install/check',retry),200)
  assert.equal(await viaProxy(remote.origin,'/api/install',retry,'http://fixture.invalid'),403)
  assert.equal(await viaProxy(remote.origin,'/api/install',{...retry,name:'另一站长'}),409)
  assert.equal(await viaProxy(remote.origin,'/api/install',retry),200)
  assert.equal(await viaProxy(remote.origin,'/api/install',retry),409)
  assert.equal(query('SELECT COUNT(*) FROM accounts'),'[[1]]')

  // Two PHP workers share one deployment. Only one administrator may win the first submit.
  const parallel=join(dir,'parallel')
  await unpack(zip,parallel)
  const proxyEnv={...noDatabase,WEFT_ORIGIN:'https://fixture.invalid'}
  const workers=await Promise.all([serve(proxyEnv,parallel,'public'),serve(proxyEnv,parallel,'public')])
  assert.equal(await viaProxy(workers[0].origin,'/'),200)
  const race={...input,database:'fixture_race',code:readFileSync(join(parallel,'private/install-code.txt'),'utf8').trim()}
  const results=await Promise.all(workers.map(({origin},i)=>viaProxy(origin,'/api/install',{...race,name:'站长'+i})))
  assert.deepEqual(results.sort(),[200,409])
  assert.equal(query("SELECT COUNT(*) FROM accounts WHERE role='admin'",{TB_DB_NAME:race.database}),'[[1]]')
  assert.equal(await viaProxy(workers[0].origin,'/api/install',race),409)
})
