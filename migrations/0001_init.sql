-- Grand Theft Fail: observations only. The roster lives in config/watchers.ts.

CREATE TABLE checks (
  id              INTEGER PRIMARY KEY,
  watcher_id      TEXT NOT NULL,
  checked_at      TEXT NOT NULL,          -- ISO 8601 UTC
  ok              INTEGER NOT NULL,
  http_status     INTEGER,
  response_ms     INTEGER,
  error_class     TEXT,                   -- dns | tls | timeout | http | parked | robots
  tls_ok          INTEGER,
  parked          INTEGER NOT NULL DEFAULT 0,
  final_url       TEXT,
  content_hash    TEXT,
  real_change     INTEGER NOT NULL DEFAULT 0,
  rendered        INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX idx_checks_watcher_time ON checks (watcher_id, checked_at);

CREATE TABLE extractions (
  check_id                 INTEGER PRIMARY KEY REFERENCES checks(id) ON DELETE CASCADE,
  watcher_id               TEXT NOT NULL,
  checked_at               TEXT NOT NULL,
  port_status              TEXT,           -- 'no' | 'yes' | 'unknown'
  port_leader              TEXT,           -- normalized
  port_leader_raw          TEXT,
  leader_completion_pct    REAL,
  contenders_json          TEXT,
  day_counter              INTEGER,
  claimed_start_date       TEXT,
  claimed_last_updated_at  TEXT,
  predicted_dates_json     TEXT,
  citations_count          INTEGER,
  top_source               TEXT,
  claimed_visitors         INTEGER,
  extraction_method        TEXT NOT NULL,  -- 'selector' | 'ai' | 'none'
  extraction_errors_json   TEXT
);
CREATE INDEX idx_extractions_watcher_time ON extractions (watcher_id, checked_at);

CREATE TABLE daily_profile (
  watcher_id         TEXT NOT NULL,
  date               TEXT NOT NULL,        -- YYYY-MM-DD UTC
  page_weight_bytes  INTEGER,
  request_count      INTEGER,
  js_bytes           INTEGER,
  frameworks_json    TEXT,
  ad_networks_json   TEXT,
  ads_count          INTEGER,
  donation_links     INTEGER,
  affiliate_links    INTEGER,
  fingerprint_json   TEXT,
  template_family    TEXT,
  domain_created_at  TEXT,
  registrar          TEXT,
  tld                TEXT,
  host               TEXT,
  cert_issuer        TEXT,
  github_json        TEXT,
  robots_allowed     INTEGER,
  PRIMARY KEY (watcher_id, date)
);

CREATE TABLE daily_rollup (
  watcher_id             TEXT NOT NULL,
  date                   TEXT NOT NULL,
  checks                 INTEGER NOT NULL,
  ok_checks              INTEGER NOT NULL,
  uptime_pct             REAL,
  median_response_ms     INTEGER,
  real_changes           INTEGER NOT NULL,
  form                   TEXT NOT NULL,    -- 'updated' | 'stale' | 'down'
  leader_completion_pct  REAL,
  no_streak_days         INTEGER,
  points                 REAL,
  rank                   INTEGER,
  points_breakdown_json  TEXT,
  PRIMARY KEY (watcher_id, date)
);

CREATE TABLE events (
  id          INTEGER PRIMARY KEY,
  watcher_id  TEXT,                        -- null for league-wide events
  at          TEXT NOT NULL,
  kind        TEXT NOT NULL,
  data_json   TEXT,
  text        TEXT NOT NULL
);
CREATE INDEX idx_events_at ON events (at);
