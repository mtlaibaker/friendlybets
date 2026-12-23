import { query } from './db.js';
import { HttpError } from './http.js';
import { GAMES, bracketReady, prune } from '../public/nfl-bracket.js';

export function poolStatus(pool, now = new Date()) {
  if (now >= new Date(pool.ends_at)) return 'finished';
  if (pool.opens_at && now < new Date(pool.opens_at)) return 'upcoming';
  if (pool.locked || (pool.locks_at && now >= new Date(pool.locks_at))) return 'locked';
  return 'open';
}

export async function getPool(slug) {
  const [pool] = await query('SELECT * FROM pools WHERE slug = $1', [slug || '']);
  if (!pool) throw new HttpError(404, 'Pool not found.');
  return pool;
}

const text = (value, label, max = 60) => {
  if (typeof value !== 'string' || !value.trim()) throw new HttpError(400, `${label} is missing.`);
  const clean = value.trim();
  if (clean.length > max) throw new HttpError(400, `${label} is too long.`);
  return clean;
};
const whole = (value, label, min, max) => {
  if (!Number.isInteger(value) || value < min || value > max) throw new HttpError(400, `${label} is not a valid number.`);
  return value;
};

function golfPicks(entry) {
  const winner = text(entry.winner, 'Winner');
  if (!Array.isArray(entry.places) || entry.places.length !== 11) throw new HttpError(400, 'Pick a player for every place from 2nd to 12th.');
  const places = entry.places.map((p, i) => text(p, `Place ${i + 2}`));
  if (new Set([winner, ...places].map(p => p.toLowerCase())).size !== 12) throw new HttpError(400, 'Each player can only be picked once.');
  return {
    winner,
    score: whole(entry.score, 'Winning score', -60, 60),
    margin: whole(entry.margin, 'Winning margin', 1, 60),
    lowRound: whole(entry.lowRound, 'Lowest round', 50, 100),
    places,
  };
}

function bracketPicks(entry, pool) {
  const teams = new Set(Object.values(pool.config.bracket || {}).filter(Boolean));
  const picks = entry.picks;
  if (!picks || typeof picks !== 'object' || Array.isArray(picks)) throw new HttpError(400, 'Picks are missing.');
  for (const [match, team] of Object.entries(picks)) {
    if (!/^\d{1,2}$/.test(match) || !teams.has(team)) throw new HttpError(400, 'A pick is not a team in this bracket.');
  }
  return picks;
}

// Checks NFL picks or results: every winner must be playing in that game.
export function nflWinners(value, pool, { complete }) {
  const bracket = pool.config.bracket || {};
  if (!bracketReady(bracket)) throw new HttpError(409, 'The playoff teams have not been entered yet.');
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new HttpError(400, 'Picks are missing.');
  const { tiebreak, ...winners } = value;
  if (Object.entries(winners).some(([game, team]) => !GAMES.includes(game) || typeof team !== 'string')) throw new HttpError(400, 'Picks are not valid.');
  if (complete && GAMES.some(game => !winners[game])) throw new HttpError(400, 'Pick a winner for all 13 games.');
  const possible = prune(bracket, winners);
  if (GAMES.some(game => possible[game] !== winners[game])) {
    throw new HttpError(400, 'A picked team is not playing in that game. Reload the page and check the bracket.');
  }
  if (complete || tiebreak != null) winners.tiebreak = whole(tiebreak, 'Total Super Bowl points', 0, 200);
  return winners;
}

export async function saveEntry(pool, entry) {
  if (!entry || typeof entry !== 'object') throw new HttpError(400, 'Entry is missing.');
  const status = poolStatus(pool);
  if (status === 'upcoming') throw new HttpError(409, 'This pool is not open for picks yet.');
  if (status !== 'open') throw new HttpError(409, 'The pool is locked and picks are closed.');
  const name = text(entry.name, 'Name');
  const email = text(entry.email, 'Email', 254);
  if (!/^[^\s@]+@[^\s@]+$/.test(email)) throw new HttpError(400, 'Please enter a valid email address.');
  const picks = pool.kind === 'golf' ? golfPicks(entry)
    : pool.kind === 'nfl' ? nflWinners(entry.picks, pool, { complete: true })
    : bracketPicks(entry, pool);

  // One statement, so a lock or a rival submission cannot slip in between a check and the write.
  // Paid status is deliberately never taken from the submission.
  const [row] = await query(
    `INSERT INTO entries (pool_id, name, email, picks)
     SELECT id, $2, $3, $4::jsonb FROM pools
      WHERE id = $1 AND NOT locked AND (locks_at IS NULL OR now() < locks_at)
     ON CONFLICT (pool_id, lower(name)) DO UPDATE
       SET picks = excluded.picks, submitted_at = now()
       WHERE lower(entries.email) = lower(excluded.email)
     RETURNING (xmax <> 0) AS updated`,
    [pool.id, name, email, JSON.stringify(picks)]
  );
  if (!row) {
    if (poolStatus(await getPool(pool.slug)) !== 'open') throw new HttpError(409, 'The pool is locked and picks are closed.');
    throw new HttpError(403, 'Someone has already entered with this name. To change that entry, use the same email address as before. Otherwise, choose a different name.');
  }
  return { name, email, picks, updated: row.updated };
}
