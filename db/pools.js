// Pools created on first deployment. Existing rows are never overwritten.
// The 2026 rules reproduce what each page showed at the time.
const golf = { split: [0.7, 0.2, 0.1], round: 'floor', splitTies: true, paidOnly: true };

export const POOLS = [
  { slug: 'masters-2026', name: 'The Masters 2026', kind: 'golf', page: 'masters.html',
    event_dates: 'April 9–12, 2026', ends_at: '2026-04-13T04:00:00Z', locked: true, rules: golf },
  { slug: 'pga-championship-2026', name: 'PGA Championship 2026', kind: 'golf', page: 'pga-championship.html',
    event_dates: 'May 14–17, 2026', ends_at: '2026-05-18T04:00:00Z', locked: true, rules: golf },
  { slug: 'us-open-2026', name: 'US Open 2026', kind: 'golf', page: 'us-open.html',
    event_dates: 'June 18–21, 2026', ends_at: '2026-06-22T04:00:00Z', locked: true, rules: { ...golf, splitTies: false } },
  { slug: 'the-open-2026', name: 'The Open 2026', kind: 'golf', page: 'the-open.html',
    event_dates: 'July 16–19, 2026', ends_at: '2026-07-20T04:00:00Z', locked: true, rules: golf },
  { slug: 'world-cup-2026', name: 'World Cup 2026', kind: 'bracket', page: 'world-cup.html',
    event_dates: 'June 28 – July 19, 2026', ends_at: '2026-07-20T04:00:00Z', locked: true,
    rules: { split: [0.8, 0.2], round: 'round', splitTies: false, paidOnly: false } },
  // The closing time is provisional until the NFL announces kickoff. Admins can change it on the page.
  { slug: 'nfl-playoffs-2027', name: 'NFL Playoffs 2027', kind: 'nfl', page: 'nfl-playoffs.html',
    event_dates: 'January 16 – February 14, 2027', opens_at: '2027-01-11T14:00:00Z', locks_at: '2027-01-16T18:00:00Z',
    ends_at: '2027-02-15T05:00:00Z', locked: false,
    rules: { split: [0.8, 0.2], round: 'round', splitTies: true, paidOnly: true } },
];
