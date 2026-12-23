import { query } from './db.js';
import { getPool } from './pools.js';
import { standings } from './standings.js';

// Sheets usually returns ISO dates. Older golf rows can hold plain local text, and every
// 2026 pool ran during Eastern Daylight Time.
export function parseTime(ts) {
  if (!ts) return null;
  const date = new Date(/^\d{4}-/.test(ts) ? ts : `${ts} GMT-0400`);
  return isNaN(date) ? null : date.toISOString();
}

export async function importPool(slug, data, { replace = false } = {}) {
  const pool = await getPool(slug);
  const [{ count }] = await query('SELECT count(*)::int AS count FROM entries WHERE pool_id = $1', [pool.id]);
  if (count && !replace) throw new Error(`already has ${count} entries; use --replace to overwrite them`);

  const rows = data.entries.filter(e => String(e.name ?? '').trim()).map(e => {
    const { name, email, ts, paid, picks, ...golf } = e;
    return { name: String(name), email: String(email ?? ''), paid: paid === true, submitted_at: parseTime(ts), picks: pool.kind === 'golf' ? golf : picks };
  });
  if (count) await query('DELETE FROM entries WHERE pool_id = $1', [pool.id]);
  await query(
    `INSERT INTO entries (pool_id, name, email, paid, submitted_at, picks)
     SELECT $1, r.name, r.email, r.paid, r.submitted_at, r.picks
       FROM jsonb_to_recordset($2::jsonb) AS r(name text, email text, paid boolean, submitted_at timestamptz, picks jsonb)`,
    [pool.id, JSON.stringify(rows)]);
  const config = pool.kind === 'golf' ? { players: data.players || [] } : { bracket: data.bracket || {} };
  const [updated] = await query('UPDATE pools SET config = $2::jsonb, results = $3::jsonb WHERE id = $1 RETURNING *',
    [pool.id, JSON.stringify(config), data.results ? JSON.stringify(data.results) : null]);
  const stored = await query('SELECT name, picks, paid FROM entries WHERE pool_id = $1 ORDER BY id', [pool.id]);
  return {
    read: data.entries.length, stored: stored.length, paid: stored.filter(e => e.paid).length,
    noTime: rows.filter(r => !r.submitted_at).length,
    top: standings(updated, stored).slice(0, 3),
  };
}
