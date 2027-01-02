'use strict'
const {test} = require('node:test')
const assert = require('node:assert/strict')
const {join} = require('node:path')
const {readFileSync,writeFileSync} = require('node:fs')
const {createHash} = require('node:crypto')
const Zip = require('jszip')
const {lab,unpack} = require('./lab.cjs')
const {bundle} = require('./package.cjs')
const launch = require('../../work/browser.cjs')
const sha='a'.repeat(40),tag='main-'+sha.slice(0,12)
const names=['ThinkBeyond.exe','ThinkBeyond-Player-debug.apk']
const digest=data=>createHash('sha256').update(data).digest('hex')
const fixture=String.raw`
namespace ThinkBeyond;
require 'bootstrap.php';
require TB_APP.'/server/php/core.php';
require TB_APP.'/server/php/updates.php';
ready();
$case=$argv[1];
$version=match ($case) {
    'old'=>'0.3.41','old-major'=>'0.2.43','old-android'=>'0.4.41','same-android'=>'0.4.42',
    'version'=>$argv[2],
    default=>'0.3.42',
};
$sha=str_repeat('a',40);
$bytes=[1=>'example-exe',2=>'example-msi',3=>'example-apk',4=>'private archive'];
$names=[1=>INSTALLERS[0],2=>INSTALLERS[1],3=>INSTALLERS[2],4=>ADMIN_ASSET,5=>CHECKSUMS];
$bytes[5]='';
if ($case!=='legacy' && $case!=='missing-msi') unset($bytes[2]);
foreach (array_keys($bytes) as $i) if ($i!==5) $bytes[5].=hash('sha256',$bytes[$i]).'  '.$names[$i]."\n";
if ($case==='bad-list') $bytes[5].=hash('sha256','wrong').'  '.$names[1]."\n";
if ($case==='corrupt') $bytes[1]='new-release';
if ($case==='corrupt') $bytes[5]=str_replace(hash('sha256','example-exe'),hash('sha256',$bytes[1]),$bytes[5]);
$assets=[];
foreach ($bytes as $id=>$b) $assets[]=['id'=>$id,'name'=>$names[$id],'size'=>strlen($b),
  'digest'=>'sha256:'.hash('sha256',$b),'state'=>'uploaded'];
if ($case==='missing') unset($assets[1]);
if ($case==='missing-exe') unset($assets[0]);
if ($case==='missing-msi') unset($assets[1]);
if ($case==='duplicate') $assets[]=$assets[0];
if ($case==='corrupt') $bytes[3]='wrong-bytes';
$send=static function($url) use($sha,$bytes,$assets,$case,$version){
    $path=substr($url,strlen(GITHUB_API));
    if($path==='/releases/latest') return [200,encode(['tag_name'=>'main-'.substr($sha,0,12),
        'draft'=>false,'prerelease'=>false,'body'=>"Windows 版 $version 请下载 EXE 安装包。",
        'target_commitish'=>$sha,'assets'=>array_values($assets)]),null];
    if(str_starts_with($path,'/git/ref/tags/')) return [200,encode(['object'=>['sha'=>$case==='wrong-tag'?'bad':$sha]]),null];
    $id=(int)basename($path);
    if($id===4 || ($case==='repeat' && $id!==5)) exit(3);
    return [200,$bytes[$id],null];
};
try {echo syncDownloads(1,$sha,$send)['tag'];}
catch(Problem $e){echo $e->status;}
`

async function downloadSite(t) {
  const {dir,php,serve}=await lab(t)
  const site=join(dir,'site'),root=join(site,'downloads')
  await unpack(await Zip.loadAsync(await bundle({sha,revision:100})),site)
  php(['install.php'],{},0,site)
  const {api,origin}=await serve({},site,'public')
  const sync=(...args)=>php(['-r',fixture,...args],{},0,site)
  const index=async()=>(await fetch(origin+'/download/index.json')).json()
  await api('admin/sync-downloads',{sha},401)
  await api('setup',{name:'虚构管理员',password:'test-only-password'})
  return {api,origin,serve,site,root,sync,index}
}

const invalidVersions=['00.4.10','0.04.10','0.4.010','0.4.0','0.4','0.4.10.1','0.4.10-rc1',
  '100000.0.10','0.100000.10','0.4.100000','0.-4.10','0.4.10\n']

test('keep the last usable client version and recover from a malformed index',async t=>{
  const {origin,root,sync,index}=await downloadSite(t)
  const publish=version=>sync('version',version)
  const path=join(root,'current.json')
  assert.equal(publish('0.4.9'),tag)
  const before=readFileSync(path,'utf8')
  const initial=await index()
  assert.equal(initial.version,'0.4.9')
  for(const version of invalidVersions){
    assert.equal(publish(version),'502',version)
    assert.equal(readFileSync(path,'utf8'),before)
    assert.deepEqual(await index(),initial)
  }
  const browser=await launch()
  t.after(()=>browser.close())
  const page=await browser.newPage()
  async function checkVersion(version) {
    await page.goto(origin+'/download')
    await page.locator('#status.ready').waitFor({timeout:8000})
    assert.equal(await page.locator('#windows').textContent(),' · v'+version)
    assert.equal(await page.locator('a[download][href]').count(),3)
  }
  await checkVersion('0.4.9')
  assert.equal(publish('0.4.10'),tag)
  assert.equal(publish('0.4.9'),'409')
  assert.equal(publish('0.5.10'),'409')
  assert.equal(publish('0.3.11'),'409')
  assert.equal((await index()).version,'0.4.10')
  await checkVersion('0.4.10')
  const record=JSON.parse(readFileSync(path,'utf8'))
  for(const version of [...invalidVersions,null,10]){
    writeFileSync(path,JSON.stringify({...record,version}))
    assert.deepEqual(await index(),{tag:null})
  }
  assert.equal((await fetch(origin+'/download/'+tag+'/'+names[0])).status,404)
  assert.equal(publish('0.4.10'),tag)
  assert.deepEqual(await index(),{...initial,version:'0.4.10'})
  for(const version of ['0.4.11','1.0.12','99999.99999.99999']){
    assert.equal(publish(version),tag)
    assert.deepEqual(await index(),{...initial,version})
    await checkVersion(version)
  }
})

test('publish a complete verified installer set atomically and serve only those downloads in PHP on desktop and touch screens',async t=>{
  const {api,origin,serve,site,root,sync,index}=await downloadSite(t)
  await api('admin/sync-downloads',{sha:'b'.repeat(40)},409)
  const visitor=await serve({},site,'public')
  const visitorAccount={name:'测试游玩者',password:'test-player-only'}
  await api('admin/create-user',{...visitorAccount,gift:0})
  await visitor.api('login',visitorAccount)
  await visitor.api('admin/sync-downloads',{sha},403)
  async function checkRoute(path,type) {
    const get=await fetch(origin+path)
    assert.equal(get.status,200,'GET '+path)
    assert.equal(get.headers.get('content-type').split(';')[0],type)
    const bytes=await get.arrayBuffer()
    const head=await fetch(origin+path,{method:'HEAD'})
    assert.equal(head.status,200,'HEAD '+path)
    for(const key of ['content-type','content-disposition','cache-control'])
      assert.equal(head.headers.get(key),get.headers.get(key),key+' '+path)
    assert.equal(head.headers.get('content-length'),String(bytes.byteLength))
    assert.equal((await head.arrayBuffer()).byteLength,0)
  }
  for(const path of ['/download','/download/','/download?from=web'])await checkRoute(path,'text/html')
  await checkRoute('/download/index.json','application/json')
  assert.deepEqual(await index(),{tag:null})
  const browser=await launch()
  t.after(()=>browser.close())
  async function checkPlatforms(page,ready) {
    await page.locator('#status').filter({hasText:ready?'安装包已就绪':'本站暂未提供安装包'}).waitFor({timeout:8000})
    assert.deepEqual(await page.locator('nav a').evaluateAll(links=>links.map(a=>[a.textContent,a.getAttribute('href'),a.getAttribute('aria-current')])),
      [['排行榜','/',null],['创作','/#create',null],['下载','/download','page']])
    assert.ok(await page.getByRole('heading',{name:/Android.*测试版/}).isVisible())
    assert.ok(await page.getByRole('heading',{name:/Windows PC/}).isVisible())
    assert.equal(await page.locator('.actions a[aria-disabled="true"]').count(),ready?0:2)
    assert.equal(await page.locator('a[download][href]').count(),ready?3:0)
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
    const boxes=await page.locator('article').evaluateAll(cards=>cards.map(card=>card.getBoundingClientRect().top))
    assert.equal(boxes[0]===boxes[1],page.viewportSize().width>740)
  }
  for(const width of [1366,320]){
    const page=await browser.newPage({viewport:{width,height:800},hasTouch:width===320})
    await page.goto(origin+'/download/')
    await checkPlatforms(page,false)
    await page.close()
  }
  for(const kind of ['missing','missing-exe','missing-msi','duplicate','wrong-tag','bad-list'])assert.equal(sync(kind),'502',kind)
  assert.equal(sync('legacy'),tag)
  const legacy=await index()
  assert.ok(legacy.files['ThinkBeyond.msi'])
  assert.equal((await fetch(origin+'/download/'+tag+'/ThinkBeyond.msi')).status,200)
  assert.equal(sync('ok'),tag)
  const pointer=()=>JSON.parse(readFileSync(join(root,'current.json'),'utf8'))
  const before=pointer()
  assert.equal(sync('repeat'),tag)
  for(const kind of ['old','old-major','old-android','same-android']){
    assert.equal(sync(kind),'409',kind)
    assert.deepEqual(pointer(),before)
  }
  assert.equal(sync('corrupt'),'502')
  assert.deepEqual(pointer(),before)
  assert.equal((await api('admin/updates')).downloadTag,tag)
  const url=origin+'/download/'+tag+'/'
  const data=await index()
  assert.deepEqual(data,{tag,version:'0.3.42',files:before.files})
  assert.deepEqual(Object.keys(data.files),names)
  await checkRoute('/download/index.json','application/json')
  await checkRoute('/download/'+tag+'/SHA256SUMS.txt','text/plain')
  for(const width of [1366,360]){
    const page=await browser.newPage({viewport:{width,height:800},hasTouch:width===360})
    await page.goto(origin)
    await page.getByRole('link',{name:'下载客户端'}).waitFor({timeout:10000})
    assert.equal(await page.locator('.downloadLink').getAttribute('href'),'/download')
    await page.goto(origin+'/download')
    await checkPlatforms(page,true)
    assert.equal(await page.getByText('下载 MSI',{exact:true}).count(),0)
    assert.ok(await page.getByText('下载 APK',{exact:true}).isVisible())
    assert.match(await page.locator('#windows').textContent(),/0\.3\.42/)
    assert.match(await page.locator('#version').textContent(),new RegExp(tag))
    for(const name of names)assert.equal(await page.locator('a[download="'+name+'"]').getAttribute('href'),'/download/'+tag+'/'+name)
    if(width===360){
      for(const [path,reply] of [
        ...invalidVersions.map(version=>['**/download/index.json',{json:{...data,version}}]),
        ['**/download/index.json',{json:{...data,files:{...data.files,'ThinkBeyond.exe':null}}}],
        ['**/download/index.json',{json:{...data,files:{...data.files,[names[1]]:{...data.files[names[1]],sha256:'bad'}}}}],
        ['**/ThinkBeyond.exe',{status:404}],
        ['**/ThinkBeyond-Player-debug.apk',{status:200,contentType:'application/octet-stream',headers:{'content-length':'1'}}],
        ['**/download/index.json',null],
      ]){
        await page.route(path,route=>reply?route.fulfill(reply):route.abort())
        await page.reload()
        await page.getByText(/暂时无法确认安装包/).waitFor({timeout:5000})
        assert.equal(await page.locator('a[download][href]').count(),0)
        assert.ok(await page.locator('a[href="/#create"]').first().isVisible())
        await page.unroute(path)
        await page.getByRole('button',{name:'重新检查'}).click()
        await checkPlatforms(page,true)
      }
    }
    await page.close()
  }
  for(const name of names){
    const res=await fetch(url+name)
    assert.equal(res.status,200)
    assert.equal(res.headers.get('content-disposition'),'attachment; filename="'+name+'"')
    assert.equal(digest(Buffer.from(await res.arrayBuffer())),data.files[name].sha256)
    await checkRoute('/download/'+tag+'/'+name,'application/octet-stream')
  }
  assert.equal(await (await fetch(url+'SHA256SUMS.txt')).text(),
    names.map(n=>data.files[n].sha256+'  '+n+'\n').join(''))
  for(const name of ['ThinkBeyond.msi','ThinkBeyond-Admin.zip','ThinkBeyond-Source.zip','ThinkBeyond.html','current.json','unknown']){
    assert.equal((await fetch(url+name)).status,404)
    assert.equal((await fetch(url+name,{method:'HEAD'})).status,404)
  }
  assert.equal((await fetch(url.replace(tag,'main-000000000000')+names[0])).status,404)
  writeFileSync(join(root,before.dir,names[0]),'damaged-exe')
  assert.equal((await fetch(url+names[0])).status,503)
  assert.deepEqual(await index(),{tag:null},'do not announce a damaged package of the correct size')
  assert.equal(sync('repair'),tag)
  assert.deepEqual(await index(),data)
  const repaired=pointer()
  writeFileSync(join(root,repaired.dir,names[1]),'')
  assert.deepEqual(await index(),{tag:null})
  assert.equal(sync('old'),'409','preserve version even while a package is missing')
  assert.deepEqual(pointer(),repaired)
  assert.equal(sync('repair'),tag)
  assert.notEqual(repaired.dir,before.dir)
  assert.notEqual(pointer().dir,repaired.dir)
  assert.deepEqual(await index(),data)
  assert.doesNotMatch(readFileSync('outputs/ThinkBeyond.html','utf8'),/downloadLink|sync-downloads|\/download\/index\.json/)
})
