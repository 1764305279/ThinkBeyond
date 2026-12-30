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
   UPDATE calls SET posted_pico=cost_pico WHERE cost_pico IS NOT NULL;`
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
