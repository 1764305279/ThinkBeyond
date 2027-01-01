'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {join}=require('node:path')
const {once}=require('node:events')
const {writeFileSync,readFileSync,mkdirSync}=require('node:fs')
const net=require('node:net')
const tls=require('node:tls')
const Zip=require('jszip')
const {lab,unpack}=require('./lab.cjs')
const {bundle}=require('./package.cjs')
const launch=require('../../work/browser.cjs')

test('mail diagnostics distinguish failures and discard remote reply text',()=>{
  const {execFileSync}=require('node:child_process')
  const php=String.raw`
    namespace ThinkBeyond;
    require 'mail.php';
    $results=[];
    foreach ([
      [6,0,false,false,[]],
      [7,0,false,false,[]],
      [60,0,true,false,[]],
      [28,0,true,false,[]],
      [67,535,true,true,[220,250,334,535]],
      [55,550,true,true,[220,250,235,550]],
      [0,250,true,true,[220,250,235,354,250]],
      [28,0,false,false,[220,250,220]],
      [67,535,false,true,[220,250,220,250,334,535]],
      [28,0,false,true,[220,250,220,250,235,354]]
    ] as [$error,$status,$implicit,$encrypted,$codes]) {
      $progress=new MailDeliveryProgress();
      $progress->advance(1);
      foreach ($codes as $code) {
        $line=$code." example server detail\r\n";
        if ($progress->reply($line,$implicit)!==strlen($line)) exit(1);
      }
      $progress->finish($error,$status,$error===0,$implicit,$error!==7,$encrypted);
      $results[]=$progress->report();
    }
    echo json_encode($results);
  `
  const reports=JSON.parse(execFileSync('php',['-r',php],{cwd:__dirname,encoding:'utf8'}))
  const stages=['dns','connect','tls','login','submit']
  assert.deepEqual(reports,[0,1,2,2,3,4,5,2,3,4].map(stop=>Object.fromEntries(
    stages.map((name,i)=>[name,i<stop?'passed':i===stop?'failed':'skipped']))))
})

// Create a disposable certificate and two loopback SMTP listeners. The test-only
// router redirects the fixture host without disabling certificate verification.
async function mailbox(t,php,cwd) {
  const dir=join(cwd,'fixture')
  mkdirSync(dir)
  writeFileSync(join(dir,'openssl.cnf'),`[req]
distinguished_name=dn
[dn]
[extensions]
subjectAltName=DNS:smtp.example.test
basicConstraints=critical,CA:TRUE
`)
  php(['-r',`
    $opts=['config'=>getcwd().'/openssl.cnf','private_key_bits'=>2048,'digest_alg'=>'sha256','x509_extensions'=>'extensions'];
    $key=openssl_pkey_new($opts);
    $csr=openssl_csr_new(['commonName'=>'smtp.example.test'],$key,$opts);
    $cert=openssl_csr_sign($csr,null,$key,1,$opts);
    openssl_x509_export_to_file($cert,'cert.pem');
    openssl_pkey_export_to_file($key,'key.pem',null,$opts);`],{},0,dir)
  const creds={key:readFileSync(join(dir,'key.pem')),cert:readFileSync(join(dir,'cert.pem'))}
  const secureContext=tls.createSecureContext(creds)
  const messages=[],sockets=new Set()
  const state={fail:false,rejectData:false,deliveries:0}
  function session(socket,greet=true) {
    sockets.add(socket)
    socket.on('close',()=>sockets.delete(socket))
    socket.on('error',()=>{})
    const reply=line=>socket.write(line+'\r\n')
    if(greet)reply('220 smtp.example.test ESMTP')
    let buffer='',data=null,recipient,authorized=false
    function read(chunk) {
      buffer+=chunk.toString()
      while(buffer.includes('\r\n')) {
        const pos=buffer.indexOf('\r\n'),line=buffer.slice(0,pos)
        buffer=buffer.slice(pos+2)
        if(data!==null) {
          if(line!=='.'){data.push(line);continue}
          state.deliveries++
          if(state.rejectData){data=null;reply('554 5.7.1 rejected test-only-private-text');continue}
          const [headers,encoded]=data.join('\r\n').split('\r\n\r\n')
          messages.push({headers,recipient,body:Buffer.from(encoded,'base64').toString()})
          data=null
          reply('250 queued')
        } else if(/^EHLO /.test(line)){
          reply('250-smtp.example.test')
          reply(socket.encrypted?'250 AUTH PLAIN':'250 STARTTLS')
        } else if(line==='STARTTLS'&&!socket.encrypted){
          reply('220 start TLS')
          socket.off('data',read)
          session(new tls.TLSSocket(socket,{isServer:true,secureContext}),false)
          return
        } else if(line==='AUTH PLAIN'&&socket.encrypted)reply('334 ')
        else if(socket.encrypted && Buffer.from(line.replace(/^AUTH PLAIN /,''),'base64').toString()==='\0robot@example.test\0fixture-smtp-only'){
          authorized=!state.fail
          reply(authorized?'235 OK':'535 rejected')
        } else if(authorized&&line.startsWith('MAIL FROM:<robot@example.test>'))reply('250 sender')
        else if(authorized&&line.startsWith('RCPT TO:')){recipient=line;reply('250 recipient')}
        else if(authorized&&line==='DATA'){data=[];reply('354 start')}
        else if(line==='QUIT')socket.end('221 bye\r\n')
        else reply('550 rejected')
      }
    }
    socket.on('data',read)
  }
  async function listen(server) {
    server.listen(0,'127.0.0.1')
    await once(server,'listening')
    t.after(()=>{for(const s of sockets)s.destroy();server.close()})
    return server.address().port
  }
  const implicit=await listen(tls.createServer(creds,s=>session(s)))
  const upgrade=await listen(net.createServer(s=>session(s)))
  writeFileSync(join(dir,'index.php'),String.raw`<?php
namespace ThinkBeyond;
function dns_get_record($host,$flags) {
    if ($host !== 'smtp.example.test') return [['ip'=>'127.0.0.1']];
    return [['ip'=>'127.0.0.1'],['ip'=>'93.184.216.34'],['ip'=>'93.184.216.34'],['ip'=>'93.184.216.35']];
}
function curl_setopt_array($handle, $options) {
    // Redirect only validated addresses. The first loopback address has no listener.
    $port = parse_url(\curl_getinfo($handle, CURLINFO_EFFECTIVE_URL), PHP_URL_PORT);
    $listener = $port === 465 ? ${implicit} : ${upgrade};
    $pins = $options[CURLOPT_RESOLVE];
    if ($pins === ["smtp.example.test:$port:93.184.216.34,93.184.216.35"]) {
        $ips = '127.0.0.2,127.0.0.1';
    } elseif ($pins === ["smtp.example.test:$port:93.184.216.34"]) {
        $ips = '127.0.0.2';
    } else {
        throw new \RuntimeException('unexpected address list');
    }
    $options[CURLOPT_PORT] = $listener;
    $options[CURLOPT_RESOLVE] = ["smtp.example.test:$listener:$ips"];
    return \curl_setopt_array($handle,$options);
}
function curl_exec($handle) {
    \curl_setopt($handle,CURLOPT_CAINFO,__DIR__.'/cert.pem');
    return \curl_exec($handle);
}
require dirname(__DIR__).'/public/index.php';
`)
  return {messages,state,code:()=>messages.at(-1).body.match(/\b\d{6}\b/)?.[0]}
}

test('verified registration with TLS mail, limits, legacy login, admin privacy and mobile forms',async t=>{
  const {dir,php,serve,query}=await lab(t)
  const cwd=join(dir,'site')
  await unpack(await Zip.loadAsync(await bundle({sha:'b'.repeat(40),revision:10})),cwd)
  const {messages,state,code}=await mailbox(t,php,cwd)
  php(['install.php'],{},0,cwd)
  const {api,origin}=await serve({},cwd,'fixture')
  const visitor=await serve({},cwd,'fixture')
  const post=visitor.api
  const admin={name:'测试管理员',password:'test-admin-only'}
  const email='studio@example.test',password='fixture-creator-only'
  const request=(email,status)=>post('register-code',{email},status)
  const register=(body,status)=>post('register',{email,password,...body},status)
  const sender={from:'robot@example.test',host:'smtp.example.test',port:465,security:'tls',sender:'思无界',
    username:'robot@example.test',password:'fixture-smtp-only',revision:''}
  const reset=()=>{query('DELETE FROM attempts');query('DELETE FROM mail_attempts')}
  await api('setup',admin)
  await post('admin/mail',undefined,401)
  await post('admin/mail',sender,401)
  await post('admin/mail-test',{email},401)
  await post('register',{name:'旧式注册',password},400)
  await request(email,503)
  await api('admin/mail',{...sender,security:'plain'},400)
  await api('admin/mail',{...sender,from:'robot@example.test\r\nBcc: other@example.test'},400)
  await api('admin/mail',{...sender,host:'127.0.0.1'},400)
  await api('admin/mail',{...sender,password:''},400)
  await api('admin/mail',sender)
  await api('admin/mail',sender,409)
  const cfg=await api('admin/mail')
  php(['install.php','--upgrade'],{},0,cwd)
  assert.deepEqual(await api('admin/mail'),cfg)
  assert.ok(cfg.configured&&!('password' in cfg)&&!('key' in cfg))
  await api('admin/mail',{...cfg,host:'other.example.test'},400)
  await api('admin/mail-test',{email,revision:cfg.revision})
  assert.match(messages.at(-1).body,/测试邮件/)
  assert.match(messages.at(-1).headers,/From: =\?UTF-8\?B\?.*<robot@example.test>/)
  await api('admin/mail',{...cfg,security:'starttls',port:587,password:sender.password})
  await api('admin/mail-test',{email,revision:cfg.revision},409)
  await request('invalid',400)
  await request('fake@example.test\nBcc:other@example.test',400)
  state.fail=true
  const revision587=(await api('admin/mail')).revision
  const auth=await api('admin/mail-test',{email:'auth@example.test',revision:revision587},502)
  assert.match(auth.error,/认证/)
  assert.doesNotMatch(auth.error,/rejected|robot@|fixture-smtp-only/)
  const failed=await request('failed@example.test',503)
  assert.doesNotMatch(failed.error,/认证|SMTP|535/)
  assert.ok(!JSON.stringify(failed).includes(sender.password))
  state.fail=false
  state.rejectData=true
  const before=state.deliveries
  const refusal=await api('admin/mail-test',{email:'policy@example.test',revision:revision587},502)
  assert.match(refusal.error,/554/)
  assert.doesNotMatch(refusal.error,/private-text|rejected/)
  assert.equal(state.deliveries,before+1)
  state.rejectData=false
  assert.deepEqual(await request(email),{ok:true,retryAfter:60})
  assert.match(messages.at(-1).body,/验证码是 \d{6}，10 分钟内有效/)
  assert.match(messages.at(-1).recipient,/<studio@example.test>/)
  const first=code()
  await request(email.toUpperCase(),429)
  await register({code:first,email:'other@example.test'},400)
  await register({code:first,password:'short'},400)
  const wrong=first==='000000'?'100000':'000000'
  for(let i=0;i<5;i++)await register({code:wrong},400)
  await register({code:first},400)
  assert.equal(query('SELECT COUNT(*) FROM account_emails'),'[[0]]')
  reset()
  await request(email)
  query('UPDATE mail_attempts SET created=created-601000')
  await register({code:code()},400)
  await request(email)
  const old=code()
  query('UPDATE mail_attempts SET created=created-61000')
  await request(email)
  if(old!==code())await register({code:old},400)
  const current=code()
  const settings=await api('admin/settings')
  await api('admin/settings',{...settings,registration:false,online:true,gift:17})
  await request('another@example.test',403)
  await register({code:current},403)
  await api('admin/settings',{...settings,revision:settings.revision+1,registration:true,online:true,gift:17})
  const result=await register({code:current,email:' '+email.toUpperCase()+' '})
  assert.equal(result.user.email,email)
  assert.equal(result.user.role,'user')
  assert.equal(result.user.balance,17)
  assert.ok(!result.user.name.includes('@'))
  await register({code:current},400)
  assert.equal(query("SELECT COUNT(*) FROM ledger WHERE kind='gift' AND delta=17"),'[[1]]')
  for(const [route,body] of [['mail'],['mail',sender],['mail-test',{email}]])await post('admin/'+route,body,403)
  await post('logout',{})
  await post('login',{email,password:'incorrect-test'},401)
  assert.equal((await post('login',{name:email.toUpperCase(),password})).user.id,result.user.id)
  assert.equal((await api('admin/users?q='+encodeURIComponent(email))).total,1)
  assert.ok(!JSON.stringify(await api('admin/audit')).includes(email))
  assert.ok(!JSON.stringify(await api('admin/audit')).includes(sender.password))
  reset()
  await request(email)
  assert.match(messages.at(-1).body,/已注册/)
  assert.equal(code(),undefined)
  assert.ok(!JSON.stringify(await (await fetch(origin+'/api/catalog')).json()).includes(email))
  assert.equal(query('SELECT COUNT(*) FROM account_emails'),'[[1]]')
  const browser=await launch()
  t.after(()=>browser.close())
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  page.setDefaultTimeout(60000)
  const errors=[]
  page.on('pageerror',()=>errors.push('admin'))
  await page.goto(origin+'/admin/#mail')
  await page.fill('#access [name=name]',admin.name)
  await page.fill('#access [name=password]',admin.password)
  await page.click('#access button')
  await page.waitForSelector('#mail')
  assert.equal(await page.inputValue('#mail [name=password]'),'')
  await page.fill('#mail [name=sender]','思无界测试')
  const saved=page.waitForResponse(r=>r.url().endsWith('/api/admin/mail')&&r.request().method()==='POST')
  await page.click('#mail button.primary')
  assert.ok((await saved).ok())
  await page.waitForSelector('#mail:not([inert])')
  await page.fill('#mail-test [name=email]','test@example.test')
  await page.fill('#mail [name=sender]','未保存的设置')
  await page.click('#mail-test button')
  await page.locator('#mail-test .warn').getByText(/请先保存邮箱设置/).waitFor()
  await page.fill('#mail [name=sender]','思无界测试')
  state.fail=true
  await page.click('#mail-test button')
  await page.locator('#mail-test .warn').getByText(/SMTP 认证失败/).waitFor()
  const stages=page.locator('#mail-test .mail-stages li')
  assert.deepEqual(await stages.evaluateAll(items=>items.map(item=>item.dataset.result)),
    ['passed','passed','passed','failed','skipped'])
  assert.equal(await stages.nth(3).innerText().then(text=>text.includes('登录认证')),true)
  state.fail=false
  await page.fill('#mail-test [name=email]','delivery@example.test')
  await page.click('#mail-test button')
  await page.getByText(/邮件服务器已接收/).waitFor()
  assert.deepEqual(await stages.evaluateAll(items=>items.map(item=>item.dataset.result)),Array(5).fill('passed'))
  for(const width of [1280,375,320]){
    await page.setViewportSize({width,height:780})
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  }
  const user=await browser.newPage({viewport:{width:375,height:740},hasTouch:true})
  user.setDefaultTimeout(60000)
  user.on('pageerror',()=>errors.push('creator'))
  await user.goto(origin)
  const click=action=>user.locator('[data-a="'+action+'"]').first().tap()
  await click('account')
  await click('register')
  const field=name=>user.locator('#accountForm [name="'+name+'"]')
  await field('email').fill('mobile@example.test')
  await user.locator('#sendCode').tap()
  await user.getByText(/邮件已发送/).waitFor()
  assert.ok(await user.locator('#sendCode').isDisabled())
  await field('code').fill(code())
  await field('password').fill(password)
  await click('showPassword')
  assert.equal(await field('password').getAttribute('type'),'text')
  await field('confirm').fill('other-test-value')
  const submit=user.locator('#accountForm [type=submit]')
  await submit.tap()
  await user.getByText(/两次输入的密码不一致/).waitFor()
  await field('confirm').fill(password)
  assert.ok(await user.locator('#dialog').evaluate(d=>d.scrollWidth<=d.clientWidth))
  await submit.tap()
  await user.locator('#accountForm').waitFor({state:'hidden'})
  await click('account')
  await click('logout')
  await user.locator('[data-a=account][aria-label="登录账号"]').waitFor()
  await click('account')
  await field('name').fill('mobile@example.test')
  await field('password').fill(password)
  await submit.tap()
  await user.locator('#accountForm').waitFor({state:'hidden'})
  assert.deepEqual(errors,[])
  const revision=(await api('admin/mail')).revision
  await api('admin/mail',{revision,clear:true})
  assert.equal((await api('admin/mail')).configured,false)
  await request('other@example.test',503)
  await post('logout',{})
  assert.equal((await post('login',{email,password})).user.id,result.user.id)
})
