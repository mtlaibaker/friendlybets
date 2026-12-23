import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { query, useQuery } from '../lib/db.js';
import { useMailer } from '../lib/email.js';
import { notify } from '../lib/notify.js';
import { setupDatabase } from '../lib/setup.js';
import { matchups, prune, score, GAMES, MAX_POINTS } from '../public/nfl-bracket.js';
import poolRoute from '../api/pool.js';
import poolsRoute from '../api/pools.js';
import adminRoute from '../api/admin.js';
import emailRoute from '../api/email.js';
import usersRoute from '../api/users.js';

const bracket = Object.fromEntries(['A', 'N'].flatMap(c => [1, 2, 3, 4, 5, 6, 7].map(s => [c + s, `${c} seed ${s}`])));
const chalk = {
  A27: 'A seed 2', A36: 'A seed 3', A45: 'A seed 4', AD1: 'A seed 1', AD2: 'A seed 2', AC: 'A seed 1',
  N27: 'N seed 2', N36: 'N seed 3', N45: 'N seed 4', ND1: 'N seed 1', ND2: 'N seed 2', NC: 'N seed 1', SB: 'A seed 1',
};

test('the top seed plays the lowest seed left', () => {
  let g = matchups(bracket, chalk);
  assert.deepEqual([g.AD1, g.AD2], [['A seed 1', 'A seed 4'], ['A seed 2', 'A seed 3']]);
  g = matchups(bracket, { A27: 'A seed 7', A36: 'A seed 3', A45: 'A seed 5' });
  assert.deepEqual([g.AD1, g.AD2], [['A seed 1', 'A seed 7'], ['A seed 3', 'A seed 5']]);
  g = matchups(bracket, { A27: 'A seed 7' });
  assert.deepEqual([g.AD1, g.AD2], [['A seed 1', 'A seed 7'], [undefined, undefined]]);
  assert.deepEqual(matchups({}, {}).AD1, [undefined, undefined]);
});

test('a picked team reaches the next round at once, and ends up where the rules put it', () => {
  const wild = [['A27', 2, 7], ['A36', 3, 6], ['A45', 4, 5]];
  for (const [game, ...seeds] of wild) for (const seed of seeds) {
    const g = matchups(bracket, { [game]: `A seed ${seed}` });
    assert.deepEqual([...g.AD1, ...g.AD2].filter(Boolean).sort(), ['A seed 1', `A seed ${seed}`], `seed ${seed}`);
  }
  // Every outcome of the round, picked in every order, with no team ever shown twice or lost.
  for (const a of [2, 7]) for (const b of [3, 6]) for (const c of [4, 5]) {
    const all = [['A27', a], ['A36', b], ['A45', c]];
    for (const order of [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]) {
      const picks = {};
      order.forEach((i, n) => {
        picks[all[i][0]] = `A seed ${all[i][1]}`;
        const { AD1, AD2 } = matchups(bracket, picks);
        assert.equal([...AD1, ...AD2].filter(Boolean).length, n + 2);
      });
      const [high, low, lowest] = [a, b, c].sort();
      const g = matchups(bracket, picks);
      assert.deepEqual([g.AD1, g.AD2], [['A seed 1', `A seed ${lowest}`], [`A seed ${high}`, `A seed ${low}`]]);
    }
  }
});

test('a pick follows its team when the team switches divisional games', () => {
  const early = prune(bracket, { A36: 'A seed 6', AD1: 'A seed 6', AC: 'A seed 6' });
  assert.deepEqual(early, { A36: 'A seed 6', AD1: 'A seed 6', AC: 'A seed 6' });
  const later = prune(bracket, { ...early, A27: 'A seed 7' }); // seed 7 now plays the top seed
  assert.deepEqual(later, { A27: 'A seed 7', A36: 'A seed 6', AD2: 'A seed 6', AC: 'A seed 6' });
  // Two picked teams that end up playing each other: only one can win.
  const clash = prune(bracket, { A27: 'A seed 7', A36: 'A seed 6', A45: 'A seed 4', AD1: 'A seed 6', AD2: 'A seed 4', AC: 'A seed 6' });
  assert.deepEqual([clash.AD1, clash.AD2, clash.AC], [undefined, 'A seed 4', undefined]);
});

test('changing an early pick removes later picks that depended on it', () => {
  const next = prune(bracket, { ...chalk, A27: 'A seed 7', tiebreak: 40 });
  assert.equal(next.AD2, undefined); // seed 2 is out
  assert.deepEqual([next.AD1, next.AC, next.SB, next.tiebreak], ['A seed 1', 'A seed 1', 'A seed 1', 40]);
  const out = prune(bracket, { ...chalk, AD1: 'A seed 4' });
  assert.deepEqual([out.AC, out.SB, out.NC], [undefined, undefined, 'N seed 1']);
});

test('points follow the team, whatever the opponent', () => {
  assert.equal(score(chalk, chalk), MAX_POINTS);
  assert.equal(MAX_POINTS, 30);
  assert.equal(score(chalk, {}), 0);
  // Seed 2 wins its divisional game in the other slot: still 2 points.
  const actual = { A27: 'A seed 2', A36: 'A seed 6', A45: 'A seed 5', AD1: 'A seed 6', AD2: 'A seed 2' };
  assert.equal(score(chalk, actual), 1 + 2);
});

const url = '/api/pool?pool=nfl-playoffs-2027';
async function call(route, path, body, cookie) {
  const res = await route.fetch(new Request(`http://test${path}`, { method: body ? 'POST' : 'GET', headers: cookie ? { cookie } : {}, body: body && JSON.stringify(body) }));
  return { status: res.status, body: await res.json(), cookie: res.headers.get('set-cookie')?.split(';')[0] };
}
const enter = (name, picks = {}) => call(poolRoute, url, { action: 'saveEntry', entry: { name, email: `${name}@example.com`, picks: { ...chalk, tiebreak: 40, ...picks } } });
let cookie;
const admin = (action, data) => call(poolRoute, url, { action, ...data }, cookie);

before(async () => {
  process.env.ADMIN_PASSWORD = 'a-long-test-password';
  const pg = new PGlite();
  useQuery(async (text, params) => (await pg.query(text, params)).rows);
  await setupDatabase();
  // What the first deployment created, which the next one must upgrade.
  await query(`UPDATE pools SET kind = 'bracket', page = NULL WHERE slug = 'nfl-playoffs-2027'`);
  await setupDatabase();
  cookie = (await call(adminRoute, '/api/admin', { password: process.env.ADMIN_PASSWORD })).cookie;
});

test('a full NFL pool, from setup to prizes', async () => {
  await query(`UPDATE pools SET ends_at = now() + interval '30 days', opens_at = now() + interval '5 days', locks_at = now() + interval '9 days' WHERE slug = 'nfl-playoffs-2027'`);
  const days = n => new Date(Date.now() + n * 864e5).toISOString();
  assert.equal((await enter('early')).status, 409);
  assert.equal((await call(poolRoute, url, { action: 'setTimes', opensAt: days(-1), locksAt: days(3) })).status, 401);
  assert.equal((await admin('setTimes', { opensAt: days(3), locksAt: days(1) })).status, 400);
  assert.equal((await admin('setTimes', { opensAt: days(-1), locksAt: 'soon' })).status, 400);
  assert.equal((await admin('setTimes', { opensAt: days(-1), locksAt: days(3) })).status, 200);
  assert.equal((await enter('noteams')).status, 409);

  assert.equal((await admin('setBracket', { bracket: { ...bracket, A2: 'A seed 1' } })).status, 400);
  assert.equal((await admin('setBracket', { bracket })).status, 200);

  assert.equal((await enter('ann')).status, 200);
  assert.equal((await enter('bob', { tiebreak: 50 })).status, 200);
  assert.equal((await enter('cat', { SB: 'N seed 1' })).status, 200);
  assert.equal((await enter('dan')).status, 200);
  for (const bad of [{ SB: undefined }, { SB: 'A seed 3' }, { AD1: 'A seed 7' }, { AD1: 'A seed 2', AD2: 'A seed 1' }, { tiebreak: undefined }, { tiebreak: 1.5 }, { X: 'A seed 1' }, { A27: 'nobody' }]) {
    assert.equal((await enter('eve', bad)).status, 400, JSON.stringify(bad));
  }
  for (const name of ['ann', 'bob', 'cat']) await admin('setPaid', { name, paid: true });

  // Closing and reopening before the deadline keeps the automatic closing time.
  await admin('setLocked', { locked: true });
  assert.equal((await enter('late')).status, 409);
  await admin('setLocked', { locked: false });
  assert.ok((await call(poolRoute, url)).body.locksAt);

  assert.equal((await admin('setResults', { results: { A27: 'A seed 3' } })).status, 400);
  assert.equal((await admin('setResults', { results: { A27: 'A seed 2' } })).status, 200);
  let { body } = await call(poolRoute, url);
  assert.deepEqual(body.standings.map(s => [s.points, s.rank]), [[1, 1], [1, 1], [1, 1]]);

  await admin('setResults', { results: { ...chalk, tiebreak: 49 } });
  ({ body } = await call(poolRoute, url));
  assert.deepEqual(body.standings.map(s => [s.name, s.points, s.rank, s.prize]), [['bob', 30, 1, 24], ['ann', 30, 2, 6], ['cat', 22, 3, 0]]);
  assert.deepEqual(body.points, [30, 30, 22, 30]);
  assert.ok(!JSON.stringify(body).includes('example.com'));
  assert.equal(GAMES.length, 13);
});

test('the notice to the organiser lists every pick by round', async () => {
  process.env.GMAIL_USER = 'organiser@example.com';
  process.env.GMAIL_APP_PASSWORD = 'unused';
  const outbox = [];
  useMailer({ verify: async () => {}, close() {}, sendMail: async m => outbox.push(m) });
  const pool = { kind: 'nfl', name: 'NFL Playoffs 2027', config: { bracket } };
  await notify(pool, { name: '<b>Ann</b>', email: 'ann@example.com', picks: { ...chalk, tiebreak: 44 }, updated: false });
  delete process.env.GMAIL_USER;
  const { text, html } = outbox.find(m => m.to.address === 'organiser@example.com');
  assert.equal(text, `<b>Ann</b> (ann@example.com) just submitted their picks for NFL Playoffs 2027.

Summary
  Champion: A seed 1
  Super Bowl total: 44 points

Wild card (1 point each)
  AFC: A seed 2 over A seed 7
  AFC: A seed 3 over A seed 6
  AFC: A seed 4 over A seed 5
  NFC: N seed 2 over N seed 7
  NFC: N seed 3 over N seed 6
  NFC: N seed 4 over N seed 5

Divisional (2 points each)
  AFC: A seed 1 over A seed 4
  AFC: A seed 2 over A seed 3
  NFC: N seed 1 over N seed 4
  NFC: N seed 2 over N seed 3

Conference championship (4 points each)
  AFC: A seed 1 over A seed 2
  NFC: N seed 1 over N seed 2

Super Bowl (8 points)
  Champion: A seed 1 over N seed 1`);
  assert.equal(html.match(/>over /g).length, GAMES.length);
  assert.ok(!html.includes('<b>Ann')); // names are escaped
});

test('the practice pool takes picks but stays out of everything else', async () => {
  await query(`UPDATE pools SET ends_at = now() + interval '9 days' WHERE slug = 'nfl-practice'`);
  const path = '/api/pool?pool=nfl-practice';
  const real = (await query(`SELECT count(*)::int AS n FROM entries`))[0].n;
  const { body: pool } = await call(poolRoute, path);
  assert.deepEqual([pool.status, Object.keys(pool.bracket).length], ['open', 14]);
  const picks = {};
  for (const game of GAMES) picks[game] = matchups(pool.bracket, picks)[game][0];
  const entry = { name: 'Tester', email: 'tester@example.com', picks: { ...picks, tiebreak: 44 } };
  assert.deepEqual((await call(poolRoute, path, { action: 'saveEntry', entry })).body, { ok: true, updated: false, emailed: false });
  assert.deepEqual((await call(poolRoute, path)).body.entries.map(e => e.name), ['Tester']);

  assert.equal((await query(`SELECT count(*)::int AS n FROM entries e JOIN pools p ON p.id = e.pool_id WHERE NOT p.practice`))[0].n, real);
  for (const [route, where] of [[poolsRoute, '/api/pools'], [emailRoute, '/api/email'], [usersRoute, '/api/users']]) {
    const { status, body } = await call(route, where, undefined, cookie);
    assert.equal(status, 200);
    assert.ok(!/practice|tester/i.test(JSON.stringify(body)), where);
  }
  const listed = { subject: 'Hi', message: 'Hi', to: ['tester@example.com'] };
  assert.equal((await call(emailRoute, '/api/email', { ...listed, pool: 'nfl-practice' }, cookie)).status, 404);
  assert.equal((await call(emailRoute, '/api/email', { ...listed, pool: 'all' }, cookie)).status, 409);
});

test('a preview deployment does not add the practice pool', async () => {
  await query(`DELETE FROM entries WHERE pool_id = (SELECT id FROM pools WHERE slug = 'nfl-practice')`);
  await query(`DELETE FROM pools WHERE slug = 'nfl-practice'`);
  process.env.VERCEL_ENV = 'preview';
  await setupDatabase();
  delete process.env.VERCEL_ENV;
  assert.equal((await call(poolRoute, '/api/pool?pool=nfl-practice')).status, 404);
  await setupDatabase();
  assert.equal((await call(poolRoute, '/api/pool?pool=nfl-practice')).status, 200);
});
