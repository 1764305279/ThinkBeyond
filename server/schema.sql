PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
PRAGMA busy_timeout = 5000;
CREATE TABLE IF NOT EXISTS accounts (
  id INTEGER PRIMARY KEY,
  name TEXT UNIQUE NOT NULL COLLATE NOCASE,
  verifier TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('admin','user')),
  balance INTEGER NOT NULL DEFAULT 0 CHECK(balance >= 0),
  enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1)),
  created INTEGER NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS sessions (
  digest TEXT PRIMARY KEY,
  owner INTEGER NOT NULL REFERENCES accounts(id),
  expires INTEGER NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS expiry ON sessions(expires);
CREATE TABLE IF NOT EXISTS settings (
  id INTEGER PRIMARY KEY CHECK(id = 1),
  registration INTEGER NOT NULL DEFAULT 1,
  gift INTEGER NOT NULL DEFAULT 0,
  daily INTEGER NOT NULL DEFAULT 60,
  online INTEGER NOT NULL DEFAULT 1,
  revision INTEGER NOT NULL DEFAULT 1
) STRICT;
INSERT OR IGNORE INTO settings(id) VALUES(1);
CREATE TABLE IF NOT EXISTS models (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE COLLATE NOCASE,
  channel TEXT NOT NULL,
  upstream TEXT NOT NULL,
  description TEXT NOT NULL,
  price INTEGER NOT NULL CHECK(price >= 0),
  enabled INTEGER NOT NULL DEFAULT 0,
  revision INTEGER NOT NULL DEFAULT 1,
  UNIQUE(channel, upstream)
) STRICT;
CREATE TABLE IF NOT EXISTS jobs (
  id INTEGER PRIMARY KEY,
  owner INTEGER NOT NULL REFERENCES accounts(id),
  request TEXT NOT NULL,
  fingerprint TEXT NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('create','edit','remix','probe')),
  model INTEGER NOT NULL REFERENCES models(id),
  name TEXT NOT NULL,
  channel TEXT NOT NULL,
  upstream TEXT NOT NULL,
  price INTEGER NOT NULL CHECK(price >= 0),
  status TEXT NOT NULL CHECK(status IN ('pending','success','failed')),
  reason TEXT,
  created INTEGER NOT NULL,
  duration INTEGER,
  input INTEGER, output INTEGER,
  result TEXT,
  UNIQUE(owner, request)
) STRICT;
CREATE INDEX IF NOT EXISTS jobs_owner_time ON jobs(owner,created);
CREATE INDEX IF NOT EXISTS jobs_time ON jobs(created);
CREATE INDEX IF NOT EXISTS jobs_status ON jobs(status,created);
CREATE INDEX IF NOT EXISTS jobs_model ON jobs(model,created);
CREATE TABLE IF NOT EXISTS ledger (
  id INTEGER PRIMARY KEY,
  owner INTEGER NOT NULL REFERENCES accounts(id),
  kind TEXT NOT NULL CHECK(kind IN ('adjust','gift','generate')),
  delta INTEGER NOT NULL,
  balance INTEGER NOT NULL CHECK(balance >= 0),
  note TEXT NOT NULL,
  actor INTEGER NOT NULL REFERENCES accounts(id),
  job INTEGER UNIQUE REFERENCES jobs(id),
  request TEXT UNIQUE,
  created INTEGER NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS ledger_owner ON ledger(owner,id);
CREATE TABLE IF NOT EXISTS audit (
  id INTEGER PRIMARY KEY,
  actor INTEGER NOT NULL REFERENCES accounts(id),
  action TEXT NOT NULL,
  detail TEXT NOT NULL,
  created INTEGER NOT NULL
) STRICT;

-- The submitted snapshot is immutable. A decision only changes its visibility.
CREATE TABLE IF NOT EXISTS reviews (
  id INTEGER PRIMARY KEY,
  owner INTEGER NOT NULL REFERENCES accounts(id),
  release TEXT NOT NULL,
  public_id TEXT NOT NULL UNIQUE,
  snapshot TEXT NOT NULL CHECK(json_valid(snapshot)),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK(status IN ('pending','approved','rejected','removed','withdrawn')),
  reason TEXT NOT NULL DEFAULT '',
  actor INTEGER REFERENCES accounts(id),
  created INTEGER NOT NULL,
  decided INTEGER,
  UNIQUE(owner, release)
) STRICT;
CREATE INDEX IF NOT EXISTS reviews_queue ON reviews(status,id);
CREATE INDEX IF NOT EXISTS reviews_owner ON reviews(owner,id);
CREATE TABLE IF NOT EXISTS reports (
  id INTEGER PRIMARY KEY,
  review INTEGER NOT NULL REFERENCES reviews(id),
  reporter INTEGER NOT NULL REFERENCES accounts(id),
  reason TEXT NOT NULL,
  created INTEGER NOT NULL,
  resolved INTEGER REFERENCES accounts(id),
  UNIQUE(review,reporter)
) STRICT;
CREATE INDEX IF NOT EXISTS open_reports ON reports(review,id) WHERE resolved IS NULL;

-- Private grouping index. Legacy releases without a row remain standalone works.
CREATE TABLE IF NOT EXISTS work_versions (
  review INTEGER PRIMARY KEY REFERENCES reviews(id),
  work_id TEXT NOT NULL, group_key TEXT NOT NULL, edition INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS work_versions_group ON work_versions(group_key);
CREATE INDEX IF NOT EXISTS work_versions_latest ON work_versions(work_id,edition,review);
CREATE TABLE IF NOT EXISTS game_forks (
  review INTEGER PRIMARY KEY REFERENCES reviews(id), parent_id TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS game_forks_parent ON game_forks(parent_id,review);
INSERT OR IGNORE INTO game_forks(review,parent_id)
SELECT id,json_extract(snapshot,'$.line[#-1].id') FROM reviews
WHERE json_array_length(snapshot,'$.line')>0 AND id NOT IN (SELECT review FROM game_forks);
CREATE TABLE IF NOT EXISTS game_comments (
  id INTEGER PRIMARY KEY AUTOINCREMENT, game TEXT NOT NULL, owner INTEGER NOT NULL REFERENCES accounts(id),
  byline TEXT NOT NULL, body TEXT NOT NULL, created INTEGER NOT NULL, request_id TEXT NOT NULL, UNIQUE(owner,request_id)
);
CREATE INDEX IF NOT EXISTS game_comments_game ON game_comments(game,id);
