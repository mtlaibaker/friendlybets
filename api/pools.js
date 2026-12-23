import { query } from '../lib/db.js';
import { handler, json, HttpError } from '../lib/http.js';
import { poolStatus } from '../lib/pools.js';
import { allWinners, standings } from '../lib/standings.js';

// Summary of every pool for the home page, except practice pools. Emails are read only to match a person's entries, and never sent.
export default handler(async request => {
  if (request.method !== 'GET') throw new HttpError(405, 'Method not allowed.');
  const pools = await query('SELECT * FROM pools WHERE NOT practice ORDER BY ends_at DESC, id DESC');
  const entries = await query('SELECT pool_id, name, email, picks, paid FROM entries ORDER BY id');
  const entriesOf = pool => entries.filter(e => e.pool_id === pool.id);
  const finished = pools.filter(pool => poolStatus(pool) === 'finished');
  return json({
    allWinners: allWinners(finished.map(pool => ({ pool, entries: entriesOf(pool) }))),
    pools: pools.map(pool => {
      const own = entriesOf(pool);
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
