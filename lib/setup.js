import { readFile } from 'node:fs/promises';
import { POOLS } from '../db/pools.js';
import { query } from './db.js';

export async function setupDatabase() {
  const schema = await readFile(new URL('../db/schema.sql', import.meta.url), 'utf8');
  const statements = schema.replace(/--.*$/gm, '').split(';').map(s => s.trim()).filter(Boolean);
  for (const statement of statements) await query(statement);
  for (const p of POOLS) {
    // Previews can share the live database, where the site may not know yet to leave out a practice pool.
    if (p.practice && process.env.VERCEL_ENV === 'preview') continue;
    await query(
      `INSERT INTO pools (slug, name, kind, page, event_dates, opens_at, locks_at, ends_at, locked, rules, config, practice)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11::jsonb,$12) ON CONFLICT (slug) DO NOTHING`,
      [p.slug, p.name, p.kind, p.page, p.event_dates, p.opens_at ?? null, p.locks_at ?? null, p.ends_at, p.locked, JSON.stringify(p.rules),
        JSON.stringify(p.config ?? {}), p.practice ?? false]
    );
  }
}
