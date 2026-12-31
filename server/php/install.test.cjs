'use strict'
const {test} = require('node:test')
const assert = require('node:assert/strict')
const {readFileSync} = require('node:fs')
const {join} = require('node:path')
const {DatabaseSync} = require('node:sqlite')
const {randomBytes,scryptSync} = require('node:crypto')
const {lab} = require('./lab.cjs')

test('install, resume, migrate SQLite once and authenticate a legacy user', async t => {
  const {dir,php,query,serve} = await lab(t)
  const install = ['server/php/install.php']
  const versions = php(['-r',String.raw`
    require 'server/php/core.php';
    require 'server/php/installer.php';
    foreach (['5.6.51','5.7.8','5.7.9','5.7.44-log','8.0.36','8.4.11','5.7.44-MariaDB','10.11.4-MariaDB','bad'] as $value) {
        try { echo ThinkBeyond\mysqlProfile($value)['version'].' '; }
        catch (ThinkBeyond\Problem $e) { echo $e->tag.' '; }
    }
  `])
  assert.equal(versions,'mysql_version mysql_version 5.7.9 5.7.44 8.0.36 8.4.11 mysql_version mysql_version mysql_version')
  php([...install,'--upgrade'],{},1)
  php(install)
  php(install)
  assert.equal(query('SELECT COUNT(*) FROM models'),'[[3]]')
  const legacy57 = JSON.parse(query('SELECT VERSION()'))[0][0].startsWith('5.7.')
  const collations = JSON.parse(query("SELECT DISTINCT table_collation FROM information_schema.tables WHERE table_schema=DATABASE()"))
  assert.deepEqual(collations,[[legacy57?'utf8mb4_bin':'utf8mb4_0900_as_cs']])
  assert.equal(query("SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND engine='InnoDB'"),'[[20]]')
  php(install,{TB_DEMO:'1'},1)
  // Simulate both production v2 and interrupted DDL. Existing data survives retries.
  query('UPDATE service_meta SET schema_version=2')
  query('DROP TABLE agent_settings,agent_skills,agent_lead_skills')
  query('DELETE FROM agent_roles')
  php([...install,'--upgrade'])
  assert.equal(query('SELECT COUNT(*) FROM agent_roles'),'[[14]]')
  query("UPDATE agent_lead_skills SET instructions='保留先前保存的自定义内容',revision=8 WHERE id='clarify'")
  php([...install,'--upgrade'])
  assert.deepEqual(JSON.parse(query("SELECT revision,instructions FROM agent_lead_skills WHERE id='clarify'")),[[8,'保留先前保存的自定义内容']])
  query('DROP TABLE agent_settings,agent_skills,agent_lead_skills')
  query('DROP TABLE agent_roles')
  query('UPDATE service_meta SET schema_version=1')
  query('DROP TABLE update_policy')
  query('UPDATE settings SET gift=17')
  php([...install,'--upgrade'])
  php([...install,'--upgrade'])
  assert.equal(query('SELECT gift,schema_version FROM settings,service_meta'),'[[17,3]]')
  const {api} = await serve()
  const admin = {name:'测试管理员',password:'fixture-only-password'}
  await api('setup',admin)
  await api('setup',admin,403)
  await api('logout',{})
  await api('login',admin)
  await api('admin/overview')
  const existing = {TB_DB_NAME:'tb_panel_test'}
  query('CREATE DATABASE tb_panel_test CHARACTER SET latin1')
  php(install,existing)
  assert.deepEqual(JSON.parse(query("SELECT DISTINCT table_collation FROM information_schema.tables WHERE table_schema=DATABASE()",existing)),collations)
  const panel = await serve(existing)
  await panel.api('setup',{...admin,name:'站长Alpha'})
  await panel.api('logout',{})
  await panel.api('login',{...admin,name:'站长ALPHA'})
  await panel.api('admin/create-user',{...admin,name:'站长alpha',gift:0},409)
  assert.equal(query("SELECT COUNT(*) FROM accounts",existing),'[[1]]')
  const other = {TB_DB_NAME:'tb_other_test'}
  query('CREATE DATABASE tb_other_test')
  query('CREATE TABLE unrelated(id INT)',other)
  php(install,other,1)
  assert.equal(query('SHOW TABLES',other),'[["unrelated"]]')
  const old = join(dir,'fixture.sqlite')
  const db = new DatabaseSync(old)
  require('../migrations.cjs').initialize(db,readFileSync('server/schema.sql','utf8'),fn=>fn())
  require('../agent-catalog.cjs').seedAgents((sql,...params)=>db.prepare(sql).run(...params))
  db.exec("UPDATE agent_settings SET max_parallel=6,revision=7; UPDATE agent_roles SET enabled=0 WHERE id='vfx';"+
    "UPDATE agent_lead_skills SET enabled=0 WHERE id='clarify'; UPDATE agent_skills SET enabled=1 WHERE id='ue-vfx'")
  const salt = randomBytes(32).toString('hex')
  const hash = scryptSync(admin.password,salt,64,{N:131072,r:8,p:1,maxmem:160*1024*1024})
  db.prepare("INSERT INTO accounts VALUES(5,?,?,'admin',77,1,100)").run(admin.name,salt+'.'+hash.toString('hex'))
  db.exec("INSERT INTO models VALUES(1,'测试','compatible','test','',2,1,1);"+
    "INSERT INTO ledger VALUES(2,5,'gift',77,77,'测试',5,NULL,NULL,100);"+
    "INSERT INTO reviews VALUES(1,5,'old','public-id','{}','approved','',5,100,120);"+
    "INSERT INTO jobs(id,owner,request,fingerprint,kind,model,name,channel,upstream,price,status,created) "+
    "VALUES(8,5,'fixture','test','create',1,'测试','compatible','test',2,'pending',120)")
  db.close()
  const legacy = {TB_DB_NAME:'tb_import_test'}
  const migrate = [...install,'--sqlite='+old]
  php(migrate,legacy,1)
  php(install,legacy,1)
  assert.equal(query('SELECT COUNT(*) FROM accounts',legacy),'[[0]]')
  const fixed = new DatabaseSync(old)
  fixed.exec("UPDATE jobs SET status='failed'; PRAGMA ignore_check_constraints=ON; UPDATE accounts SET balance=-1")
  fixed.close()
  php(migrate,legacy,1)
  assert.equal(query('SELECT COUNT(*) FROM accounts',legacy),'[[0]]')
  const repaired = new DatabaseSync(old)
  repaired.exec("UPDATE accounts SET balance=77")
  repaired.close()
  const before = readFileSync(old)
  php(migrate,legacy)
  php(migrate,legacy,1)
  assert.ok(before.equals(readFileSync(old)))
  assert.equal(query('SELECT balance FROM ledger WHERE owner=5',legacy),'[[77]]')
  assert.equal(query('SELECT status FROM reviews',legacy),'[["approved"]]')
  assert.equal(query('SELECT max_parallel,revision FROM agent_settings',legacy),'[[6,7]]')
  assert.equal(query("SELECT enabled FROM agent_roles WHERE id='vfx'",legacy),'[[0]]')
  assert.equal(query("SELECT enabled FROM agent_skills WHERE id='ue-vfx'",legacy),'[[1]]')
  assert.equal(query("SELECT enabled FROM agent_lead_skills WHERE id='clarify'",legacy),'[[0]]')
  // SQLite v4 predates lead skills. Keep the other saved choices and add the four defaults.
  const v4 = new DatabaseSync(old)
  v4.exec('DROP TABLE agent_lead_skills; PRAGMA user_version=4')
  v4.close()
  const legacy4 = {TB_DB_NAME:'tb_import_v4_test'}
  php(migrate,legacy4)
  assert.equal(query('SELECT max_parallel,revision FROM agent_settings',legacy4),'[[6,7]]')
  assert.equal(query("SELECT enabled FROM agent_roles WHERE id='vfx'",legacy4),'[[0]]')
  assert.equal(query("SELECT enabled FROM agent_skills WHERE id='ue-vfx'",legacy4),'[[1]]')
  assert.equal(query('SELECT COUNT(*) FROM agent_lead_skills WHERE enabled=1',legacy4),'[[4]]')
  const migrated = await serve(legacy)
  await migrated.api('login',{...admin,password:'invalid-fixture'},401)
  assert.equal((await migrated.api('login',admin)).user.balance,77)
  assert.equal(query('SELECT LENGTH(verifier)<193 FROM accounts',legacy),'[[1]]')
  await migrated.api('logout',{})
  assert.equal((await migrated.api('login',admin)).user.id,5)
})
