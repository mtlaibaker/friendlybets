// Finishing order and prizes. Golf and World Cup scoring must match calcScore() in their pages.
import { score as nflScore } from '../public/nfl-bracket.js';

const WORLD_CUP_POINTS = mid => (mid <= 16 ? 1 : mid <= 24 ? 2 : mid <= 28 ? 4 : mid <= 30 ? 8 : 16);

const inSlot = (slot, player) => (Array.isArray(slot) ? slot.includes(player) : slot === player);

export function golfScore(picks, results) {
  const places = results.places || [];
  const placed = player => places.some(slot => inSlot(slot, player));
  let points = 0;
  if (picks.winner === results.winner) points += 5;
  else if (placed(picks.winner)) points += 1;
  if (picks.score === results.score) points += 3;
  if (picks.lowRound === results.lowRound) points += 2;
  (picks.places || []).forEach((pick, i) => {
    if (inSlot(places[i], pick)) points += 2;
    else if (pick === results.winner || placed(pick)) points += 1;
  });
  return points;
}

export function bracketScore(picks, results) {
  return Object.entries(results).reduce(
    (sum, [mid, team]) => sum + (team && picks[mid] === team ? WORLD_CUP_POINTS(Number(mid)) : 0), 0);
}

export function scoreEntry(pool, picks) {
  const score = { golf: golfScore, bracket: bracketScore, nfl: nflScore }[pool.kind];
  return score(picks, pool.results || {});
}

// How far off the tiebreaker guess was; lower is better.
function tiebreakGap(kind, picks, results) {
  const key = { golf: 'margin', nfl: 'tiebreak' }[kind];
  return key && picks[key] != null && results[key] != null ? Math.abs(picks[key] - results[key]) : 999;
}

// Returns [{ name, points, rank, prize }] in finishing order, or [] when there are no results.
export function standings(pool, entries) {
  const { results, rules, kind } = pool;
  if (!results || !Object.keys(results).length) return [];
  const pot = entries.filter(e => e.paid).length * pool.entry_fee;
  const prizes = rules.split.map(share => Math[rules.round](pot * share));
  const rows = entries
    .filter(e => e.paid || !rules.paidOnly)
    .map(e => ({
      name: e.name,
      points: scoreEntry(pool, e.picks),
      off: tiebreakGap(kind, e.picks, results),
    }))
    .sort((a, b) => b.points - a.points || a.off - b.off);

  const out = [];
  for (let start = 0; start < rows.length;) {
    let end = start + 1;
    if (rules.splitTies) {
      while (end < rows.length && rows[end].points === rows[start].points && rows[end].off === rows[start].off) end++;
    }
    const share = prizes.slice(start, end).reduce((a, b) => a + b, 0) / (end - start);
    for (const { name, points } of rows.slice(start, end)) out.push({ name, points, rank: start + 1, prize: Math.round(share) });
    start = end;
  }
  return out;
}
