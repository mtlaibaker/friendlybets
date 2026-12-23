import { test, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { query, useQuery } from '../lib/db.js';
import { setupDatabase } from '../lib/setup.js';
import { importPool, parseTime } from '../lib/import.js';
import { allWinners } from '../lib/standings.js';
import poolRoute from '../api/pool.js';
import poolsRoute from '../api/pools.js';
import adminRoute from '../api/admin.js';

const PASSWORD = 'a-long-test-password';
const PLAYERS = Array.from({ length: 14 }, (_, i) => `Player ${i + 1}`);
const golfEntry = (name, over = {}) => ({
  name, email: `${name.toLowerCase()}@example.com`, winner: PLAYERS[0], places: PLAYERS.slice(1, 12),
  score: -12, margin: 2, lowRound: 63, ...over,
});

async function call(route, url, { method = 'GET', body, cookie, ip } = {}) {
  const headers = { ...(cookie && { cookie }), ...(ip && { 'x-forwarded-for': ip }) };
  const res = await route.fetch(new Request(`http://test${url}`, { method, headers, body: body && JSON.stringify(body) }));
  return { status: res.status, body: await res.json(), cookie: res.headers.get('set-cookie') };
}
const read = (slug, cookie) => call(poolRoute, `/api/pool?pool=${slug}`, { cookie });
const post = (slug, body, cookie) => call(poolRoute, `/api/pool?pool=${slug}`, { method: 'POST', body, cookie });
const submit = (entry, slug = 'test-golf') => post(slug, { action: 'saveEntry', entry });
const signIn = async () => (await call(adminRoute, '/api/admin', { method: 'POST', body: { password: PASSWORD } })).cookie.split(';')[0];

before(async () => {
  process.env.ADMIN_PASSWORD = PASSWORD;
  const pg = new PGlite();
  useQuery(async (text, params) => (await pg.query(text, params)).rows);
  await setupDatabase();
  await setupDatabase(); // must be repeatable
});

beforeEach(async () => {
  await query('DELETE FROM entries');
  await query('DELETE FROM admin_attempts');
  await query(`DELETE FROM pools WHERE slug LIKE 'test-%'`);
  await query(`UPDATE pools SET results = NULL`);
  await query(`INSERT INTO pools (slug, name, kind, event_dates, ends_at, rules, config) VALUES
    ('test-golf', 'Test Golf', 'golf', 'soon', now() + interval '9 days', '{"split":[0.7,0.2,0.1],"round":"floor","splitTies":true,"paidOnly":true}', '{}'),
    ('test-bracket', 'Test Bracket', 'bracket', 'soon', now() + interval '9 days', '{"split":[0.8,0.2],"round":"round","splitTies":true,"paidOnly":true}', '{"bracket":{"1a":"Bills","1b":"Jets"}}')`);
});

test('submitting saves an entry, and the public view hides the email', async () => {
  const saved = await submit(golfEntry('Ann'));
  assert.deepEqual([saved.status, saved.body], [200, { ok: true, updated: false }]);
  const { body } = await read('test-golf');
  assert.equal(body.entries[0].winner, 'Player 1');
  assert.equal(body.admin, false);
  assert.ok(!JSON.stringify(body).includes('example.com'));
  assert.ok(!JSON.stringify((await call(poolsRoute, '/api/pools')).body).includes('example.com'));
  const seen = await read('test-golf', await signIn());
  assert.equal(seen.body.entries[0].email, 'ann@example.com');
});

test('an entry can be edited only with its own email, and keeps its paid status', async () => {
  await submit(golfEntry('Ann'));
  await post('test-golf', { action: 'setPaid', name: 'Ann', paid: true }, await signIn());
  const stolen = await submit(golfEntry('ANN', { email: 'thief@example.com', score: -1 }));
  assert.equal(stolen.status, 403);
  const edited = await submit(golfEntry('ann', { email: 'Ann@Example.com', score: -9 }));
  assert.equal(edited.body.updated, true);
  const { body } = await read('test-golf');
  assert.equal(body.entries.length, 1);
  assert.equal(body.entries[0].score, -9);
  assert.equal(body.entries[0].paid, true);
});

test('a submission cannot mark itself paid', async () => {
  await submit(golfEntry('Ann', { paid: true }));
  assert.equal((await read('test-golf')).body.entries[0].paid, false);
});

test('invalid golf picks are refused', async () => {
  for (const bad of [{ places: PLAYERS.slice(0, 11) }, { places: [] }, { email: 'nope' }, { score: 'x' }, { margin: 0 }, { winner: 'x'.repeat(61) }, { name: ' ' }]) {
    assert.equal((await submit(golfEntry('Ann', bad))).status, 400, JSON.stringify(bad));
  }
  assert.equal((await read('test-golf')).body.entries.length, 0);
});

test('bracket picks must be teams in the bracket', async () => {
  const entry = { name: 'Ann', email: 'ann@example.com', picks: { 1: 'Bills' } };
  assert.equal((await submit(entry, 'test-bracket')).status, 200);
  assert.equal((await submit({ ...entry, picks: { 1: '<img src=x>' } }, 'test-bracket')).status, 400);
  assert.deepEqual((await read('test-bracket')).body.entries[0].picks, { 1: 'Bills' });
});

test('locked, past-deadline, upcoming and finished pools refuse picks', async () => {
  const cookie = await signIn();
  await post('test-golf', { action: 'setLocked', locked: true }, cookie);
  assert.equal((await submit(golfEntry('Ann'))).status, 409);
  await post('test-golf', { action: 'setLocked', locked: false }, cookie);
  await query(`UPDATE pools SET locks_at = now() - interval '1 minute' WHERE slug = 'test-golf'`);
  assert.equal((await submit(golfEntry('Ann'))).status, 409);
  assert.equal((await read('test-golf')).body.locked, true);
  await post('test-golf', { action: 'setLocked', locked: false }, cookie);
  assert.equal((await submit(golfEntry('Ann'))).status, 200);
  await query(`UPDATE pools SET opens_at = now() + interval '1 day' WHERE slug = 'test-golf'`);
  assert.equal((await submit(golfEntry('Bob'))).status, 409);
  assert.equal((await submit(golfEntry('Ann'), 'masters-2026')).status, 409);
});

test('every admin action is refused without a valid session', async () => {
  await submit(golfEntry('Ann'));
  const actions = ['deleteEntry', 'clearEntries', 'setResults', 'setLocked', 'setPlayers', 'setBracket', 'setPaid'];
  for (const cookie of [undefined, `fb_admin=9999999999.${'0'.repeat(64)}`]) {
    for (const action of actions) {
      assert.equal((await post('test-golf', { action, name: 'Ann', paid: true, locked: true, players: [], results: {} }, cookie)).status, 401, action);
    }
  }
  const { body } = await read('test-golf');
  assert.deepEqual([body.entries.length, body.entries[0].paid, body.locked], [1, false, false]);
  assert.equal((await post('test-golf', { action: 'constructor' })).status, 400);
});

test('admin actions work when signed in', async () => {
  const cookie = await signIn();
  await submit(golfEntry('Ann'));
  await submit(golfEntry('Bob'));
  await post('test-golf', { action: 'setPlayers', players: ['A', 'B'] }, cookie);
  await post('test-golf', { action: 'setResults', results: { winner: 'A' } }, cookie);
  assert.equal((await post('test-golf', { action: 'setPaid', name: 'Nobody', paid: true }, cookie)).status, 404);
  await post('test-golf', { action: 'deleteEntry', name: 'bob' }, cookie);
  let { body } = await read('test-golf');
  assert.deepEqual([body.players, body.results, body.entries.map(e => e.name)], [['A', 'B'], { winner: 'A' }, ['Ann']]);
  await post('test-golf', { action: 'setResults', results: null }, cookie);
  await post('test-golf', { action: 'clearEntries' }, cookie);
  ({ body } = await read('test-golf'));
  assert.deepEqual([body.results, body.entries], [null, []]);
});

test('sign-in: wrong passwords are refused and then limited per address', async () => {
  const attempt = (password, ip) => call(adminRoute, '/api/admin', { method: 'POST', body: { password }, ip });
  for (let i = 0; i < 10; i++) assert.equal((await attempt('wrong', '1.1.1.1')).status, 401);
  assert.equal((await attempt(PASSWORD, '1.1.1.1')).status, 429);
  const ok = await attempt(PASSWORD, '2.2.2.2');
  assert.match(ok.cookie, /HttpOnly; Secure; SameSite=Strict/);
});

test('changing the password ends sessions, and a short one disables sign-in', async () => {
  const cookie = await signIn();
  process.env.ADMIN_PASSWORD = 'another-long-password';
  try {
    assert.equal((await call(adminRoute, '/api/admin', { cookie })).body.admin, false);
    process.env.ADMIN_PASSWORD = 'short';
    assert.equal((await call(adminRoute, '/api/admin', { method: 'POST', body: { password: 'short' } })).status, 503);
  } finally { process.env.ADMIN_PASSWORD = PASSWORD; }
});

test('importing keeps entries, paid status, times and winners, and will not overwrite by accident', async () => {
  const results = { winner: PLAYERS[0], places: PLAYERS.slice(1, 12).map(p => [p]), score: -12, margin: 2, lowRound: 63 };
  const data = {
    players: PLAYERS, locked: true, results,
    entries: [
      { ...golfEntry('Ann'), ts: '4/8/2026, 9:13:22 PM', paid: true },
      { ...golfEntry('Bob'), ts: '2026-04-08T12:00:00.000Z', paid: true },
      { ...golfEntry('Cat', { score: 0 }), ts: '', paid: true },
      { ...golfEntry('Dan'), ts: '', paid: false },
    ],
  };
  const report = await importPool('masters-2026', data);
  assert.deepEqual([report.stored, report.paid, report.noTime], [4, 3, 2]);
  assert.deepEqual(report.top.map(t => [t.name, t.points, t.rank, t.prize]), [['Ann', 32, 1, 14], ['Bob', 32, 1, 14], ['Cat', 29, 3, 3]]);
  await assert.rejects(importPool('masters-2026', data), /already has 4 entries/);
  await importPool('masters-2026', data, { replace: true });

  const { body } = await call(poolsRoute, '/api/pools');
  const masters = body.pools.find(p => p.slug === 'masters-2026');
  assert.deepEqual([masters.status, masters.entries, masters.pot, masters.winners.map(w => w.name)], ['finished', 4, 30, ['Ann', 'Bob']]);
  assert.equal(parseTime('4/8/2026, 9:13:22 PM'), '2026-04-09T01:13:22.000Z');
});

test('the US Open keeps its 2026 rule of not splitting tied prizes', async () => {
  const results = { winner: PLAYERS[0], places: [], score: -12, margin: 2, lowRound: 63 };
  const { top } = await importPool('us-open-2026', { players: [], results, entries: ['Ann', 'Bob'].map(n => ({ ...golfEntry(n), paid: true })) });
  assert.deepEqual(top.map(t => [t.rank, t.prize]), [[1, 14], [2, 4]]);
});

test('all winners adds up cash and wins across pools, matching people by name or email', async () => {
  const results = { winner: PLAYERS[0], places: PLAYERS.slice(1, 12).map(p => [p]), score: -12, margin: 2, lowRound: 63 };
  // Listed in finishing order: each entry scores less than the one before it.
  const finish = (slug, people) => importPool(slug, { players: [], results, entries: people.map(([name, email], i) => (
    { ...golfEntry(name, { places: PLAYERS.slice(1, 12 - i) }), email, paid: true })) });
  await finish('masters-2026', [['Ann  Lee', 'ann@example.com'], ['bob', 'bob@example.com'], ['Cat', 'family@example.com'], ['Dan', 'family@example.com']]);
  await finish('pga-championship-2026', [['Bob', 'BOB@example.com'], ['Ann Lee', ''], ['Dan', 'family@example.com'], ['Cat', 'family@example.com']]);
  await finish('the-open-2026', [['Annie', 'ann@example.com'], ['Bob', 'bob@example.com'], ['Eve', 'eve@example.com'], ['Fay', 'fay@example.com']]);

  const { body } = await call(poolsRoute, '/api/pools');
  assert.deepEqual(body.allWinners, [
    { name: 'Ann Lee', rank: 1, cash: 64, wins: 2, placed: 1 },
    { name: 'Bob', rank: 2, cash: 44, wins: 1, placed: 2 },
    { name: 'Cat', rank: 3, cash: 4, wins: 0, placed: 1 },
    { name: 'Dan', rank: 3, cash: 4, wins: 0, placed: 1 },
    { name: 'Eve', rank: 3, cash: 4, wins: 0, placed: 1 },
  ]);
  assert.ok(!JSON.stringify(body).includes('example.com'));
});

test('all winners puts more wins first when the cash is equal, and ignores pools still running', async () => {
  const pool = (points, fee) => ({ kind: 'bracket', entry_fee: fee, results: { 1: 'Bills' }, rules: { split: points, round: 'round', splitTies: true, paidOnly: true } });
  const entry = (name, team) => ({ name, email: '', paid: true, picks: { 1: team } });
  const rows = allWinners([
    { pool: pool([0.5, 0.5], 10), entries: [entry('Ann', 'Jets'), entry('Bob', 'Bills')] },
  ]);
  assert.deepEqual(rows.map(r => [r.name, r.rank, r.cash, r.wins, r.placed]), [['Bob', 1, 10, 1, 0], ['Ann', 2, 10, 0, 1]]);

  await query(`UPDATE pools SET results = '{"1":"Bills"}' WHERE slug = 'test-bracket'`);
  await query(`INSERT INTO entries (pool_id, name, picks, paid) SELECT id, 'Ann', '{"1":"Bills"}', true FROM pools WHERE slug = 'test-bracket'`);
  assert.deepEqual((await call(poolsRoute, '/api/pools')).body.allWinners, []);
});

test('bad requests get clear errors', async () => {
  assert.equal((await read('nope')).status, 404);
  assert.equal((await post('test-golf', { action: 'nope' })).status, 400);
  assert.equal((await poolRoute.fetch(new Request('http://test/api/pool?pool=test-golf', { method: 'POST', body: '{' }))).status, 400);
});
