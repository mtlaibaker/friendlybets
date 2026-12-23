import { isAdmin, requireAdmin } from '../lib/admin.js';
import { query } from '../lib/db.js';
import { handler, json, readBody, HttpError } from '../lib/http.js';
import { notify } from '../lib/notify.js';
import { getPool, poolStatus, saveEntry } from '../lib/pools.js';

async function readPool(pool, admin) {
  const rows = await query('SELECT name, email, picks, paid, submitted_at FROM entries WHERE pool_id = $1 ORDER BY id', [pool.id]);
  const golf = pool.kind === 'golf';
  return {
    entries: rows.map(({ name, email, picks, paid, submitted_at: at }) => ({
      name,
      ...(admin ? { email } : {}), // only the organiser sees email addresses
      ...(golf ? picks : { picks }),
      ts: !at ? '' : golf ? new Date(at).toLocaleString('en-US', { timeZone: 'America/Toronto' }) : at,
      paid,
    })),
    results: pool.results ?? (golf ? null : {}),
    locked: poolStatus(pool) !== 'open',
    admin,
    ...(golf ? { players: pool.config.players || [] } : { bracket: pool.config.bracket || {} }),
  };
}

const objectOr = (value, empty) => {
  if (value == null) return empty;
  if (typeof value !== 'object' || Array.isArray(value)) throw new HttpError(400, 'Request is not valid.');
  return value;
};
const setConfig = (pool, key, value) =>
  query('UPDATE pools SET config = config || $2::jsonb WHERE id = $1', [pool.id, JSON.stringify({ [key]: value })]);

const adminActions = {
  async deleteEntry(pool, { name }) {
    await query('DELETE FROM entries WHERE pool_id = $1 AND lower(name) = lower($2)', [pool.id, String(name)]);
  },
  async clearEntries(pool) {
    await query('DELETE FROM entries WHERE pool_id = $1', [pool.id]);
  },
  async setResults(pool, { results }) {
    const value = objectOr(results, null);
    await query('UPDATE pools SET results = $2::jsonb WHERE id = $1', [pool.id, value && JSON.stringify(value)]);
  },
  async setLocked(pool, { locked }) {
    // Unlocking by hand also clears the automatic closing time, or it would lock again at once.
    await query('UPDATE pools SET locked = $2, locks_at = CASE WHEN $2 THEN locks_at END WHERE id = $1', [pool.id, locked === true]);
  },
  async setPlayers(pool, { players }) {
    if (!Array.isArray(players) || players.some(p => typeof p !== 'string')) throw new HttpError(400, 'Player list is not valid.');
    await setConfig(pool, 'players', players);
  },
  async setBracket(pool, { bracket }) {
    await setConfig(pool, 'bracket', objectOr(bracket, {}));
  },
  async setPaid(pool, { name, paid }) {
    const rows = await query('UPDATE entries SET paid = $3 WHERE pool_id = $1 AND lower(name) = lower($2) RETURNING id',
      [pool.id, String(name), paid === true]);
    if (!rows.length) throw new HttpError(404, 'Entry not found.');
  },
};

export default handler(async request => {
  const slug = new URL(request.url).searchParams.get('pool');
  if (request.method === 'GET') return json(await readPool(await getPool(slug), isAdmin(request)));
  if (request.method !== 'POST') throw new HttpError(405, 'Method not allowed.');

  const body = await readBody(request);
  if (body.action === 'saveEntry') {
    const pool = await getPool(slug);
    const saved = await saveEntry(pool, body.entry);
    await notify(pool, saved);
    return json({ ok: true, updated: saved.updated });
  }
  if (!Object.hasOwn(adminActions, body.action)) throw new HttpError(400, 'Unknown action.');
  requireAdmin(request);
  await adminActions[body.action](await getPool(slug), body);
  return json({ ok: true });
});
