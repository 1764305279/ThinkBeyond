'use strict'
const {test} = require('node:test')
const assert = require('node:assert/strict')
const {createHash} = require('node:crypto')
const {spawn,spawnSync} = require('node:child_process')
const {once} = require('node:events')
const {readFileSync,existsSync} = require('node:fs')
const {join} = require('node:path')
const http = require('node:http')
const net = require('node:net')
const Zip = require('jszip')
const {lab,unpack} = require('./lab.cjs')
const {bundle} = require('./package.cjs')
const launch = require('../../work/browser.cjs')
const hash = bytes=>createHash('sha256').update(bytes).digest('hex')

async function listen(t,server) {
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>server.close())
  return server.address().port
}

test('PHP-FPM needs an explicit CLI and reports configuration failures before staging',()=>{
  function probe(path) {
    const source=String.raw`
      namespace ThinkBeyond;
      const PHP_SAPI='fpm-fcgi';
      require 'server/php/core.php';
      require 'server/php/updates.php';
      if ($argv[1]==='valid') putenv('TB_PHP_CLI='.PHP_BINARY);
      try { checkUpdateCli(); echo 'ready'; }
      catch (Problem $error) { echo $error->status.' '.$error->getMessage(); }`
    const result=spawnSync('php',['-r',source,'--',path],{
      env:{...process.env,TB_PHP_CLI:path},windowsHide:true,encoding:'utf8',timeout:10000})
    assert.equal(result.status,0,'PHP-FPM configuration probe')
    return result.stdout
  }
  assert.match(probe(''),/^503 .*TB_PHP_CLI.*PHP-FPM/)
  assert.match(probe('missing-example-php-cli'),/^503 .*TB_PHP_CLI/)
  assert.equal(probe('valid'),'ready')
})

test('upgrade entries enforce positive sizes and inclusive file and total limits',()=>{
  const source=String.raw`
    namespace ThinkBeyond;
    require 'server/php/core.php';
    require 'server/php/updates.php';
    $mib=1024*1024;
    foreach ([[64*$mib,128*$mib],[64*$mib+1,0],[1,192*$mib],[0,0]] as [$size,$total]) {
        try { echo updateEntryTotal($size,$total)."\n"; }
        catch (Problem $error) { echo $error->status."\n"; }
    }`
  const result=spawnSync('php',['-r',source],{windowsHide:true,encoding:'utf8',timeout:10000})
  assert.equal(result.status,0)
  assert.deepEqual(result.stdout.trim().split(/\s+/).map(Number),[192*1024*1024,502,502,502])
})

// The injected transport exists only in this test process. Production URLs are fixed.
const exercise = String.raw`
namespace ThinkBeyond;
require 'bootstrap.php';
require TB_APP.'/server/php/core.php';
require TB_APP.'/server/php/updates.php';
ready();
$send = function($url,$headers,$policy,$limit) {
    if (str_starts_with($url,GITHUB_API.'/')) {
        $path = substr($url,strlen(GITHUB_API));
    } elseif ($url === 'https://release-assets.githubusercontent.com/fixture') {
        $path = '/fixture';
    } else {
        exit(3);
    }
    return updateRequest('http://127.0.0.1:'.getenv('MOCK_PORT').$path,$headers,$policy,$limit);
};
$op=$argv[1];
if ($op==='locked') {
    $lock=fopen('update.lock','c');
    flock($lock,LOCK_EX);
    $op='install';
}
try {
    $events=[];
    $progress=static function(int $percent,string $stage) use (&$events) { $events[]=[$percent,$stage]; };
    $result=updateService($op,$op==='scheduled'?null:1,$argv[2],$send,$op==='install'?$progress:null);
    echo encode($result+['events'=>$events]);
} catch (Problem $e) {
    echo encode(['status'=>'error-'.$e->status,'code'=>$e->tag,'message'=>$e->getMessage()]);
}
`

test('private releases, proxy, lock, validation, scheduled and manual upgrades preserve data',async t=>{
  const {dir,php,serve,env,query,noDatabase}=await lab(t)
  const cwd=join(dir,'admin')
  const initial='a'.repeat(40)
  const zip=await Zip.loadAsync(await bundle({sha:initial,revision:101}))
  await unpack(zip,cwd)
  const admin={name:'测试管理',password:'example-admin-only'}
  const setup=await serve(noDatabase,cwd,'public')
  assert.equal((await fetch(setup.origin+'/')).status,200)
  await setup.api('install',{...admin,confirm:admin.password,host:'127.0.0.1',port:env.TB_DB_PORT,
    database:env.TB_DB_NAME,user:env.TB_DB_USER,dbPassword:env.TB_DB_PASSWORD,
    code:readFileSync(join(cwd,'private/install-code.txt'),'utf8').trim()})
  await setup.stop()
  php(['update.php'],noDatabase,0,cwd)
  const {api,origin}=await serve(noDatabase,cwd,'public')
  await api('admin/update-check',{},401)
  await api('login',admin)
  const viewer=await serve(noDatabase,cwd,'public')
  const creator={name:'测试用户',password:'example-user-only'}
  await api('admin/create-user',{...creator,gift:0})
  await viewer.api('login',creator)
  assert.equal((await api('admin/updates')).phpCliConfigured,true)
  await viewer.api('admin/updates',undefined,403)
  await viewer.api('admin/update-install',{},403)
  await viewer.api('admin/updates',{},403)
  const settings={revision:1,host:'127.0.0.1',port:1080,automatic:false}
  const auth={proxyUser:'fixture-user',proxyPassword:' dummy:password@only '}
  const proxyFile=join(cwd,'private','update-proxy.json')
  await api('admin/updates',{...settings,host:'socks5://localhost'},400)
  await api('admin/updates',{...settings,port:70000},400)
  for (const invalid of [{proxyType:'https'},{proxyUser:auth.proxyUser},{proxyPassword:auth.proxyPassword},
    {...auth,host:'',port:0},{...auth,clearProxyAuth:true},{...auth,proxyType:'http',proxyUser:'x:y'},
    {...auth,proxyUser:'bad\nuser'},{...auth,proxyPassword:'密'.repeat(86)}]) {
    await api('admin/updates',{...settings,...invalid},400)
  }
  assert.equal(existsSync(proxyFile),false)
  const privateToken='fixture-private-token-only'
  const replacementToken='fixture-private-replacement-only'
  await api('admin/updates',{...settings,host:'',port:0,githubToken:privateToken})
  let configured=await api('admin/updates')
  assert.equal(configured.authorized,true)
  assert.equal(configured.tokenSource,'private')
  assert.equal(JSON.stringify(configured).includes(privateToken),false)
  assert.equal(readFileSync(join(cwd,'private','github-token'),'utf8').trim(),privateToken)
  settings.revision=configured.revision
  await api('admin/updates',{...settings,host:'',port:0,githubToken:replacementToken})
  configured=await api('admin/updates')
  assert.equal(configured.tokenSource,'private')
  assert.equal(readFileSync(join(cwd,'private','github-token'),'utf8').trim(),replacementToken)
  settings.revision=configured.revision
  const browser=await launch()
  try {
    const page=await browser.newPage({viewport:{width:390,height:844}})
    page.setDefaultTimeout(8000)
    await page.goto(origin+'/admin/#updates')
    await page.locator('#access [name=name]').fill(admin.name)
    await page.locator('#access [name=password]').fill(admin.password)
    await page.locator('#access button').click()
    await page.locator('#updates').waitFor()
    assert.ok(await page.getByText('当前版本 · r101').isVisible())
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    assert.ok(await page.locator('.cli-help summary').isVisible())
    const initialSize=page.viewportSize()
    const help=page.locator('.cli-help')
    const wasOpen=await help.evaluate(el=>el.open)
    if(!wasOpen)await help.locator('summary').click()
    assert.ok(await help.locator('ol').isVisible())
    const downloads=page.locator('.download-card')
    assert.equal(await downloads.locator('a').getAttribute('href'),'/download')
    assert.ok(await downloads.locator('[data-do="syncDownloads"]').isVisible())
    for(const width of [1440,1141,768,320]){
      await page.setViewportSize({width,height:850})
      const [release,download,settings]=await Promise.all(
        ['.release-card','.download-card','#updates'].map(selector=>page.locator(selector).boundingBox()))
      assert.equal(release.x,download.x)
      assert.equal(release.width,download.width)
      assert.ok(release.y+release.height<download.y)
      if(width>1140)assert.ok(download.x+download.width<settings.x)
      else assert.ok(download.y+download.height<settings.y)
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth &&
        [...document.querySelectorAll('.cli-help,.cli-help code,.download-card')].every(
          el=>el.scrollWidth<=el.clientWidth+1)))
    }
    await page.setViewportSize(initialSize)
    if(!wasOpen)await help.locator('summary').click()
    assert.match(await page.locator('.cli-help').textContent(),/env\[TB_PHP_CLI\] = \/www\/server\/php\/86\/bin\/php/)
    const field=name=>page.locator('#updates [name='+name+']')
    const link=page.locator('#updates label:has([name=githubToken]) + p a')
    assert.equal(await link.getAttribute('href'),'https://github.com/settings/personal-access-tokens/new')
    assert.equal(await link.getAttribute('rel'),'noopener noreferrer')
    assert.equal(await field('proxyType').inputValue(),'socks5')
    assert.equal(await field('proxyPassword').getAttribute('type'),'password')
    const blocked=await listen(t,net.createServer(socket=>socket.destroy()))
    await field('proxyType').selectOption('http')
    for(const [name,value] of Object.entries({...auth,host:settings.host,port:String(blocked)})) await field(name).fill(value)
    await page.locator('#updates button').click()
    await field('clearProxyAuth').waitFor()
    assert.equal(await field('proxyType').inputValue(),'http')
    for(const name of ['proxyUser','proxyPassword','githubToken']) assert.equal(await field(name).inputValue(),'')
    // Exercise the actual PHP stream through a loopback proxy that refuses the download.
    const stream=await page.request.post(origin+'/api/admin/update-install',{
      headers:{Origin:origin,Accept:'application/x-ndjson'},data:{sha:'b'.repeat(40)}})
    assert.match(stream.headers()['content-type'],/^application\/x-ndjson/)
    assert.equal(stream.headers()['x-accel-buffering'],'no')
    const frames=(await stream.text()).trim().split('\n').map(line=>JSON.parse(line))
    assert.equal(frames[0].progress,5)
    assert.ok(frames.at(-1).error)
    assert.ok(!frames.some(frame=>frame.status==='installed'))
    // A second check must also remove any install button left by the first.
    const check=page.locator('[data-do="checkUpdate"]')
    const install=page.locator('#update-action button')
    let response={status:'available',available:true,revision:102,tag:'main-bbbbbbbbbbbb',sha:'b'.repeat(40)}
    let resume
    const pending=new Promise(resolve=>{resume=resolve})
    await page.route('**/api/admin/update-check',async route=>{
      await pending
      await route.fulfill({json:response})
    })
    const progress=page.getByRole('progressbar')
    assert.equal(await progress.count(),0)
    await check.click()
    await progress.waitFor()
    assert.equal(await progress.getAttribute('value'),null)
    assert.ok(await check.isDisabled())
    resume()
    await install.waitFor()
    assert.equal(await progress.count(),0)
    page.on('dialog',dialog=>dialog.accept())
    // Simulate a slow PHP-FPM response, including split UTF-8 and batched frames.
    await page.evaluate(()=>{
      const original=window.fetch
      window.fetch=async (url,options)=>{
        if(!url.endsWith('/update-install'))return original(url,options)
        if(options.headers.Accept!=='application/x-ndjson')throw new Error('stream not requested')
        const body=new ReadableStream({start(controller){
          window.sendUpdate=(text,end)=>{
            const bytes=new TextEncoder().encode(text)
            controller.enqueue(bytes.slice(0,24))
            controller.enqueue(bytes.slice(24))
            if(end)controller.close()
          }
        }})
        return new Response(body,{headers:{'Content-Type':'application/x-ndjson; charset=utf-8'}})
      }
    })
    const send=(events,end=false)=>page.evaluate(([events,end])=>{
      window.sendUpdate(events.map(event=>JSON.stringify(event)).join('\n')+'\n',end)
    },[events,end])
    await install.click()
    await progress.waitFor()
    await send([{progress:5,stage:'正在核对正式版'},{progress:48,stage:'正在下载更新包'}])
    await page.getByText('48%',{exact:true}).waitFor()
    assert.equal(await progress.getAttribute('value'),'48')
    assert.ok(await page.getByText('正在下载更新包',{exact:true}).isVisible())
    assert.ok(await page.locator('#updates button').isDisabled())
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    await send([{error:'模拟校验失败'}],true)
    await page.getByText('模拟校验失败',{exact:true}).waitFor()
    assert.equal(await progress.count(),0)
    assert.ok(await check.isEnabled())
    assert.ok(await page.locator('#updates button').isEnabled())
    await check.click()
    await install.click()
    await send([{progress:96,stage:'正在切换版本'}],true)
    await page.locator('#update-status').filter({hasText:'未确认'}).waitFor()
    assert.ok(await check.isEnabled())
    await check.click()
    await install.waitFor()
    for (const message of ['正式版 main-bbbbbbbbbbbb 未提供管理后台包。已保留当前版本，请等待兼容的正式版。',
      '正式版 main-bbbbbbbbbbbb 与当前后台的版本历史已分叉。已保留当前版本，请等待包含当前提交的正式版。']) {
      response={status:'unavailable',available:false,message}
      await check.click()
      await page.getByText(message,{exact:true}).waitFor()
      assert.equal(await install.count(),0)
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    }
    await page.setViewportSize({width:1280,height:850})
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    response={status:'available',available:true,revision:102,tag:'main-bbbbbbbbbbbb',sha:'b'.repeat(40)}
    await check.click()
    await install.click()
    const reloaded=page.waitForEvent('load')
    await send([{progress:96,stage:'正在切换版本'},{status:'installed'}],true)
    await page.getByText('100%',{exact:true}).waitFor()
    await reloaded
    await check.waitFor()
    assert.equal(await progress.count(),0)
    // Simulate the first page load after an updater that only switched the application.
    let repairs=0
    await page.route('**/api/admin/updates*',async route=>{
      const original=await route.fetch()
      await route.fulfill({response:original,json:{...await original.json(),downloadsPending:true}})
    })
    await page.route('**/api/admin/sync-downloads',async route=>{
      repairs++
      assert.equal(route.request().postDataJSON().sha,initial)
      await route.fulfill({status:502,json:{error:'安装包尚未齐备'}})
    })
    await page.reload()
    await page.locator('#update-status').filter({hasText:'请点击「同步安装包」重试'}).waitFor({timeout:8000})
    assert.equal(repairs,1)
    assert.ok(await page.locator('[data-do="syncDownloads"]').isEnabled())
  } finally {await browser.close()}
  const formSaved=await api('admin/updates')
  assert.equal(formSaved.proxyType,'http')
  assert.equal(formSaved.proxyAuthenticated,true)
  for (const value of Object.values(auth)) assert.ok(!JSON.stringify(formSaved).includes(value))
  await api('admin/updates',{...settings,clearToken:true,clearProxyAuth:true},409)
  assert.ok((await api('admin/updates')).proxyAuthenticated)
  await api('admin/updates',{...settings,proxyType:'http',revision:formSaved.revision})
  assert.equal((await api('admin/updates')).proxyAuthenticated,false)
  await api('admin/updates',{...settings,host:'',port:0,revision:formSaved.revision+1})
  assert.equal(existsSync(proxyFile),false)
  settings.revision=(await api('admin/updates')).revision
  query('UPDATE accounts SET balance=44 WHERE id=1')
  let sha='b'.repeat(40)
  let bytes=await bundle({sha,revision:102})
  let mode='ok',requests=0,tunnels=0,leaks=0,authorized=0,comparisons=0,downloads=0
  const apiServer=http.createServer((req,res)=>{
    requests++
    if(req.headers['proxy-authorization']) leaks++
    const tag='main-'+sha.slice(0,12)
    const packages=['ThinkBeyond.exe','ThinkBeyond-Player-debug.apk']
    const samples=packages.map(name=>Buffer.from('fixture-'+name+'-'+tag))
    const sums=Buffer.from((mode==='checksum'?'0'.repeat(64):hash(bytes))+'  ThinkBeyond-Admin.zip\n'+
      packages.map((name,i)=>hash(samples[i])+'  '+name+'\n').join(''))
    const asset=(name,id,data)=>({name,id,size:data.length,state:'uploaded',digest:'sha256:'+hash(data)})
    const assets=[asset('SHA256SUMS.txt',1,sums),asset('ThinkBeyond-Admin.zip',2,bytes)]
    if(mode==='max-archive') assets[1].size=64*1024*1024
    if(mode==='oversize-archive') assets[1].size=64*1024*1024+1
    if(mode==='oversize-sums') assets[0].size=16385
    if(mode==='missing') assets.pop()
    if(mode==='no-sums') assets.shift()
    if(mode==='duplicate') assets.push(assets[1])
    if(mode==='bad-digest') assets[1].digest=null
    if(['ok','broken-apk'].includes(mode))packages.forEach((name,i)=>assets.push(asset(name,3+i,samples[i])))
    if(mode==='broken-apk')samples[1][0]^=1
    if(req.url.startsWith('/releases/assets/')) downloads++
    if(mode==='unauthorized'||mode==='unreachable') {
      res.writeHead(mode==='unauthorized'?401:503); res.end(); return
    }
    if(req.url==='/fixture') {
      if(req.headers.authorization) leaks++
      if(mode==='offline') {res.writeHead(503);res.end();return}
      res.end(mode==='corrupt'?Buffer.alloc(bytes.length):bytes)
      return
    }
    if(!['Bearer local-test-only','Bearer '+privateToken,'Bearer '+replacementToken].includes(req.headers.authorization)||mode==='denied') {
      res.writeHead(403); res.end(); return
    }
    authorized++
    if(req.url==='/releases/latest') res.end(JSON.stringify({target_commitish:sha,tag_name:tag,
      body:'Windows 版 0.3.'+(sha.startsWith('b')?42:43)+' 请下载 ThinkBeyond.exe 安装。',draft:false,prerelease:false,assets:mode==='empty'?[]:assets}))
    else if(req.url==='/git/ref/tags/'+tag) res.end(JSON.stringify({object:{sha:mode==='tag'?initial:sha}}))
    else if(req.url.startsWith('/compare/')) {
      comparisons++
      const status=({old:'behind',missing:'diverged',fork:'diverged',unknown:'unknown'})[mode]||'ahead'
      res.end(JSON.stringify({status,ahead_by:mode==='invalid-count'?0:1}))
    }
    else if(req.url==='/releases/assets/1') res.end(sums)
    else if(/^\/releases\/assets\/[345]$/.test(req.url)) res.end(samples[+req.url.at(-1)-3])
    else if(req.url==='/releases/assets/2') {
      res.writeHead(302,{Location:mode==='redirect'?'https://example.invalid/test':'https://release-assets.githubusercontent.com/fixture'})
      res.end()
    } else {res.writeHead(404);res.end()}
  })
  const direct=await listen(t,apiServer)
  let httpTunnels=0,requireAuth=false
  const httpProxy=http.createServer()
  httpProxy.on('connect',(req,socket)=>{
    if(req.headers.authorization) leaks++
    const expected=requireAuth?'Basic '+Buffer.from(auth.proxyUser+':'+auth.proxyPassword).toString('base64'):undefined
    if(req.url!=='127.0.0.1:'+direct || req.headers['proxy-authorization']!==expected) {
      socket.end('HTTP/1.1 407 Proxy Authentication Required\r\nConnection: close\r\n\r\n')
      return
    }
    httpTunnels++
    socket.write('HTTP/1.1 200 Connection Established\r\n\r\n')
    apiServer.emit('connection',socket)
  })
  const httpPort=await listen(t,httpProxy)
  // This fake SOCKS5 endpoint can only hand a loopback connection to the fixture.
  const proxy=net.createServer(socket=>{
    socket.once('data',greeting=>{
      if(greeting[0]!==5)return socket.destroy()
      const tunnel=connect=>{
        if(connect[1]!==1 || connect.readUInt16BE(connect.length-2)!==direct)return socket.destroy()
        tunnels++
        socket.write(Buffer.from([5,0,0,1,127,0,0,1,0,0]))
        apiServer.emit('connection',socket)
      }
      socket.write(Buffer.from([5,requireAuth?2:0]))
      if(!requireAuth)return socket.once('data',tunnel)
      socket.once('data',login=>{
        const user=Buffer.from(auth.proxyUser),pass=Buffer.from(auth.proxyPassword)
        if(!login.equals(Buffer.concat([Buffer.from([1,user.length]),user,Buffer.from([pass.length]),pass]))) {
          return socket.destroy()
        }
        socket.write(Buffer.from([1,0]))
        socket.once('data',tunnel)
      })
    })
  })
  const proxyPort=await listen(t,proxy)
  async function run(action,expected,token='local-test-only') {
    const childEnv={...env,...noDatabase,MOCK_PORT:String(direct)}
    if (token !== null) childEnv.TB_GITHUB_TOKEN=token
    const child=spawn('php',['-r',exercise,'--',action,sha],{cwd,windowsHide:true,env:childEnv,stdio:['ignore','pipe','pipe']})
    let out='',err=''
    child.stdout.on('data',chunk=>out+=chunk)
    child.stderr.on('data',chunk=>err+=chunk)
    const [code]=await once(child,'close')
    const kind=err.match(/(?:Uncaught )?[\w\\]*Error|SQLSTATE\[\w+\]|Warning|Fatal/)?.[0]||''
    assert.equal(code,0,mode+' '+action+' '+kind)
    const result=JSON.parse(out)
    assert.equal(result.status,expected,mode+' '+action)
    assert.ok(!('assets' in result))
    return result
  }
  async function checkUnavailable(action) {
    for (const [scenario,reason,explanation] of [
      ['missing','missing_package',/未提供管理后台包/],
      ['empty','missing_package',/未提供管理后台包/],
      ['fork','diverged',/历史已分叉/],
    ]) {
      mode=scenario
      const before={comparisons,downloads}
      const result=await run(action,action==='install'?'error-409':'unavailable',null)
      assert.equal(result.reason??result.code,reason)
      assert.match(result.message,explanation)
      if(action!=='install') assert.equal(result.available,false)
      assert.equal(comparisons-before.comparisons,scenario==='fork'?1:0)
      assert.equal(downloads,before.downloads)
    }
  }
  await run('scheduled','disabled')
  await run('locked','error-409')
  assert.equal(requests,0)
  await run('check','available',null)
  assert.equal(tunnels,0)
  mode='max-archive'
  await run('check','available',null)
  for(mode of ['oversize-archive','oversize-sums']) await run('check','error-502',null)
  await checkUnavailable('check')
  await checkUnavailable('install')
  assert.equal(existsSync(join(cwd,'current')),false)
  assert.equal(downloads,0)
  for (const [scenario,code] of Object.entries({unauthorized:'github_auth',denied:'github_access',unreachable:'github_http'})) {
    mode=scenario
    assert.equal((await run('check','error-502')).code,code)
  }
  for(const [scenario,status] of Object.entries({old:'current',denied:'error-502',unknown:'error-502',
    'no-sums':'error-502',duplicate:'error-502','bad-digest':'error-502','invalid-count':'error-502',
    tag:'error-502',offline:'error-502',corrupt:'error-502',checksum:'error-502',redirect:'error-502'})) {
    mode=scenario
    await run('install',status)
    assert.equal(existsSync(join(cwd,'current')),false)
  }
  mode='ok'
  const valid=bytes
  const wrong=await Zip.loadAsync(bytes)
  wrong.file('app/server/php/core.php','changed')
  bytes=await wrong.generateAsync({type:'nodebuffer'})
  await run('install','error-502')
  assert.equal(existsSync(join(cwd,'current')),false)
  bytes=valid
  const {events,downloadsSynced}=await run('install','installed')
  assert.equal(downloadsSynced,true)
  const downloadsIndex=async()=> (await fetch(origin+'/download/index.json')).json()
  assert.equal((await downloadsIndex()).tag,'main-'+sha.slice(0,12))
  const percentages=events.map(([value])=>value)
  assert.deepEqual(percentages,[...new Set(percentages)].sort((a,b)=>a-b))
  assert.ok(percentages.every(value=>value>0 && value<100))
  assert.ok(percentages.some(value=>value>25 && value<70),'received partial package bytes')
  assert.match(events.map(([,stage])=>stage).join(' '),/正式版.*PHP CLI.*校验清单.*下载.*文件.*数据库.*切换/)
  const complete=downloads
  assert.equal((await run('install','current')).downloadsSynced,true)
  assert.equal(downloads,complete)
  const first=readFileSync(join(cwd,'current'),'utf8')
  assert.equal((await api('admin/updates')).build.revision,102)
  sha='c'.repeat(40)
  bytes=await bundle({sha,revision:103})
  async function saveProxy(fields) {
    await api('admin/updates',{...settings,...fields})
    settings.revision++
    return api('admin/updates')
  }
  const httpSettings={proxyType:'http',port:httpPort}
  await saveProxy(httpSettings)
  await run('check','available',null)
  assert.equal(httpTunnels,3)
  requireAuth=true
  await saveProxy({...httpSettings,...auth,proxyPassword:'fixture-wrong'})
  await run('check','error-502')
  assert.equal(httpTunnels,3)
  await saveProxy({...httpSettings,...auth})
  assert.ok((await saveProxy({...httpSettings,proxyUser:'',proxyPassword:''})).proxyAuthenticated)
  mode='corrupt'
  await run('install','error-502',null)
  assert.equal(httpTunnels,9)
  assert.equal(readFileSync(join(cwd,'current'),'utf8'),first)
  assert.equal((await saveProxy({...httpSettings,clearProxyAuth:true})).proxyAuthenticated,false)
  await saveProxy({...httpSettings,...auth})
  assert.equal((await saveProxy({...httpSettings,proxyType:'socks5'})).proxyAuthenticated,false)
  assert.equal(existsSync(proxyFile),false)
  requireAuth=false
  await api('admin/updates',{...settings,automatic:true,port:proxyPort})
  await api('admin/updates',settings,409)
  const saved=await api('admin/updates')
  assert.equal(saved.proxy_port,proxyPort)
  assert.equal(saved.proxyType,'socks5')
  assert.equal(saved.proxyAuthenticated,false)
  assert.equal(saved.authorized,true)
  assert.equal(saved.tokenSource,'private')
  mode='corrupt'
  await run('scheduled','error-502')
  assert.equal(readFileSync(join(cwd,'current'),'utf8'),first)
  assert.equal((await api('catalog')).user.balance,44)
  settings.revision=saved.revision
  requireAuth=true
  await saveProxy({port:proxyPort,proxyType:'socks5',automatic:true,...auth})
  const beforeSkip=await api('admin/updates')
  await checkUnavailable('scheduled')
  assert.equal(readFileSync(join(cwd,'current'),'utf8'),first)
  assert.deepEqual(await api('admin/updates'),beforeSkip)
  assert.equal((await api('catalog')).user.balance,44)
  mode='broken-apk'
  const seen=requests
  const proxied=tunnels
  await run('check','available')
  const previous=await downloadsIndex()
  assert.equal((await run('scheduled','installed')).downloadsSynced,false)
  assert.deepEqual(await downloadsIndex(),previous)
  assert.equal((await api('admin/updates')).downloadsPending,true)
  const active=readFileSync(join(cwd,'current'),'utf8')
  const failed=downloads
  assert.equal((await run('check','current')).downloadsSynced,undefined)
  assert.equal(downloads,failed)
  assert.equal((await run('scheduled','current')).downloadsSynced,false)
  assert.deepEqual(await downloadsIndex(),previous)
  assert.equal(previous.version,'0.3.42')
  mode='ok'
  const beforeRetry=downloads
  assert.equal((await run('scheduled','current')).downloadsSynced,true)
  assert.equal(downloads-beforeRetry,3,'repair only the checksums, EXE and APK')
  assert.equal(readFileSync(join(cwd,'current'),'utf8'),active)
  assert.equal((await api('admin/updates')).downloadsPending,false)
  assert.equal((await downloadsIndex()).tag,'main-'+sha.slice(0,12))
  assert.equal((await downloadsIndex()).version,'0.3.43')
  const afterRepair=downloads
  assert.equal((await run('scheduled','current')).downloadsSynced,true)
  assert.equal(downloads,afterRepair)
  assert.equal(tunnels-proxied,requests-seen)
  assert.ok(tunnels-proxied>=9)
  assert.equal(leaks,0)
  assert.ok(authorized>0)
  assert.equal((await api('admin/updates')).build.revision,103)
  assert.equal((await api('catalog')).user.balance,44)
  assert.ok(existsSync(join(cwd,first,'manifest.json')))
  const beforeClear=await api('admin/updates')
  assert.ok(beforeClear.proxyAuthenticated)
  const audit=query('SELECT detail FROM audit')
  for(const value of Object.values(auth)) assert.ok(!audit.includes(value))
  await api('admin/updates',{revision:beforeClear.revision,host:'',port:0,automatic:false,clearToken:true})
  const cleared=await api('admin/updates')
  assert.equal(cleared.authorized,false)
  assert.equal(cleared.tokenSource,null)
  assert.equal(existsSync(join(cwd,'private','github-token')),false)
  assert.equal(cleared.proxyAuthenticated,false)
  assert.equal(existsSync(proxyFile),false)
  await run('scheduled','disabled')
})
