import { isAdmin, requireAdmin } from '../lib/admin.js';
import { query } from '../lib/db.js';
import { handler, json, readBody, HttpError } from '../lib/http.js';
import { notify } from '../lib/notify.js';
import { getPool, nflWinners, poolStatus, saveEntry } from '../lib/pools.js';
import { scoreEntry, standings } from '../lib/standings.js';
import { CONFERENCES, SEEDS } from '../public/nfl-bracket.js';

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
    ...(pool.kind === 'nfl' && {
      status: poolStatus(pool), opensAt: pool.opens_at, locksAt: pool.locks_at,
      points: rows.map(row => scoreEntry(pool, row.picks)), // same order as entries
      standings: standings(pool, rows),
    }),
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
    let value = objectOr(results, null);
    if (value && pool.kind === 'nfl') value = nflWinners(value, pool, { complete: false });
    await query('UPDATE pools SET results = $2::jsonb WHERE id = $1', [pool.id, value && JSON.stringify(value)]);
  },
  async setLocked(pool, { locked }) {
    // Unlocking after the automatic closing time also clears it, or the pool would lock again at once.
    await query('UPDATE pools SET locked = $2, locks_at = CASE WHEN $2 OR locks_at > now() THEN locks_at END WHERE id = $1', [pool.id, locked === true]);
  },
  async setTimes(pool, { opensAt, locksAt }) {
    const [opens, locks] = [new Date(opensAt), new Date(locksAt)];
    if (!(opens < locks && locks < new Date(pool.ends_at))) throw new HttpError(400, 'Picks must open before they close, and close before the event ends.');
    await query('UPDATE pools SET opens_at = $2, locks_at = $3 WHERE id = $1', [pool.id, opens.toISOString(), locks.toISOString()]);
  },
  async setPlayers(pool, { players }) {
    if (!Array.isArray(players) || players.some(p => typeof p !== 'string')) throw new HttpError(400, 'Player list is not valid.');
    await setConfig(pool, 'players', players);
  },
  async setBracket(pool, { bracket }) {
    let value = objectOr(bracket, {});
    if (pool.kind === 'nfl') {
      const keys = Object.keys(CONFERENCES).flatMap(c => SEEDS.map(s => c + s));
      value = Object.fromEntries(keys.map(k => [k, String(value[k] ?? '').trim()]).filter(([, team]) => team));
      if (new Set(Object.values(value)).size !== Object.keys(value).length) throw new HttpError(400, 'A team is entered twice.');
    }
    await setConfig(pool, 'bracket', value);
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
    const emailed = await notify(pool, saved, new URL(request.url).origin);
    return json({ ok: true, updated: saved.updated, emailed });
  }
  if (!Object.hasOwn(adminActions, body.action)) throw new HttpError(400, 'Unknown action.');
  requireAdmin(request);
  await adminActions[body.action](await getPool(slug), body);
  return json({ ok: true });
});
