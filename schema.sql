-- Golf Game Plan cloud tables for Cloudflare D1.
-- Paste this whole file into the D1 Console and click Execute.
-- Safe to run more than once.

CREATE TABLE IF NOT EXISTS rounds (
  id TEXT PRIMARY KEY,
  player_key TEXT NOT NULL DEFAULT 'default',
  course_id TEXT NOT NULL,
  course_name TEXT NOT NULL,
  tee TEXT,
  played_date TEXT,
  payload_json TEXT NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_rounds_player_date
  ON rounds (player_key, played_date DESC);

CREATE TABLE IF NOT EXISTS live_rounds (
  room_code TEXT PRIMARY KEY,
  course_id TEXT NOT NULL,
  tee TEXT,
  payload_json TEXT NOT NULL,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS community_courses (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  name_key TEXT NOT NULL,
  city TEXT,
  region TEXT,
  country TEXT,
  lat REAL,
  lon REAL,
  osm_ref TEXT UNIQUE,
  scorecard_json TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'user-entered',
  submitted_by TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_community_courses_lat_lon
  ON community_courses (lat, lon);

CREATE INDEX IF NOT EXISTS idx_community_courses_name
  ON community_courses (name_key);
