'use strict'
const {test} = require('node:test')
const assert = require('node:assert/strict')
const {readFileSync} = require('node:fs')
const {join} = require('node:path')
const {DatabaseSync} = require('node:sqlite')
const {createHash,randomBytes,scryptSync} = require('node:crypto')
const {lab} = require('./lab.cjs')

// Fixed SQLite schema. The migration suite needs no retired service code.
function legacySchema(db) {
  db.exec(readFileSync(join(__dirname,'fixtures','legacy-v9.sql'),'utf8'))
  db.exec(`
    INSERT INTO settings(id) VALUES(1);
    INSERT INTO agent_roles VALUES('lead','主创','lead','','','',1,1,1,1,1);
    INSERT INTO agent_roles VALUES('vfx','特效','specialist','','','',0,1,1,1,1);
    INSERT INTO agent_settings VALUES(1,'lead','','','',4,2,1,1);
    INSERT INTO agent_lead_skills VALUES('clarify',0,'澄清','确认题意',1,1,1);
  `)
  const {agents} = JSON.parse(readFileSync('outputs/service-catalog.json','utf8'))
  const skill = agents.skills.find(s=>s.id==='ue-vfx')
  db.prepare(`INSERT INTO agent_skills VALUES('ue-vfx',?,'特效','skill','','','','',?,'',NULL,NULL,0,1,1,1)`)
    .run(skill.role_id,skill.pinned_commit)
}

function agentOnlySchema(db) {
  legacySchema(db)
  for (const [table,fields] of Object.entries({
    jobs:['team_revision','team','policy_group','policy_revision'],
    accounts:['risk_group','risk_version','cooldown_until','suspended','risk_reset'],
    calls:['agent_role','budget_revision','reserved_pico','posted_pico','anomaly','reviewed','pause_revision']
  })) {
    for (const field of fields) db.exec('ALTER TABLE '+table+' DROP COLUMN '+field)
  }
  db.exec(`
    DROP TABLE agent_teams;
    DROP TABLE risk_decisions;
    DROP TABLE risk_policies;
    DROP TABLE budgets;
    PRAGMA user_version=5;
  `)
}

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
  assert.equal(query("SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND engine='InnoDB'"),'[[35]]')
  // Simulate interruption after adding some v7 columns.
  query('UPDATE service_meta SET schema_version=6')
  query('DROP TABLE asset_parts,asset_catalog')
  query('DROP TABLE compute_group_members,compute_groups,compute_pricing,compute_accounts,risk_decisions,risk_policies,budgets')
  query('ALTER TABLE agent_teams DROP COLUMN bindings')
  query('ALTER TABLE accounts DROP COLUMN risk_version')
  query('ALTER TABLE jobs DROP COLUMN policy_group')
  query('ALTER TABLE calls DROP INDEX calls_period,DROP COLUMN compute_account,DROP COLUMN compute_rule,DROP COLUMN posted_pico')
  php([...install,'--upgrade'])
  assert.equal(query('SELECT COUNT(*) FROM risk_policies'),'[[1]]')
  assert.equal(query('SELECT COUNT(*) FROM compute_groups'),'[[0]]')
  assert.equal(query('SELECT bindings FROM agent_teams'),'[]')
  assert.equal(query('SELECT compute_rule,posted_pico,compute_account FROM calls'),'[]')
  assert.equal(query('SELECT policy_group FROM jobs'),'[]')
  assert.equal(query('SELECT risk_version FROM accounts'),'[]')
  assert.equal(query('SELECT schema_version FROM service_meta'),'[[8]]')
  assert.equal(query('SELECT COUNT(*) FROM asset_catalog JOIN asset_parts ON asset_id=id'),'[[0]]')
  // Resume v6 after the first asset table, then upgrade both historical v7 layouts.
  query('UPDATE service_meta SET schema_version=6')
  query('DROP TABLE asset_parts')
  php([...install,'--upgrade'])
  assert.equal(query('SELECT part_no FROM asset_parts'),'[]')
  query('DROP TABLE asset_parts,asset_catalog')
  php([...install,'--upgrade'])
  query("INSERT INTO asset_catalog(category,name,tags,description,usage_notes,files,search_text,enabled,revision,updated) VALUES('ui','sample','[]','','','[]','',0,1,0)")
  query("INSERT INTO asset_parts SELECT id,0,0,'part' FROM asset_catalog")
  query('DROP TABLE compute_group_members,compute_groups,compute_pricing,compute_accounts,risk_decisions,risk_policies,budgets')
  query('ALTER TABLE calls DROP INDEX calls_period,DROP COLUMN compute_account,DROP COLUMN compute_rule,DROP COLUMN posted_pico')
  php([...install,'--upgrade'])
  php([...install,'--upgrade'])
  assert.equal(query('SELECT schema_version FROM service_meta'),'[[8]]')
  assert.equal(query('SELECT COUNT(*) FROM risk_policies'),'[[1]]')
  assert.equal(query('SELECT compute_rule,posted_pico,compute_account FROM calls'),'[]')
  assert.equal(query("SELECT COUNT(*) FROM asset_catalog JOIN asset_parts ON asset_id=id WHERE name='sample' AND content='part'"),'[[1]]')
  // Upgrade sites missing both mail tables or interrupted after the first DDL.
  query('DROP TABLE mail_attempts,account_emails')
  php([...install,'--upgrade'])
  assert.equal(query('SELECT email,owner FROM account_emails'),'[]')
  query('DROP TABLE mail_attempts')
  php([...install,'--upgrade'])
  assert.equal(query('SELECT id,recipient,ip_hash,created,digest,failures FROM mail_attempts'),'[]')
  query('UPDATE service_meta SET schema_version=5')
  query('DROP TABLE work_versions')
  php([...install,'--upgrade'])
  assert.equal(query('SELECT COUNT(*) FROM work_versions'),'[[0]]')
  // v4 did not install community tables. A partial upgrade may already contain one.
  query('UPDATE service_meta SET schema_version=4')
  query('DROP TABLE game_forks,account_emails')
  php([...install,'--upgrade'])
  assert.equal(query('SELECT COUNT(*) FROM game_forks'),'[[0]]')
  assert.equal(query('SELECT COUNT(*) FROM game_comments'),'[[0]]')
  // A partially applied v4 upgrade can be resumed without resetting v3 settings.
  query('UPDATE service_meta SET schema_version=3')
  query('DROP TABLE agent_teams')
  query('ALTER TABLE jobs DROP COLUMN team_revision')
  query('ALTER TABLE calls DROP COLUMN agent_role')
  php([...install,'--upgrade'])
  assert.equal(query('SELECT COUNT(*) FROM agent_teams'),'[[0]]')
  assert.equal(query('SELECT team,team_revision,agent_role FROM jobs JOIN calls ON calls.job=jobs.id'),'[]')
  php(install,{TB_DEMO:'1'},1)
  // Simulate both production v2 and interrupted DDL. Existing data survives retries.
  query('UPDATE service_meta SET schema_version=2')
  query('DROP TABLE agent_settings,agent_skills,agent_lead_skills')
  query('DELETE FROM agent_roles')
  php([...install,'--upgrade'])
  const defaults = require('../agent-catalog.cjs').roles.map(role => role.id).sort()
  assert.ok(defaults.includes('tb-character'))
  const installed = () => JSON.parse(query('SELECT id FROM agent_roles')).flat().sort()
  assert.deepEqual(installed(), defaults)
  query("UPDATE agent_roles SET enabled=0 WHERE id='tb-character'")
  php([...install,'--upgrade'])
  assert.deepEqual(installed(), defaults)
  assert.equal(query("SELECT enabled FROM agent_roles WHERE id='tb-character'"),'[[0]]')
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
  assert.equal(query('SELECT gift,schema_version FROM settings,service_meta'),'[[17,8]]')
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
  agentOnlySchema(db)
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
  const migrated = await serve(legacy)
  await migrated.api('login',{...admin,password:'invalid-fixture'},401)
  assert.equal((await migrated.api('login',admin)).user.balance,77)
  assert.equal(query('SELECT LENGTH(verifier)<193 FROM accounts',legacy),'[[1]]')
  await migrated.api('logout',{})
  assert.equal((await migrated.api('login',admin)).user.id,5)
})

for (const version of [9,10]) test('v'+version+' transfers team routing, metering, risk, budgets, works and available assets',async t=>{
  const {dir,php,query}=await lab(t)
  const path=join(dir,'v'+version+'-fixture')
  const db=new DatabaseSync(path)
  legacySchema(db)
  db.exec(`
    INSERT INTO accounts(id,name,verifier,role,balance,created,risk_group,risk_version,suspended)
      VALUES(5,'迁移用户','fixture','user',27,100,'standard',3,1);
    INSERT INTO models VALUES(1,'测试','compatible','test','',2,1,1);
    INSERT INTO retail_quotes VALUES(1,1,2,'compatible','test');
    INSERT INTO budgets VALUES('CNY',2,'{}');
    INSERT INTO risk_policies VALUES(4,'{}',5,'旧版策略',100);
    INSERT INTO risk_decisions VALUES(7,5,'sample','create','reject','unrelated',4,100);
    INSERT INTO compute_accounts VALUES(4,'模拟','compatible','https://mock.invalid/v1','',0,3,1,1);
    INSERT INTO compute_pricing VALUES(2,'按次','call','success',7,0,0,1,3,1,1);
    INSERT INTO compute_groups VALUES(6,'模拟组','',4,'demo',2,1,2,1,1);
    INSERT INTO agent_teams VALUES(3,'团队','',1,'["vfx"]',1,3,'[{"role":"vfx","group":6},{"role":"lead","group":6}]');
    INSERT INTO jobs(id,owner,request,fingerprint,kind,model,name,channel,upstream,price,status,created,team,team_revision,policy_revision,policy_group)
      VALUES(8,5,'test','test','create',1,'测试','compatible','test',7,'success',120,3,'fixture',4,'standard');
    INSERT INTO calls(id,job,attempt,started,status,agent_role,compute_group,compute_upstream,compute_points,compute_rule)
      VALUES(9,8,1,100,'success','vfx',6,'demo',7,'{}');
    INSERT INTO calls(id,job,attempt,started,status,cost_pico,currency,budget_revision,posted_pico)
      VALUES(10,8,2,120,'success','2000000000000','CNY',2,'1500000000000');
    INSERT INTO ledger VALUES(2,5,'generate',-7,27,'测试',5,8,NULL,100);
    INSERT INTO reviews VALUES(1,5,'old','public-id','{}','approved','',5,100,120);
    INSERT INTO work_versions VALUES(1,'work','group',2);
    INSERT INTO game_forks VALUES(1,'parent');
    INSERT INTO game_comments VALUES(1,'public-id',5,'作者','测试评论',120,'comment');
    INSERT INTO sessions VALUES('sample',5,999999);
  `)
  const bytes=Buffer.alloc(1024*1024+3,0xab)
  bytes[0]=0
  if (version===10) {
    db.exec(`
      CREATE TABLE asset_catalog(id INTEGER PRIMARY KEY,category TEXT,name TEXT,tags TEXT,description TEXT,
        usage_notes TEXT,files TEXT,search_text TEXT,enabled INTEGER,revision INTEGER,updated INTEGER);
      CREATE TABLE asset_parts(asset_id INTEGER REFERENCES asset_catalog(id),slot INTEGER,content BLOB,PRIMARY KEY(asset_id,slot));
      INSERT INTO asset_catalog VALUES(11,'ui','样例','[]','','说明','[]','样例',0,3,42);
      PRAGMA user_version=10;
    `)
    db.prepare('INSERT INTO asset_parts VALUES(11,0,?)').run(bytes)
  }
  db.close()
  php(['server/php/install.php','--sqlite='+path])
  assert.equal(query('SELECT schema_version FROM service_meta'),'[[8]]')
  if (version===10) {
    assert.deepEqual(JSON.parse(query('SELECT id,name,usage_notes,revision,enabled FROM asset_catalog')),[[11,'样例','说明',3,0]])
    const parts=JSON.parse(query('SELECT part_no,SHA2(content,256) FROM asset_parts WHERE asset_id=11 AND slot=0 ORDER BY part_no'))
    const digest=part=>createHash('sha256').update(part).digest('hex')
    assert.deepEqual(parts,[[0,digest(bytes.subarray(0,1024*1024))],[1,digest(bytes.subarray(1024*1024))]])
  }
  assert.equal(query('SELECT risk_group,risk_version,suspended,balance FROM accounts'),'[["standard",3,1,27]]')
  assert.equal(query('SELECT revision FROM risk_policies'),'[[4]]')
  assert.equal(query('SELECT owner,revision FROM risk_decisions'),'[[5,4]]')
  assert.equal(query('SELECT revision FROM budgets'),'[[2]]')
  assert.equal(query('SELECT account_id,pricing_id FROM compute_groups'),'[[4,2]]')
  assert.equal(query('SELECT group_id,account_id,priority FROM compute_group_members'),'[[6,4,0]]')
  assert.equal(query('SELECT team,policy_revision FROM jobs'),'[[3,4]]')
  assert.equal(query('SELECT compute_group,compute_points,agent_role FROM calls WHERE id=9'),'[[6,7,"vfx"]]')
  assert.equal(query('SELECT posted_pico FROM calls WHERE id=10'),'[["1500000000000"]]')
  assert.equal(query('SELECT delta FROM ledger'),'[[-7]]')
  assert.equal(JSON.parse(JSON.parse(query('SELECT bindings FROM agent_teams'))[0][0])[1].group,6)
  assert.deepEqual(JSON.parse(query('SELECT edition,parent_id,body FROM work_versions JOIN game_forks USING(review),game_comments')),
    [[2,'parent','测试评论']])
  assert.equal(query('SELECT COUNT(*) FROM sessions'),'[[0]]')
})
