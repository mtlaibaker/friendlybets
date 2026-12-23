import { query } from '../lib/db.js';
import { handler, json, HttpError } from '../lib/http.js';
import { poolStatus } from '../lib/pools.js';
import { standings } from '../lib/standings.js';

// Summary of every pool for the home page. Contains no email addresses.
export default handler(async request => {
  if (request.method !== 'GET') throw new HttpError(405, 'Method not allowed.');
  const pools = await query('SELECT * FROM pools ORDER BY ends_at DESC, id DESC');
  const entries = await query('SELECT pool_id, name, picks, paid FROM entries ORDER BY id');
  return json({
    pools: pools.map(pool => {
      const own = entries.filter(e => e.pool_id === pool.id);
      const status = poolStatus(pool);
      return {
        slug: pool.slug, name: pool.name, page: pool.page, dates: pool.event_dates, status,
        opensAt: pool.opens_at, locksAt: pool.locks_at, entryFee: pool.entry_fee,
        entries: own.length,
        pot: own.filter(e => e.paid).length * pool.entry_fee,
        winners: status === 'finished' ? standings(pool, own).filter(s => s.rank === 1) : [],
      };
    }),
  });
});
