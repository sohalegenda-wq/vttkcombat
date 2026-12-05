CREATE TABLE IF NOT EXISTS users (
  username   TEXT PRIMARY KEY,
  tg_id      TEXT,
  fighter_id INTEGER,
  streak     INTEGER DEFAULT 0,
  last_login TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS fighters (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  name     TEXT NOT NULL,
  div      TEXT NOT NULL,              -- light | middle | heavy
  rank     INTEGER NOT NULL,
  img      TEXT,
  record   TEXT DEFAULT '0-0-0',
  status   TEXT DEFAULT 'Проспект',
  champion INTEGER DEFAULT 0,
  owner    TEXT,
  balance  INTEGER DEFAULT 10000,
  strike   INTEGER DEFAULT 70,
  defence  INTEGER DEFAULT 70,
  grap     INTEGER DEFAULT 70,
  stam     INTEGER DEFAULT 70,
  popularity INTEGER DEFAULT 0,
  rep_up   INTEGER DEFAULT 0,
  rep_down INTEGER DEFAULT 0,
  boost    TEXT,
  unranked INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS bouts (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  page      INTEGER DEFAULT 0,          -- 0 = текущий кард, 1+ = следующие
  tournament TEXT,
  a_id      INTEGER NOT NULL,
  b_id      INTEGER NOT NULL,
  importance TEXT,
  is_title  INTEGER DEFAULT 0,
  odds_a    REAL DEFAULT 1.8,
  odds_b    REAL DEFAULT 2.0,
  winner_id INTEGER,
  method    TEXT,
  round     TEXT,
  time      TEXT,
  cancelled INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS bets (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT,
  fighter_id INTEGER,
  bout_id INTEGER,
  pick_id INTEGER,
  amount  INTEGER,
  odds    REAL,
  settled INTEGER DEFAULT 0,
  won     INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS items (
  id   INTEGER PRIMARY KEY AUTOINCREMENT,
  fighter_id INTEGER,
  kind TEXT,                            -- car | home | acc
  name TEXT,
  price INTEGER
);

CREATE TABLE IF NOT EXISTS history (
  id   INTEGER PRIMARY KEY AUTOINCREMENT,
  fighter_id INTEGER,
  opponent TEXT,
  win  INTEGER,
  method TEXT,
  round TEXT,
  time TEXT
);

CREATE TABLE IF NOT EXISTS injuries (
  fighter_id INTEGER PRIMARY KEY,
  type TEXT,
  severity TEXT,
  miss INTEGER,
  price INTEGER
);

CREATE TABLE IF NOT EXISTS hall (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT,
  dossier TEXT
);

CREATE TABLE IF NOT EXISTS quests (
  username TEXT,
  day TEXT,
  key TEXT,
  done INTEGER DEFAULT 0,
  claimed INTEGER DEFAULT 0,
  PRIMARY KEY (username, day, key)
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT
);

INSERT OR IGNORE INTO settings (key,value) VALUES ('bets_open','1'),('cut_open','1');

CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  text TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);
