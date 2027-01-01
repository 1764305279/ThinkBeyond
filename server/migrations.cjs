'use strict'

// schema.sql remains the v0 bootstrap. Apply each change and its marker together.
const changes = [
  `ALTER TABLE jobs ADD COLUMN quote_revision INTEGER;
   CREATE TABLE calls (
     id INTEGER PRIMARY KEY,
     job INTEGER NOT NULL REFERENCES jobs(id),
     attempt INTEGER NOT NULL CHECK(attempt > 0),
     started INTEGER NOT NULL,
     duration INTEGER,
     status TEXT NOT NULL CHECK(status IN ('pending','success','failed')),
     reason TEXT,
     input INTEGER, output INTEGER,
     cost_pico TEXT,
     currency TEXT,
     UNIQUE(job,attempt)
   ) STRICT;`,
  `CREATE TABLE channel_state (
     id TEXT PRIMARY KEY,
     enabled INTEGER NOT NULL CHECK(enabled IN (0,1)),
     revision INTEGER NOT NULL CHECK(revision > 0)
   ) STRICT;
   ALTER TABLE calls ADD COLUMN connected INTEGER;
   ALTER TABLE calls ADD COLUMN structured INTEGER;
   ALTER TABLE calls ADD COLUMN validated INTEGER;`,
  `CREATE TABLE purchase_prices (
     id INTEGER PRIMARY KEY,
     model INTEGER NOT NULL REFERENCES models(id),
     channel TEXT NOT NULL, upstream TEXT NOT NULL,
     terms TEXT NOT NULL, created INTEGER NOT NULL,
     actor INTEGER NOT NULL REFERENCES accounts(id), note TEXT NOT NULL
   ) STRICT;
   CREATE INDEX purchase_lookup ON purchase_prices(model,channel,upstream,id);
   CREATE TABLE retail_quotes (
     model INTEGER NOT NULL REFERENCES models(id), revision INTEGER NOT NULL,
     price INTEGER NOT NULL, channel TEXT NOT NULL, upstream TEXT NOT NULL,
     PRIMARY KEY(model,revision)
   ) STRICT;
   INSERT INTO retail_quotes SELECT id,revision,price,channel,upstream FROM models;
   CREATE TRIGGER quote_create AFTER INSERT ON models BEGIN
     INSERT INTO retail_quotes VALUES(new.id,new.revision,new.price,new.channel,new.upstream);
   END;
   CREATE TRIGGER quote_update AFTER UPDATE OF revision ON models BEGIN
     INSERT INTO retail_quotes VALUES(new.id,new.revision,new.price,new.channel,new.upstream);
   END;
   ALTER TABLE calls ADD COLUMN purchase INTEGER REFERENCES purchase_prices(id);
   ALTER TABLE calls ADD COLUMN cache_read INTEGER;
   ALTER TABLE calls ADD COLUMN cache_write INTEGER;
   ALTER TABLE calls ADD COLUMN response_model TEXT;
   ALTER TABLE calls ADD COLUMN response_id TEXT;
   ALTER TABLE calls ADD COLUMN usage_invalid INTEGER;`,
  `CREATE TABLE budgets (
     currency TEXT PRIMARY KEY, revision INTEGER NOT NULL, limits_json TEXT NOT NULL
   ) STRICT;
   ALTER TABLE calls ADD COLUMN budget_revision INTEGER;
   ALTER TABLE calls ADD COLUMN reserved_pico TEXT;
   ALTER TABLE calls ADD COLUMN posted_pico TEXT;
   ALTER TABLE calls ADD COLUMN anomaly INTEGER NOT NULL DEFAULT 0;
   ALTER TABLE calls ADD COLUMN reviewed INTEGER;
   ALTER TABLE calls ADD COLUMN pause_revision INTEGER;
   CREATE INDEX calls_period ON calls(currency,started);
   CREATE INDEX calls_anomaly ON calls(anomaly) WHERE anomaly=1;
   UPDATE calls SET posted_pico=cost_pico WHERE cost_pico IS NOT NULL;`,
  `CREATE TABLE risk_policies (
     revision INTEGER PRIMARY KEY, rules TEXT NOT NULL,
     actor INTEGER REFERENCES accounts(id), note TEXT NOT NULL, created INTEGER NOT NULL
   ) STRICT;
   INSERT INTO risk_policies VALUES(1,'{
     "threshold":4,"cooldown":5,"groups":{
       "default":{"minute":10,"daily":10000,"chars":240,"tasks":["create","edit","remix"],"models":null},
       "free":{"minute":3,"daily":10,"chars":240,"tasks":["create","edit","remix"],"models":[]},
       "standard":{"minute":10,"daily":100,"chars":240,"tasks":["create","edit","remix"],"models":[]},
       "premium":{"minute":10,"daily":300,"chars":240,"tasks":["create","edit","remix"],"models":[]}
     }
   }',NULL,'保留原账号上限',0);
   ALTER TABLE accounts ADD COLUMN risk_group TEXT NOT NULL DEFAULT 'default';
   ALTER TABLE accounts ADD COLUMN risk_version INTEGER NOT NULL DEFAULT 0;
   ALTER TABLE accounts ADD COLUMN cooldown_until INTEGER NOT NULL DEFAULT 0;
   ALTER TABLE accounts ADD COLUMN suspended INTEGER NOT NULL DEFAULT 0;
   ALTER TABLE accounts ADD COLUMN risk_reset INTEGER NOT NULL DEFAULT 0;
   ALTER TABLE jobs ADD COLUMN policy_revision INTEGER REFERENCES risk_policies(revision);
   ALTER TABLE jobs ADD COLUMN policy_group TEXT;
   CREATE TABLE risk_decisions (
     id INTEGER PRIMARY KEY AUTOINCREMENT, owner INTEGER NOT NULL REFERENCES accounts(id),
     request_hash TEXT NOT NULL, kind TEXT NOT NULL, status TEXT NOT NULL, reason TEXT NOT NULL,
     revision INTEGER NOT NULL REFERENCES risk_policies(revision), created INTEGER NOT NULL,
     UNIQUE(owner,request_hash)
   ) STRICT;
   CREATE INDEX risk_time ON risk_decisions(created);
   CREATE INDEX risk_owner_time ON risk_decisions(owner,created);`,
  // Agent profiles and skill references are separate from generator jobs.
  `CREATE TABLE IF NOT EXISTS agent_roles (
     id TEXT PRIMARY KEY,
     name TEXT NOT NULL,
     kind TEXT NOT NULL CHECK(kind IN ('lead','specialist','reviewer')),
     description TEXT NOT NULL,
     soul TEXT NOT NULL,
     default_prompt TEXT NOT NULL,
     system INTEGER NOT NULL DEFAULT 0 CHECK(system IN (0,1)),
     enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1)),
     revision INTEGER NOT NULL DEFAULT 1,
     created INTEGER NOT NULL,
     updated INTEGER NOT NULL
   ) STRICT;
   CREATE TABLE IF NOT EXISTS agent_settings (
     id INTEGER PRIMARY KEY CHECK(id = 1),
     main_role TEXT NOT NULL REFERENCES agent_roles(id),
     soul TEXT NOT NULL,
     default_prompt TEXT NOT NULL,
     question_policy TEXT NOT NULL,
     max_parallel INTEGER NOT NULL DEFAULT 4 CHECK(max_parallel BETWEEN 1 AND 8),
     max_attempts INTEGER NOT NULL DEFAULT 2 CHECK(max_attempts BETWEEN 1 AND 3),
     revision INTEGER NOT NULL DEFAULT 1,
     updated INTEGER NOT NULL
   ) STRICT;
   CREATE TABLE IF NOT EXISTS agent_skills (
     id TEXT PRIMARY KEY,
     role_id TEXT NOT NULL REFERENCES agent_roles(id),
     name TEXT NOT NULL,
     kind TEXT NOT NULL CHECK(kind IN ('skill','reference')),
     repo TEXT NOT NULL,
     source_path TEXT NOT NULL,
     source_url TEXT NOT NULL,
     license TEXT NOT NULL,
     pinned_commit TEXT NOT NULL,
     description TEXT NOT NULL,
     content TEXT,
     content_hash TEXT,
     enabled INTEGER NOT NULL DEFAULT 0 CHECK(enabled IN (0,1)),
     revision INTEGER NOT NULL DEFAULT 1,
     created INTEGER NOT NULL,
     updated INTEGER NOT NULL
   ) STRICT;
   CREATE INDEX IF NOT EXISTS agent_skills_role ON agent_skills(role_id,enabled);`,
  `CREATE TABLE IF NOT EXISTS agent_lead_skills (
     id TEXT PRIMARY KEY,
     position INTEGER NOT NULL,
     name TEXT NOT NULL,
     instructions TEXT NOT NULL,
     enabled INTEGER NOT NULL CHECK(enabled IN (0,1)),
     revision INTEGER NOT NULL,
     updated INTEGER NOT NULL
   ) STRICT;`,
  `CREATE TABLE agent_teams (
     id INTEGER PRIMARY KEY,
     name TEXT NOT NULL UNIQUE,
     description TEXT NOT NULL,
     model INTEGER NOT NULL REFERENCES models(id),
     roles TEXT NOT NULL,
     enabled INTEGER NOT NULL CHECK(enabled IN (0,1)),
     revision INTEGER NOT NULL
   ) STRICT;
   ALTER TABLE jobs ADD COLUMN team INTEGER REFERENCES agent_teams(id);
   ALTER TABLE jobs ADD COLUMN team_revision TEXT;
   ALTER TABLE calls ADD COLUMN agent_role TEXT;`,
  // Operator-managed compute accounts, groups and reusable point pricing.
  `CREATE TABLE IF NOT EXISTS compute_accounts (
     id INTEGER PRIMARY KEY,
     name TEXT NOT NULL UNIQUE COLLATE NOCASE,
     protocol TEXT NOT NULL CHECK(protocol IN ('compatible','openai','deepseek')),
     url TEXT NOT NULL,
     api_key TEXT NOT NULL,
     enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1)),
     revision INTEGER NOT NULL DEFAULT 1,
     created INTEGER NOT NULL,
     updated INTEGER NOT NULL
   ) STRICT;
   CREATE TABLE IF NOT EXISTS compute_pricing (
     id INTEGER PRIMARY KEY,
     name TEXT NOT NULL UNIQUE COLLATE NOCASE,
     unit TEXT NOT NULL CHECK(unit IN ('call','token')),
     billing_event TEXT NOT NULL CHECK(billing_event IN ('success','response')),
     price INTEGER NOT NULL DEFAULT 0 CHECK(price >= 0),
     input_rate INTEGER NOT NULL DEFAULT 0 CHECK(input_rate >= 0),
     output_rate INTEGER NOT NULL DEFAULT 0 CHECK(output_rate >= 0),
     enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1)),
     revision INTEGER NOT NULL DEFAULT 1,
     created INTEGER NOT NULL,
     updated INTEGER NOT NULL
   ) STRICT;
   CREATE TABLE IF NOT EXISTS compute_groups (
     id INTEGER PRIMARY KEY,
     name TEXT NOT NULL UNIQUE COLLATE NOCASE,
     description TEXT NOT NULL DEFAULT '',
     account_id INTEGER NOT NULL REFERENCES compute_accounts(id),
     upstream TEXT NOT NULL,
     pricing_id INTEGER NOT NULL REFERENCES compute_pricing(id),
     enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1)),
     revision INTEGER NOT NULL DEFAULT 1,
     created INTEGER NOT NULL,
     updated INTEGER NOT NULL
   ) STRICT;
   CREATE INDEX IF NOT EXISTS compute_groups_account ON compute_groups(account_id);
   ALTER TABLE agent_teams ADD COLUMN bindings TEXT NOT NULL DEFAULT '[]';
   ALTER TABLE calls ADD COLUMN compute_group INTEGER REFERENCES compute_groups(id);
   ALTER TABLE calls ADD COLUMN compute_upstream TEXT;
   ALTER TABLE calls ADD COLUMN compute_points INTEGER;
   ALTER TABLE calls ADD COLUMN compute_rule TEXT;`,
  `CREATE TABLE IF NOT EXISTS asset_catalog (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     category TEXT NOT NULL, name TEXT NOT NULL, tags TEXT NOT NULL,
     description TEXT NOT NULL, usage_notes TEXT NOT NULL, files TEXT NOT NULL,
     search_text TEXT NOT NULL, enabled INTEGER NOT NULL CHECK(enabled IN (0,1)),
     revision INTEGER NOT NULL, updated INTEGER NOT NULL
   ) STRICT;
   CREATE INDEX IF NOT EXISTS asset_order ON asset_catalog(category,updated,id);
   CREATE TABLE IF NOT EXISTS asset_parts (
     asset_id INTEGER NOT NULL REFERENCES asset_catalog(id), slot INTEGER NOT NULL,
     content BLOB NOT NULL, PRIMARY KEY(asset_id,slot)
   ) STRICT;`
]

function version(db) {
  const current = db.prepare('PRAGMA user_version').get().user_version
  if (current < 0 || current > changes.length) throw Error('不支持该数据库版本，请核对服务版本。')
  return current
}

function initialize(db, schema, transaction) {
  try {
    version(db)
    db.exec(schema)
    transaction(() => {
      // Agent v4 and v5 installed roles and lead skills instead of budgets and risk.
      // Replay the budget and risk steps for those stores. Agent DDL is idempotent.
      const current = version(db)
      const hasTable = name => db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(name)
      const hasColumn = (table, column) => db.prepare('PRAGMA table_info(' + table + ')').all().some(row => row.name === column)
      const apply = (sql, index) => {
        if (index !== 8) return db.exec(sql)
        for (const statement of sql.split(';').map(s => s.trim()).filter(Boolean)) {
          const match = statement.match(/^ALTER TABLE ([A-Za-z_][A-Za-z0-9_]*) ADD COLUMN ([A-Za-z_][A-Za-z0-9_]*)\b/i)
          if (match && hasColumn(match[1], match[2])) continue
          db.exec(statement)
        }
      }
      const agentOnly = (current === 4 || current === 5) && hasTable('agent_roles') && !hasTable('budgets')
      for (let i = agentOnly ? 3 : current; i < changes.length; i++) {
        apply(changes[i], i)
        db.exec('PRAGMA user_version=' + (i + 1))
      }
    })
  } catch (err) {
    db.close()
    throw err
  }
}

module.exports = {initialize}
