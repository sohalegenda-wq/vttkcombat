CREATE TABLE IF NOT EXISTS training_sessions (
  fighter_id INTEGER PRIMARY KEY,
  bout_id INTEGER NOT NULL,
  skill TEXT NOT NULL,
  attempts INTEGER DEFAULT 0,
  failures INTEGER DEFAULT 0,
  completed INTEGER DEFAULT 0,
  tries INTEGER DEFAULT 0,
  updated_at TEXT DEFAULT (datetime('now'))
);
