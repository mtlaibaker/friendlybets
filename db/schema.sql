-- Safe to run repeatedly; the Vercel build runs it on every deployment.
CREATE TABLE IF NOT EXISTS pools (
  id          serial PRIMARY KEY,
  slug        text NOT NULL UNIQUE,
  name        text NOT NULL,
  kind        text NOT NULL CHECK (kind IN ('golf', 'bracket', 'nfl')),
  page        text,                               -- NULL until the pool has a page
  event_dates text NOT NULL,
  opens_at    timestamptz,
  locks_at    timestamptz,
  ends_at     timestamptz NOT NULL,
  locked      boolean NOT NULL DEFAULT false,
  entry_fee   integer NOT NULL DEFAULT 10,
  rules       jsonb NOT NULL,                     -- how prizes are split, see lib/standings.js
  config      jsonb NOT NULL DEFAULT '{}',        -- golf: {players}; bracket and nfl: {bracket}
  results     jsonb,
  practice    boolean NOT NULL DEFAULT false      -- true: for trying things out, so it is left out of everything but its own page
);

-- Databases created before the practice pool existed
ALTER TABLE pools ADD COLUMN IF NOT EXISTS practice boolean NOT NULL DEFAULT false;

-- Databases created before the NFL page existed
ALTER TABLE pools DROP CONSTRAINT IF EXISTS pools_kind_check;
ALTER TABLE pools ADD CONSTRAINT pools_kind_check CHECK (kind IN ('golf', 'bracket', 'nfl'));
UPDATE pools SET kind = 'nfl', page = 'nfl-playoffs.html' WHERE slug = 'nfl-playoffs-2027' AND kind = 'bracket';

UPDATE pools SET page = 'nfl-playoffs.html?practice' WHERE slug = 'nfl-practice' AND page IS NULL;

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

-- Details the organiser adds on the Users page. A person is their email address, see lib/people.js
CREATE TABLE IF NOT EXISTS people (
  email      text PRIMARY KEY CHECK (email = lower(email)),
  first_name text NOT NULL DEFAULT '',
  last_name  text NOT NULL DEFAULT '',
  nickname   text NOT NULL DEFAULT ''
);

-- Confirmation emails sent in the last day, to limit them. See lib/notify.js
CREATE TABLE IF NOT EXISTS confirmations (
  email text NOT NULL,
  at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS admin_attempts (
  ip text NOT NULL,
  at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS admin_attempts_ip_at ON admin_attempts (ip, at);
