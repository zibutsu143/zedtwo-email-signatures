CREATE TABLE IF NOT EXISTS platform_admins (
  id TEXT PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,
  data TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS platform_sessions (
  id TEXT PRIMARY KEY,
  data TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS platform_settings (
  id TEXT PRIMARY KEY,
  data TEXT NOT NULL
);
