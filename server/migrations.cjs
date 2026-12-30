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
  `CREATE TABLE agent_lead_skills (
     id TEXT PRIMARY KEY,
     position INTEGER NOT NULL,
     name TEXT NOT NULL,
     instructions TEXT NOT NULL,
     enabled INTEGER NOT NULL CHECK(enabled IN (0,1)),
     revision INTEGER NOT NULL,
     updated INTEGER NOT NULL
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
      for (let i = version(db); i < changes.length; i++) {
        db.exec(changes[i])
        db.exec('PRAGMA user_version=' + (i + 1))
      }
    })
  } catch (err) {
    db.close()
    throw err
  }
}

module.exports = {initialize}
