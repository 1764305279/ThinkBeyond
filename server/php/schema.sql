-- Create only inside a new, dedicated database. Amounts are stored in trillionths.
CREATE TABLE IF NOT EXISTS settings (
  id INT PRIMARY KEY, registration TINYINT NOT NULL DEFAULT 1, gift INT NOT NULL DEFAULT 0,
  daily INT NOT NULL DEFAULT 60, online TINYINT NOT NULL DEFAULT 1, revision INT NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE={{data_collation}};
CREATE TABLE IF NOT EXISTS accounts (
  id INT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(24) COLLATE {{name_collation}} NOT NULL UNIQUE,
  verifier VARCHAR(255) NOT NULL, role ENUM('admin','user') NOT NULL,
  balance INT NOT NULL DEFAULT 0 CHECK(balance BETWEEN 0 AND 1000000000),
  enabled TINYINT NOT NULL DEFAULT 1, created BIGINT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE={{data_collation}};
CREATE TABLE IF NOT EXISTS sessions (
  digest CHAR(64) PRIMARY KEY, owner INT NOT NULL, expires BIGINT NOT NULL,
  FOREIGN KEY(owner) REFERENCES accounts(id), INDEX(expires)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE={{data_collation}};
CREATE TABLE IF NOT EXISTS attempts (
  ip_hash CHAR(64) PRIMARY KEY, start_ms BIGINT NOT NULL, hits INT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE={{data_collation}};
CREATE TABLE IF NOT EXISTS account_emails (
  email VARCHAR(254) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  owner INT NOT NULL UNIQUE, FOREIGN KEY(owner) REFERENCES accounts(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE={{data_collation}};
CREATE TABLE IF NOT EXISTS mail_attempts (
  id BIGINT AUTO_INCREMENT PRIMARY KEY, recipient CHAR(64) NOT NULL, ip_hash CHAR(64) NOT NULL,
  created BIGINT NOT NULL, digest CHAR(64) DEFAULT NULL, failures INT NOT NULL DEFAULT 0,
  INDEX(recipient,created), INDEX(ip_hash,created), INDEX(created)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE={{data_collation}};
CREATE TABLE IF NOT EXISTS models (
  id INT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(32) COLLATE {{name_collation}} NOT NULL UNIQUE,
  channel VARCHAR(24) NOT NULL, upstream VARCHAR(100) NOT NULL, description VARCHAR(100) NOT NULL,
  price INT NOT NULL, enabled TINYINT NOT NULL DEFAULT 0, revision INT NOT NULL DEFAULT 1,
  UNIQUE(channel, upstream)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE={{data_collation}};
CREATE TABLE IF NOT EXISTS retail_quotes (
  model INT NOT NULL, revision INT NOT NULL, price INT NOT NULL, channel VARCHAR(24) NOT NULL,
  upstream VARCHAR(100) NOT NULL, PRIMARY KEY(model,revision), FOREIGN KEY(model) REFERENCES models(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE={{data_collation}};
CREATE TABLE IF NOT EXISTS channel_state (
  id VARCHAR(24) PRIMARY KEY, enabled TINYINT NOT NULL, revision INT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE={{data_collation}};
CREATE TABLE IF NOT EXISTS purchase_prices (
  id INT AUTO_INCREMENT PRIMARY KEY, model INT NOT NULL, channel VARCHAR(24) NOT NULL,
  upstream VARCHAR(100) NOT NULL, terms TEXT NOT NULL, created BIGINT NOT NULL,
  actor INT NOT NULL, note VARCHAR(80) NOT NULL, FOREIGN KEY(model) REFERENCES models(id),
  FOREIGN KEY(actor) REFERENCES accounts(id), INDEX(model, channel, upstream, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE={{data_collation}};
CREATE TABLE IF NOT EXISTS jobs (
  id INT AUTO_INCREMENT PRIMARY KEY, owner INT NOT NULL, request VARCHAR(80) NOT NULL,
  fingerprint VARCHAR(128) NOT NULL, kind VARCHAR(16) NOT NULL, model INT NOT NULL,
  name VARCHAR(32) NOT NULL, channel VARCHAR(24) NOT NULL, upstream VARCHAR(100) NOT NULL,
  price INT NOT NULL, status ENUM('pending','success','failed') NOT NULL, reason VARCHAR(100),
  created BIGINT NOT NULL, duration BIGINT, input BIGINT, output BIGINT, result TEXT, quote_revision INT,
  UNIQUE(owner, request), FOREIGN KEY(owner) REFERENCES accounts(id), FOREIGN KEY(model) REFERENCES models(id),
  INDEX(owner,created), INDEX(status,created), INDEX(channel,id), INDEX(created)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE={{data_collation}};
CREATE TABLE IF NOT EXISTS calls (
  id INT AUTO_INCREMENT PRIMARY KEY, job INT NOT NULL, attempt INT NOT NULL, started BIGINT NOT NULL,
  duration BIGINT, status ENUM('pending','success','failed') NOT NULL, reason VARCHAR(100),
  input BIGINT, output BIGINT, cost_pico DECIMAL(50,0), currency CHAR(3), connected TINYINT,
  structured TINYINT, validated TINYINT, purchase INT, cache_read BIGINT, cache_write BIGINT,
  response_model VARCHAR(128), response_id VARCHAR(128), usage_invalid TINYINT,
  UNIQUE(job,attempt), FOREIGN KEY(job) REFERENCES jobs(id), FOREIGN KEY(purchase) REFERENCES purchase_prices(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE={{data_collation}};
CREATE TABLE IF NOT EXISTS ledger (
  id INT AUTO_INCREMENT PRIMARY KEY, owner INT NOT NULL, kind VARCHAR(16) NOT NULL,
  delta INT NOT NULL, balance INT NOT NULL, note VARCHAR(160) NOT NULL, actor INT NOT NULL,
  job INT UNIQUE, request VARCHAR(80) UNIQUE, created BIGINT NOT NULL,
  FOREIGN KEY(owner) REFERENCES accounts(id), FOREIGN KEY(actor) REFERENCES accounts(id),
  FOREIGN KEY(job) REFERENCES jobs(id), INDEX(owner,id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE={{data_collation}};
CREATE TABLE IF NOT EXISTS audit (
  id INT AUTO_INCREMENT PRIMARY KEY, actor INT NOT NULL, action VARCHAR(64) NOT NULL,
  detail TEXT NOT NULL, created BIGINT NOT NULL, FOREIGN KEY(actor) REFERENCES accounts(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE={{data_collation}};
CREATE TABLE IF NOT EXISTS reviews (
  id INT AUTO_INCREMENT PRIMARY KEY, owner INT NOT NULL, `release` VARCHAR(80) NOT NULL,
  public_id VARCHAR(80) UNIQUE NOT NULL, snapshot MEDIUMTEXT NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'pending', reason VARCHAR(240) NOT NULL DEFAULT '',
  actor INT, created BIGINT NOT NULL, decided BIGINT, UNIQUE(owner,`release`),
  FOREIGN KEY(owner) REFERENCES accounts(id), FOREIGN KEY(actor) REFERENCES accounts(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE={{data_collation}};
CREATE TABLE IF NOT EXISTS reports (
  id INT AUTO_INCREMENT PRIMARY KEY, review INT NOT NULL, reporter INT NOT NULL,
  reason VARCHAR(240) NOT NULL, created BIGINT NOT NULL, resolved INT,
  UNIQUE(review,reporter), FOREIGN KEY(review) REFERENCES reviews(id),
  FOREIGN KEY(reporter) REFERENCES accounts(id), FOREIGN KEY(resolved) REFERENCES accounts(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE={{data_collation}};
CREATE TABLE IF NOT EXISTS agent_teams (
  id INT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(32) NOT NULL UNIQUE, description VARCHAR(120) NOT NULL,
  model INT NOT NULL, roles TEXT NOT NULL, enabled TINYINT NOT NULL, revision INT NOT NULL DEFAULT 1,
  FOREIGN KEY(model) REFERENCES models(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE={{data_collation}};
CREATE TABLE IF NOT EXISTS agent_roles (
  id VARCHAR(48) PRIMARY KEY, name VARCHAR(60) NOT NULL, kind VARCHAR(12) NOT NULL, description VARCHAR(240) NOT NULL,
  soul TEXT NOT NULL, default_prompt MEDIUMTEXT NOT NULL, `system` TINYINT NOT NULL DEFAULT 0,
  enabled TINYINT NOT NULL DEFAULT 1, revision INT NOT NULL DEFAULT 1, created BIGINT NOT NULL, updated BIGINT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE={{data_collation}};
CREATE TABLE IF NOT EXISTS agent_settings (
  id INT PRIMARY KEY, main_role VARCHAR(48) NOT NULL, soul TEXT NOT NULL, default_prompt MEDIUMTEXT NOT NULL,
  question_policy TEXT NOT NULL, max_parallel INT NOT NULL, max_attempts INT NOT NULL,
  revision INT NOT NULL, updated BIGINT NOT NULL, FOREIGN KEY(main_role) REFERENCES agent_roles(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE={{data_collation}};
CREATE TABLE IF NOT EXISTS agent_lead_skills (
  id VARCHAR(48) PRIMARY KEY, position INT NOT NULL, name VARCHAR(100) NOT NULL, instructions TEXT NOT NULL,
  enabled TINYINT NOT NULL, revision INT NOT NULL, updated BIGINT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE={{data_collation}};
CREATE TABLE IF NOT EXISTS agent_skills (
  id VARCHAR(48) PRIMARY KEY, pinned_commit CHAR(40) NOT NULL, enabled TINYINT NOT NULL,
  revision INT NOT NULL, updated BIGINT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE={{data_collation}};
CREATE TABLE IF NOT EXISTS asset_catalog (
  id INT AUTO_INCREMENT PRIMARY KEY, category VARCHAR(12) NOT NULL, name VARCHAR(80) NOT NULL,
  tags TEXT NOT NULL, description TEXT NOT NULL, usage_notes TEXT NOT NULL, files TEXT NOT NULL,
  search_text TEXT NOT NULL, enabled TINYINT NOT NULL, revision INT NOT NULL, updated BIGINT NOT NULL,
  INDEX asset_order(category,updated,id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE={{data_collation}};
CREATE TABLE IF NOT EXISTS asset_parts (
  asset_id INT NOT NULL, slot INT NOT NULL, part_no INT NOT NULL, content MEDIUMBLOB NOT NULL,
  PRIMARY KEY(asset_id,slot,part_no), FOREIGN KEY(asset_id) REFERENCES asset_catalog(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE={{data_collation}};
CREATE TABLE IF NOT EXISTS budgets (
  currency CHAR(3) PRIMARY KEY, revision INT NOT NULL, limits_json TEXT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE={{data_collation}};
CREATE TABLE IF NOT EXISTS risk_policies (
  revision INT PRIMARY KEY, rules MEDIUMTEXT NOT NULL, actor INT, note VARCHAR(160) NOT NULL, created BIGINT NOT NULL,
  FOREIGN KEY(actor) REFERENCES accounts(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE={{data_collation}};
CREATE TABLE IF NOT EXISTS risk_decisions (
  id BIGINT AUTO_INCREMENT PRIMARY KEY, owner INT NOT NULL, request_hash CHAR(64) NOT NULL,
  kind VARCHAR(32) NOT NULL, status VARCHAR(32) NOT NULL, reason VARCHAR(100) NOT NULL,
  revision INT NOT NULL, created BIGINT NOT NULL, UNIQUE(owner,request_hash), INDEX(created), INDEX(owner,created),
  FOREIGN KEY(owner) REFERENCES accounts(id), FOREIGN KEY(revision) REFERENCES risk_policies(revision)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE={{data_collation}};
CREATE TABLE IF NOT EXISTS compute_accounts (
  id INT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(100) COLLATE {{name_collation}} NOT NULL UNIQUE,
  protocol ENUM('compatible','openai','deepseek') NOT NULL, url TEXT NOT NULL, api_key TEXT NOT NULL,
  enabled TINYINT NOT NULL DEFAULT 1, revision INT NOT NULL DEFAULT 1, created BIGINT NOT NULL, updated BIGINT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE={{data_collation}};
CREATE TABLE IF NOT EXISTS compute_pricing (
  id INT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(100) COLLATE {{name_collation}} NOT NULL UNIQUE,
  unit ENUM('call','token') NOT NULL, billing_event ENUM('success','response') NOT NULL,
  price INT NOT NULL DEFAULT 0, input_rate BIGINT NOT NULL DEFAULT 0, output_rate BIGINT NOT NULL DEFAULT 0,
  enabled TINYINT NOT NULL DEFAULT 1, revision INT NOT NULL DEFAULT 1, created BIGINT NOT NULL, updated BIGINT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE={{data_collation}};
CREATE TABLE IF NOT EXISTS compute_groups (
  id INT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(100) COLLATE {{name_collation}} NOT NULL UNIQUE,
  description VARCHAR(240) NOT NULL DEFAULT '', account_id INT NOT NULL, upstream VARCHAR(100) NOT NULL,
  pricing_id INT NOT NULL, enabled TINYINT NOT NULL DEFAULT 1, revision INT NOT NULL DEFAULT 1,
  created BIGINT NOT NULL, updated BIGINT NOT NULL, FOREIGN KEY(account_id) REFERENCES compute_accounts(id),
  FOREIGN KEY(pricing_id) REFERENCES compute_pricing(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE={{data_collation}};
CREATE TABLE IF NOT EXISTS compute_group_members (
  id INT AUTO_INCREMENT PRIMARY KEY, group_id INT NOT NULL, account_id INT NOT NULL,
  priority INT NOT NULL DEFAULT 0, created BIGINT NOT NULL, updated BIGINT NOT NULL,
  UNIQUE(group_id,account_id), FOREIGN KEY(group_id) REFERENCES compute_groups(id),
  FOREIGN KEY(account_id) REFERENCES compute_accounts(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE={{data_collation}};
CREATE TABLE IF NOT EXISTS game_forks (
  review INT PRIMARY KEY, parent_id VARCHAR(80) NOT NULL,
  INDEX(parent_id,review), FOREIGN KEY(review) REFERENCES reviews(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE={{data_collation}};
CREATE TABLE IF NOT EXISTS game_comments (
  id INT AUTO_INCREMENT PRIMARY KEY, game VARCHAR(80) NOT NULL, owner INT NOT NULL,
  byline VARCHAR(24) NOT NULL, body VARCHAR(500) NOT NULL, created BIGINT NOT NULL,
  request_id VARCHAR(80) NOT NULL, UNIQUE(owner,request_id), INDEX(game,id),
  FOREIGN KEY(owner) REFERENCES accounts(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE={{data_collation}};
CREATE TABLE IF NOT EXISTS work_versions (
  review INT PRIMARY KEY, work_id VARCHAR(41) NOT NULL, group_key CHAR(64) NOT NULL, edition INT NOT NULL,
  INDEX(group_key), INDEX(work_id,edition,review), FOREIGN KEY(review) REFERENCES reviews(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE={{data_collation}};
CREATE TABLE IF NOT EXISTS service_meta (
  id INT PRIMARY KEY, schema_version INT NOT NULL, mode VARCHAR(10) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE={{data_collation}};
