import { test, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { query, useQuery } from '../lib/db.js';
import { useMailer } from '../lib/email.js';
import { setupDatabase } from '../lib/setup.js';
import adminRoute from '../api/admin.js';
import emailRoute from '../api/email.js';
import poolRoute from '../api/pool.js';

const PASSWORD = 'a-long-test-password';
let outbox, refuse, signInError, admin;

async function call(route, url, { body, cookie } = {}) {
  const res = await route.fetch(new Request(`http://test${url}`, {
    method: body ? 'POST' : 'GET', headers: cookie ? { cookie } : {}, body: body && JSON.stringify(body),
  }));
  return { status: res.status, body: await res.json(), cookie: res.headers.get('set-cookie') };
}
const email = (body, cookie = admin) => call(emailRoute, '/api/email', { body, cookie });
const message = { subject: 'Hello', message: 'Picks are open.' };
const addEntry = (slug, name, address) =>
  query(`INSERT INTO entries (pool_id, name, email, picks) SELECT id, $2, $3, '{}' FROM pools WHERE slug = $1`, [slug, name, address]);

before(async () => {
  process.env.ADMIN_PASSWORD = PASSWORD;
  const pg = new PGlite();
  useQuery(async (text, params) => (await pg.query(text, params)).rows);
  await setupDatabase();
  admin = (await call(adminRoute, '/api/admin', { body: { password: PASSWORD } })).cookie.split(';')[0];
  useMailer({
    async verify() { if (signInError) throw signInError; },
    async sendMail(m) { if (refuse.includes(m.to.address)) throw new Error('refused'); outbox.push(m); },
    close() {},
  });
});

beforeEach(async () => {
  process.env.GMAIL_USER = 'organiser@example.com';
  process.env.GMAIL_APP_PASSWORD = 'abcd efgh ijkl mnop';
  outbox = []; refuse = []; signInError = null;
  await query('DELETE FROM entries');
  await query('DELETE FROM confirmations');
  await addEntry('masters-2026', 'Ann', 'ann@example.com');
  await addEntry('masters-2026', 'Bob', 'bob@example.com');
  await addEntry('masters-2026', 'Cy', '');
  await addEntry('us-open-2026', 'Annie', ' ANN@example.com');
  await addEntry('us-open-2026', 'Dee', 'dee@example.com');
});

test('only a signed-in admin can see or email players', async () => {
  assert.equal((await email(undefined, '')).status, 401);
  assert.equal((await email({ ...message, pool: 'masters-2026', to: ['ann@example.com'] }, '')).status, 401);
  assert.equal((await email({ ...message, test: true }, '')).status, 401);
  assert.equal(outbox.length, 0);
});

test('lists each person once per group, and names anyone without an email', async () => {
  const { body } = await email();
  assert.equal(body.sender, 'organiser@example.com');
  assert.ok(!JSON.stringify(body).includes('abcd'));
  const group = slug => body.groups.find(g => g.slug === slug);
  assert.deepEqual(group('masters-2026').people.map(p => p.email), ['ann@example.com', 'bob@example.com']);
  assert.deepEqual(group('masters-2026').noEmail, ['Cy']);
  assert.deepEqual(group('nfl-playoffs-2027').people, []);
  assert.equal(group('all').people.length, 3);
  assert.deepEqual(group('all').people[0].names, ['Annie', 'Ann']);
});

test('sends one separate email to each chosen person', async () => {
  const { body } = await email({ ...message, pool: 'masters-2026', to: ['ann@example.com', 'bob@example.com'] });
  assert.deepEqual(body, { ok: true, sent: ['ann@example.com', 'bob@example.com'], failed: [] });
  assert.deepEqual(outbox.map(m => m.to.address), ['ann@example.com', 'bob@example.com']);
  for (const m of outbox) {
    assert.deepEqual([m.from.address, m.subject, m.text, m.cc, m.bcc], ['organiser@example.com', 'Hello', 'Picks are open.', undefined, undefined]);
  }
});

test('refuses addresses outside the pool, and empty messages, without sending anything', async () => {
  const to = ['ann@example.com'];
  for (const [status, body] of [
    [409, { ...message, pool: 'masters-2026', to: ['ann@example.com', 'stranger@example.com'] }],
    [409, { ...message, pool: 'masters-2026', to: ['dee@example.com'] }],
    [400, { ...message, pool: 'masters-2026', to: [] }],
    [404, { ...message, pool: 'nope', to }],
    [400, { ...message, subject: ' ', pool: 'masters-2026', to }],
    [400, { ...message, message: '', pool: 'masters-2026', to }],
  ]) assert.equal((await email(body)).status, status, JSON.stringify(body));
  assert.equal(outbox.length, 0);
});

test('a test email goes only to the organiser', async () => {
  await email({ ...message, test: true, pool: 'masters-2026', to: ['ann@example.com'] });
  assert.deepEqual(outbox.map(m => m.to.address), ['organiser@example.com']);
});

test('reports who was not reached', async () => {
  refuse = ['bob@example.com'];
  const { body } = await email({ ...message, pool: 'masters-2026', to: ['ann@example.com', 'bob@example.com'] });
  assert.deepEqual([body.sent, body.failed], [['ann@example.com'], ['bob@example.com']]);
});

test('explains when Gmail is not set up or refuses the sign-in', async () => {
  signInError = Object.assign(new Error('bad login'), { code: 'EAUTH' });
  const refused = await email({ ...message, test: true });
  assert.equal(refused.status, 502);
  assert.match(refused.body.error, /did not accept the sign-in/);
  delete process.env.GMAIL_APP_PASSWORD;
  assert.equal((await email()).body.sender, '');
  assert.equal((await email({ ...message, test: true })).status, 503);
  assert.equal(outbox.length, 0);
});

const golfPicks = { winner: 'P1', places: Array.from({ length: 11 }, (_, i) => `P${i + 2}`), score: -9, margin: 1, lowRound: 64 };
const submit = (name, address = `${name}@example.com`) =>
  call(poolRoute, '/api/pool?pool=masters-2026', { body: { action: 'saveEntry', entry: { name, email: address, ...golfPicks } } });
const openMasters = () =>
  query(`UPDATE pools SET ends_at = now() + interval '9 days', opens_at = NULL, locks_at = '2099-01-16T18:00:00Z', locked = false WHERE slug = 'masters-2026'`);

test('a submission tells the organiser and sends the player a copy', async () => {
  await openMasters();
  assert.deepEqual((await submit('Eve')).body, { ok: true, updated: false, emailed: true });
  assert.deepEqual(outbox.map(m => [m.to.address, m.subject]).sort(), [
    ['Eve@example.com', 'Your picks are in: The Masters 2026'],
    ['organiser@example.com', 'The Masters 2026: Eve submitted their picks'],
  ]);
  const { text, html } = outbox.find(m => m.to.address === 'Eve@example.com');
  assert.match(text, /^Hi Eve,\n\nWe have your picks for The Masters 2026\./);
  for (const pick of ['Winner: P1', 'Winning score: -9', 'P12: P12']) assert.ok(text.includes(pick), pick);
  assert.match(text, /until they close on Friday, January 16 at 1:00\sPM EST\. Use the same name and email here: http:\/\/test\/masters\.html$/);
  assert.ok(html.includes('Hi Eve,') && !text.includes('organiser@example.com'));

  outbox = [];
  assert.equal((await submit('Eve')).body.updated, true);
  assert.ok(outbox.some(m => m.subject === 'Your picks are updated: The Masters 2026'));
});

test('an entry is saved even when email fails, or the player cannot be reached', async () => {
  await openMasters();
  refuse = ['Gus@example.com'];
  assert.deepEqual((await submit('Gus')).body, { ok: true, updated: false, emailed: false });
  assert.deepEqual(outbox.map(m => m.to.address), ['organiser@example.com']);
  signInError = new Error('down');
  assert.deepEqual((await submit('Fay')).body, { ok: true, updated: false, emailed: false });
  assert.equal((await query(`SELECT count(*)::int AS n FROM entries WHERE name IN ('Gus', 'Fay')`))[0].n, 2);
});

test('confirmations are limited per address and per day', async () => {
  await openMasters();
  const copies = () => outbox.filter(m => m.to.address !== 'organiser@example.com').length;
  for (let i = 0; i < 12; i++) await submit(`Hal ${i}`, i % 2 ? 'HAL@example.com' : 'hal@example.com');
  assert.equal(copies(), 10);
  await query(`INSERT INTO confirmations (email) SELECT 'x' || i FROM generate_series(1, 190) i`);
  assert.equal((await submit('Ivy')).body.emailed, false);
  await query(`UPDATE confirmations SET at = now() - interval '2 days'`);
  assert.equal((await submit('Ivy')).body.emailed, true);
});
