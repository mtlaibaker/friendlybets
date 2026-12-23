// NFL playoff bracket rules, shared by the page and the server so they cannot disagree.
//
// bracket: { A1: 'Bills', ... A7, N1 ... N7 }   team by conference and seed
// picks and results: { A27: 'Bills', ..., SB: 'Bills', tiebreak: 47 }   winner by game

export const CONFERENCES = { A: 'AFC', N: 'NFC' };
export const SEEDS = [1, 2, 3, 4, 5, 6, 7];
export const ROUNDS = [
  { id: 'wildcard', label: 'Wild card', points: 1, games: ['A27', 'A36', 'A45', 'N27', 'N36', 'N45'] },
  { id: 'divisional', label: 'Divisional', points: 2, games: ['AD1', 'AD2', 'ND1', 'ND2'] },
  { id: 'championship', label: 'Conference championship', points: 4, games: ['AC', 'NC'] },
  { id: 'superbowl', label: 'Super Bowl', points: 8, games: ['SB'] },
];
export const GAMES = ROUNDS.flatMap(r => r.games);
export const MAX_POINTS = ROUNDS.reduce((sum, r) => sum + r.points * r.games.length, 0);

// The two teams in every game, given the winners so far. Unknown teams are undefined.
export function matchups(bracket, winners) {
  const games = { SB: [winners.AC, winners.NC] };
  for (const c of Object.keys(CONFERENCES)) {
    const team = seed => bracket[c + seed];
    for (const [high, low] of [[2, 7], [3, 6], [4, 5]]) games[`${c}${high}${low}`] = [team(high), team(low)];
    // The NFL re-pairs teams here: the top seed plays the lowest seed left.
    // Until all three winners are known, each one is placed as if the better seed wins the other games,
    // so it shows up at once and may switch games later.
    const known = ['27', '36', '45'].map(g => winners[c + g]);
    const seeds = known.map((winner, i) => SEEDS.find(s => winner && team(s) === winner) ?? i + 2).sort();
    const [high, low, lowest] = seeds.map(s => known.includes(team(s)) ? team(s) : undefined);
    games[`${c}D1`] = [team(1), lowest];
    games[`${c}D2`] = [high, low];
    games[`${c}C`] = [winners[`${c}D1`], winners[`${c}D2`]];
  }
  return games;
}

// Drops winners that are no longer possible, e.g. after an earlier pick changes.
// A winner whose team has switched to another game in the same round moves with it.
export function prune(bracket, winners) {
  const kept = {};
  if (winners.tiebreak != null) kept.tiebreak = winners.tiebreak;
  for (const round of ROUNDS) for (const game of round.games) { // in round order, so each check sees only kept winners
    const teams = matchups(bracket, kept)[game];
    const team = [game, ...round.games].map(g => winners[g]).find(t => t && teams.includes(t));
    if (team) kept[game] = team;
  }
  return kept;
}

export function bracketReady(bracket) {
  const teams = Object.keys(CONFERENCES).flatMap(c => SEEDS.map(s => bracket[c + s]));
  return teams.every(Boolean) && new Set(teams).size === teams.length;
}

// A point goes to the team, not the matchup: it counts if the team won in that round.
export function score(picks, results) {
  return ROUNDS.reduce((sum, round) => {
    const won = round.games.map(g => results[g]).filter(Boolean);
    return sum + round.points * round.games.filter(g => won.includes(picks[g])).length;
  }, 0);
}
