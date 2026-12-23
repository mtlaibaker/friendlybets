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

// Everyone who has won a pool or prize money: [{ name, rank, cash, wins, placed }], most cash first, then most wins.
// `placed` counts prizes for finishing below first. finished: [{ pool, entries }], newest first.
// Names are typed differently from pool to pool, so entries belong to one person if the name or the email matches.
// An email behind two entries in one pool is shared, so it does not identify anyone.
export function allWinners(finished) {
  const spelling = name => name.trim().replace(/\s+/g, ' ');
  const emailOf = entry => (entry.email || '').trim().toLowerCase();
  const shared = new Set(finished.flatMap(({ entries }) => {
    const emails = entries.map(emailOf);
    return emails.filter((email, i) => emails.indexOf(email) !== i);
  }));

  let people = [];
  for (const { pool, entries } of finished) {
    const prizes = new Map(standings(pool, entries).map(row => [row.name, row]));
    for (const entry of entries) {
      const name = spelling(entry.name), email = emailOf(entry);
      const keys = [`name ${name.toLowerCase()}`, ...(email && !shared.has(email) ? [`email ${email}`] : [])];
      const { rank, prize = 0 } = prizes.get(entry.name) || {};
      const same = people.filter(p => keys.some(key => p.keys.includes(key)));
      people = people.filter(p => !same.includes(p));
      people.push({
        keys: [...same.flatMap(p => p.keys), ...keys],
        names: [...same.flatMap(p => p.names), name],
        cash: same.reduce((sum, p) => sum + p.cash, prize),
        wins: same.reduce((sum, p) => sum + p.wins, rank === 1 ? 1 : 0),
        placed: same.reduce((sum, p) => sum + p.placed, rank > 1 && prize ? 1 : 0),
      });
    }
  }

  const uses = (names, name) => names.filter(n => n === name).length;
  const better = (a, b) => b.cash - a.cash || b.wins - a.wins;
  const winners = people.filter(p => p.wins || p.cash).map(({ names, cash, wins, placed }) => ({
    name: names.reduce((best, name) => (uses(names, name) > uses(names, best) ? name : best)), // the usual spelling
    cash, wins, placed,
  })).sort((a, b) => better(a, b) || a.name.localeCompare(b.name));
  return winners.map(p => ({ ...p, rank: winners.findIndex(q => better(p, q) === 0) + 1 }));
}
