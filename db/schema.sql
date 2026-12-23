-- Safe to run repeatedly; the Vercel build runs it on every deployment.
CREATE TABLE IF NOT EXISTS pools (
  id          serial PRIMARY KEY,
  slug        text NOT NULL UNIQUE,
  name        text NOT NULL,
  kind        text NOT NULL CHECK (kind IN ('golf', 'bracket')),
  page        text,                               -- NULL until the pool has a page
  event_dates text NOT NULL,
  opens_at    timestamptz,
  locks_at    timestamptz,
  ends_at     timestamptz NOT NULL,
  locked      boolean NOT NULL DEFAULT false,
  entry_fee   integer NOT NULL DEFAULT 10,
  rules       jsonb NOT NULL,                     -- how prizes are split, see lib/standings.js
  config      jsonb NOT NULL DEFAULT '{}',        -- golf: {players}; bracket: {bracket}
  results     jsonb
);

CREATE TABLE IF NOT EXISTS entries (
  id           serial PRIMARY KEY,
  pool_id      integer NOT NULL REFERENCES pools(id),
  name         text NOT NULL,
  email        text NOT NULL DEFAULT '',
  picks        jsonb NOT NULL,
  paid         boolean NOT NULL DEFAULT false,
  submitted_at timestamptz DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS entries_pool_name ON entries (pool_id, lower(name));

CREATE TABLE IF NOT EXISTS admin_attempts (
  ip text NOT NULL,
  at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS admin_attempts_ip_at ON admin_attempts (ip, at);
