'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const {mkdtempSync, readFileSync, rmSync} = require('node:fs')
const {join} = require('node:path')
const {tmpdir} = require('node:os')
const {DatabaseSync} = require('node:sqlite')
const {openStore, digest} = require('../store.cjs')
const {jobService} = require('../jobs.cjs')
const {list} = require('../reports.cjs')

const base = {theme:'wood', mode:'tap', item:'light', time:30, target:12, lives:3, speed:1}
const input = {kind:'create', prompt:'森林点选', base, forced:''}
const engine = {validate: () => '', decodeWater:()=>null, defaults: () => base,
  classify: prompt => {
    assert.equal(prompt,'森林寻宝，帮新手平衡难度')
    return {kind:'create',status:'cloud',reason:'balance',fields:['time','target','lives','speed'],cfg:null}
  }}
const channels = {sandbox:{name:'模拟',ready:true}}

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(),'thinkbeyond-upgrade-'))
  const file = join(dir,'example.sqlite')
  t.after(() => rmSync(dir, {recursive:true,force:true}))
  const db = new DatabaseSync(file)
  // The original, unversioned schema is the starting point for fresh installs too.
  db.exec(readFileSync(join(__dirname,'../schema.sql'),'utf8'))
  db.exec("INSERT INTO accounts VALUES(1,'样例作者','disabled','admin',18,1,10);"+
    "INSERT INTO models VALUES(7,'新名称','sandbox','example','',9,1,4);"+
    "INSERT INTO ledger VALUES(1,1,'gift',20,20,'示例',1,NULL,NULL,10)")
  const request = 'legacy-example-01'
  db.prepare("INSERT INTO jobs(id,owner,request,fingerprint,kind,model,name,channel,upstream,price,status,created,result) "+
    "VALUES(21,1,?,?,'create',7,'旧名称','sandbox','example',2,'success',11,?)")
    .run(request,digest(JSON.stringify([7,2,input])),JSON.stringify(base))
  db.exec("INSERT INTO ledger VALUES(2,1,'generate',-2,18,'旧名称',1,21,NULL,11)")
  db.close()
  return {file, request}
}

test('old database upgrades twice without rewriting quotes, results, balances or request identity', async t => {
  const {file,request} = fixture(t)
  for (let i=0; i<2; i++) {
    const store = openStore(file,channels,true)
    try {
      assert.ok(store.one('PRAGMA user_version').user_version >= 1)
      assert.deepEqual(store.all('PRAGMA foreign_key_check'),[])
      assert.equal(store.model(7).price,9)
      const jobs = jobService(store, channels, engine, () => assert.fail('unexpected call'))
      const body = {...input,model:7,revision:2,request}
      const result = await jobs.execute(1,body)
      assert.deepEqual([result.id,result.price,result.name,result.cfg],[21,2,'旧名称',base])
      await assert.rejects(jobs.execute(1,{...body,revision:4}),{status:409})
      assert.equal(store.account(1).balance,18)
      assert.deepEqual(store.all('SELECT delta FROM ledger ORDER BY id').map(r=>r.delta),[20,-2])
      const row = list(store,'jobs',new URLSearchParams()).rows[0]
      assert.deepEqual([row.quote_revision,row.cost_status,row.cost_pico],[null,'unknown',null])
      assert.equal(store.one('SELECT count(*) n FROM calls').n,0)
    } finally { store.db.close() }
  }
})

test('agent v4 and v5 stores keep edits and gain budgets and risk policies exactly once', t => {
  for (const version of [4,5]) {
    const {file} = fixture(t)
    const store = openStore(file,channels,true)
    try {
      // Reproduce both agent-only schemas. Their v4 and v5 markers predate
      // the budget and risk migrations with the same numbers.
      store.db.exec(`ALTER TABLE jobs DROP COLUMN team_revision;
        ALTER TABLE jobs DROP COLUMN team;
        ALTER TABLE calls DROP COLUMN agent_role;
        DROP TABLE agent_teams;
        DROP TABLE risk_decisions;
        ALTER TABLE jobs DROP COLUMN policy_group;
        ALTER TABLE jobs DROP COLUMN policy_revision;
        DROP TABLE risk_policies;
        ALTER TABLE accounts DROP COLUMN risk_group;
        ALTER TABLE accounts DROP COLUMN risk_version;
        ALTER TABLE accounts DROP COLUMN cooldown_until;
        ALTER TABLE accounts DROP COLUMN suspended;
        ALTER TABLE accounts DROP COLUMN risk_reset;
        DROP TABLE budgets;
        DROP INDEX calls_period;
        DROP INDEX calls_anomaly;
        ALTER TABLE calls DROP COLUMN budget_revision;
        ALTER TABLE calls DROP COLUMN reserved_pico;
        ALTER TABLE calls DROP COLUMN posted_pico;
        ALTER TABLE calls DROP COLUMN anomaly;
        ALTER TABLE calls DROP COLUMN reviewed;
        ALTER TABLE calls DROP COLUMN pause_revision;
        UPDATE agent_settings SET soul='样例主理人设定',revision=9;
        PRAGMA user_version=${version};`)
      if (version === 4) store.db.exec('DROP TABLE agent_lead_skills')
      else store.run("UPDATE agent_lead_skills SET instructions='样例自定义指引',revision=3 WHERE id='clarify'")
    } finally { store.db.close() }
    for (let i=0;i<2;i++) {
      const upgraded = openStore(file,channels,true)
      try {
        assert.ok(upgraded.one('PRAGMA user_version').user_version >= 8)
        // Legacy models are not an implicit team assignment.
        assert.equal(upgraded.one('SELECT count(*) n FROM agent_teams').n,0)
        assert.deepEqual(upgraded.all('PRAGMA foreign_key_check'),[])
        assert.equal(upgraded.account(1).balance,18)
        assert.equal(upgraded.one('SELECT count(*) n FROM budgets').n,0)
        assert.equal(upgraded.one('SELECT count(*) n FROM risk_policies').n,1)
        assert.equal(upgraded.one('SELECT soul FROM agent_settings WHERE revision=9').soul,'样例主理人设定')
        assert.equal(upgraded.one('SELECT count(*) n FROM agent_lead_skills').n,4)
        if (version === 5) assert.equal(upgraded.one("SELECT instructions FROM agent_lead_skills WHERE id='clarify' AND revision=3").instructions,'样例自定义指引')
      } finally { upgraded.db.close() }
    }
  }
})

test('a newer schema is refused without touching the old balance or ledger', t => {
  const {file} = fixture(t)
  const db = new DatabaseSync(file)
  db.exec('PRAGMA user_version=999')
  db.close()
  assert.throws(()=>openStore(file,channels,true), /版本/)
  const check = new DatabaseSync(file)
  assert.equal(check.prepare('PRAGMA user_version').get().user_version,999)
  assert.equal(check.prepare('SELECT count(*) n FROM ledger').get().n,2)
  check.close()
})

test('calls retain the quoted revision and record interrupted work without a debit', async t => {
  const {file} = fixture(t)
  const s = openStore(file,channels,true)
  try {
    const jobs = jobService(s,channels,engine,async () => base)
    const task = {...input,prompt:'森林寻宝，帮新手平衡难度',model:7,revision:4,request:'example-request-02'}
    const success = await jobs.execute(1,task)
    await jobs.execute(1,task)
    const row = list(s,'jobs',new URLSearchParams()).rows[0]
    assert.deepEqual([row.quote_revision,row.cost_status,row.cost_pico],[4,'unknown',null])
    assert.equal(s.one('SELECT count(*) n FROM calls WHERE job=?',success.id).n,1)
    assert.equal(s.account(1).balance,9)
    const stalled = jobService(s,channels,engine,async () => {
      s.run("UPDATE jobs SET created=0 WHERE status='pending'")
      s.maintenance()
      return base
    })
    await assert.rejects(stalled.execute(1,{...task,request:'example-request-03'}),{code:'interrupted'})
    const last = s.one('SELECT * FROM calls ORDER BY id DESC LIMIT 1')
    assert.deepEqual([last.status,last.reason,last.cost_pico],['failed','interrupted',null])
    assert.deepEqual([s.account(1).balance,s.account(1).held],[9,0])
    assert.equal(s.one('SELECT count(*) n FROM ledger').n,3)
  } finally { s.db.close() }
})
