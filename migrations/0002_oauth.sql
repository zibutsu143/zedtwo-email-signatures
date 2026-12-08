CREATE TABLE IF NOT EXISTS oauth_states (
  state TEXT PRIMARY KEY,
  data TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS oauth_connections (
  tenant_id TEXT PRIMARY KEY,
  provider TEXT NOT NULL DEFAULT 'microsoft',
  data TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
