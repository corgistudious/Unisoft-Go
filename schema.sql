-- Apply manually after creating your free D1 database.
CREATE TABLE IF NOT EXISTS posts (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 kind TEXT NOT NULL CHECK (kind IN ('news','events')),
 title TEXT NOT NULL,
 summary TEXT NOT NULL DEFAULT '',
 published INTEGER NOT NULL DEFAULT 0 CHECK (published IN (0,1)),
 published_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_posts_public ON posts(kind, published, published_at DESC);
-- No public registration, OTP, reward delivery or administrator mutations until security review.
