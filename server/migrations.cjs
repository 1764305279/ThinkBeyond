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
