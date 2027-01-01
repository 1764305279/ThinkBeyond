'use strict'
// Disposable loopback-only MySQL instance. Never inherit application credentials.
const { spawn, spawnSync } = require('node:child_process')
const { randomBytes } = require('node:crypto')
const { mkdirSync, mkdtempSync, writeFileSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join } = require('node:path')
const { createServer } = require('node:net')
const { once } = require('node:events')
const { setTimeout: delay } = require('node:timers/promises')
const assert = require('node:assert/strict')

async function port() {
  const socket = createServer().listen(0, '127.0.0.1')
  await once(socket, 'listening')
  const number = socket.address().port
  await new Promise(resolve => socket.close(resolve))
  return number
}

async function unpack(zip, cwd) {
  for (const [name,entry] of Object.entries(zip.files)) {
    const path=join(cwd,name)
    mkdirSync(join(path,'..'),{recursive:true})
    writeFileSync(path,await entry.async('nodebuffer'),{mode:entry.unixPermissions & 0o777})
  }
}

async function lab(t) {
  const dir = mkdtempSync(join(tmpdir(), 'thinkbeyond-test-'))
  const base = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
    /^(path|systemroot|windir|tmp|temp|tmpdir|php_ini_scan_dir|phprc|lang|home)$/i.test(key)))
  const secret = randomBytes(24).toString('hex')
  const env = {...base, TB_GAME_GIT:join(dir,'games.git'), TB_DB_PORT:String(await port()), TB_DB_USER:'fixture', TB_DB_PASSWORD:secret,
    TB_DB_NAME:'tb_live_test', TB_DEMO:'0'}
  const opts = {env:base, windowsHide:true, stdio:'ignore', cwd:dir}
  const version = spawnSync('mysqld',['--no-defaults','--version'],{...opts,stdio:'pipe',encoding:'utf8'})
  assert.equal(version.status,0,'MySQL server executable')
  const legacy = /\b5\.7\./.test(version.stdout)
  const config = ['--no-defaults','--datadir='+join(dir,'mysql'),'--innodb-buffer-pool-size=32M']
  if (!legacy) config.push('--mysqlx=OFF')
  const init = join(dir,'start.sql')
  let mysql
  const services = []
  t.after(async () => {
    if (mysql?.exitCode == null && mysql?.pid) {
      try { query('SHUTDOWN',{TB_DB_NAME:'information_schema'}) } catch { /* initialization failed */ }
      await Promise.race([once(mysql,'exit'),delay(2000)])
    }
    for (const child of [...services,mysql]) {
      if (child?.pid && child.exitCode == null && child.signalCode == null) {
        const done = once(child,'exit')
        child.kill()
        await done
      }
    }
    rmSync(dir,{force:true,recursive:true,maxRetries:5})
  })
  const result = spawnSync('mysqld',[...config,'--initialize-insecure'],opts)
  assert.equal(result.status,0,'MySQL test instance initialization')
  writeFileSync(init, "ALTER USER 'root'@'localhost' ACCOUNT LOCK;\n"+
    "CREATE USER 'fixture'@'127.0.0.1' IDENTIFIED BY '"+secret+"';\n"+
    "GRANT ALL ON *.* TO 'fixture'@'127.0.0.1';\n"+
    "CREATE USER 'fixture_reader'@'127.0.0.1' IDENTIFIED BY '"+secret+"';\n"+
    "GRANT SELECT ON fixture_readonly.* TO 'fixture_reader'@'127.0.0.1';\n", {mode:0o600})
  if (!legacy && process.platform === 'win32') config.push('--no-monitor')
  mysql = spawn('mysqld',[...config,'--port='+env.TB_DB_PORT,'--bind-address=127.0.0.1',
    '--skip-name-resolve','--init-file='+init],opts)
  function php(args, extra={}, status=0, cwd=process.cwd()) {
    const p = spawnSync('php',args,{env:{...env,...extra},cwd,windowsHide:true,encoding:'utf8',timeout:60000})
    const failure = p.stderr?.match(/SQLSTATE\[\w+\](?: \[\d+\])?|^[\p{Script=Han} ，。、]+|Fatal error: Uncaught \w+/u)?.[0]
    assert.equal(p.status,status,'PHP '+(args[0]==='-r'?'query':args[0])+' '+(failure || ''))
    return p.stdout.trim()
  }
  function query(statement, extra={}) {
    return php(['-r',"require 'server/php/core.php';echo json_encode(ThinkBeyond\\sql("+JSON.stringify(statement)+")->fetchAll(PDO::FETCH_NUM));"],extra)
  }
  for (let i=0; i<100; ++i) {
    if (mysql.exitCode != null) throw Error('Test database did not start')
    try {
      if (query('SELECT 1',{TB_DB_NAME:'information_schema'}) === '[[1]]') break
    } catch { /* not ready */ }
    await delay(150)
  }
  rmSync(init)
  assert.equal(query('SELECT 1',{TB_DB_NAME:'information_schema'}),'[[1]]')
  async function serve(extra={}, cwd=process.cwd(), router='server/php/public', args=[], entry=router+'/index.php') {
    const host = '127.0.0.1:'+await port()
    const origin = 'http://'+host
    const child = spawn('php',[...args,'-S',host,'-t',router,entry],
      {cwd,env:{...env,...extra},windowsHide:true,stdio:['ignore','ignore','pipe']})
    services.push(child)
    const [msg] = await once(child.stderr,'data')
    assert.ok(msg.toString().includes('started'),'PHP test server')
    child.stderr.resume()
    let session = ''
    async function api(path, body, status=200) {
      const headers = {origin,'content-type':'application/json',cookie:session}
      const res = await fetch(origin+'/api/'+path,{headers,method:body?'POST':'GET',body:body && JSON.stringify(body)})
      assert.equal(res.status,status,path)
      if (res.headers.has('set-cookie')) session = res.headers.get('set-cookie').split(';')[0]
      return res.json()
    }
    async function stop() {
      const done = once(child,'exit')
      child.kill()
      await done
    }
    return {origin,api,stop}
  }
  const noDatabase = Object.fromEntries(Object.keys(env).filter(key=>key.startsWith('TB_DB_')).map(key=>[key,undefined]))
  return {dir,env,php,query,serve,noDatabase}
}
module.exports = {lab,port,unpack}
