import { test, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { query, useQuery } from '../lib/db.js';
import { setupDatabase } from '../lib/setup.js';
import adminRoute from '../api/admin.js';
import emailRoute from '../api/email.js';
import usersRoute from '../api/users.js';

const PASSWORD = 'a-long-test-password';
let admin;

async function call(route, url, { body, cookie } = {}) {
  const res = await route.fetch(new Request(`http://test${url}`, {
    method: body ? 'POST' : 'GET', headers: cookie ? { cookie } : {}, body: body && JSON.stringify(body),
  }));
  return { status: res.status, body: await res.json(), cookie: res.headers.get('set-cookie') };
}
const users = (body, cookie = admin) => call(usersRoute, '/api/users', { body, cookie });
const save = (id, over = {}) => users({ id, firstName: '', lastName: '', nickname: '', email: id, ...over });
const person = async id => (await users()).body.people.find(p => p.id === id);
const addEntry = (slug, name, address) =>
  query(`INSERT INTO entries (pool_id, name, email, picks, paid) SELECT id, $2, $3, '{"winner":"P1"}', true FROM pools WHERE slug = $1`, [slug, name, address]);

before(async () => {
  process.env.ADMIN_PASSWORD = PASSWORD;
  const pg = new PGlite();
  useQuery(async (text, params) => (await pg.query(text, params)).rows);
  await setupDatabase();
  admin = (await call(adminRoute, '/api/admin', { body: { password: PASSWORD } })).cookie.split(';')[0];
});

beforeEach(async () => {
  await query('DELETE FROM entries');
  await query('DELETE FROM people');
  await addEntry('masters-2026', 'Ann', 'ann@example.com');
  await addEntry('us-open-2026', 'Annie', ' ANN@example.com');
  await addEntry('us-open-2026', 'Bob', 'bob@example.con');
  await addEntry('masters-2026', 'Bob', 'bob@example.com');
  await addEntry('masters-2026', 'Cy', '');
});

test('only a signed-in admin can see or edit users', async () => {
  assert.equal((await users(undefined, '')).status, 401);
  assert.equal((await users({ id: 'ann@example.com', firstName: 'X', lastName: '', nickname: '', email: 'x@example.com' }, '')).status, 401);
  assert.equal((await query('SELECT * FROM people')).length, 0);
});

test('lists each person once across every pool', async () => {
  const { body } = await users();
  assert.deepEqual(body.people.map(p => p.id).sort(), ['ann@example.com', 'bob@example.com', 'bob@example.con', 'name cy']);
  const ann = await person('ann@example.com');
  assert.deepEqual([[...ann.names].sort(), ann.pools.length], [['Ann', 'Annie'], 2]);
});

test('saving details keeps the entries as they were, and names the person in the email list', async () => {
  const before = await query('SELECT * FROM entries ORDER BY id');
  const { status, body } = await save('ann@example.com', { firstName: ' Ann ', lastName: 'Lee', nickname: 'Ace' });
  assert.equal(status, 200);
  assert.deepEqual([body.person.firstName, body.person.lastName, body.person.nickname], ['Ann', 'Lee', 'Ace']);
  assert.deepEqual(await query('SELECT * FROM entries ORDER BY id'), before);
  const { groups } = (await call(emailRoute, '/api/email', { cookie: admin })).body;
  assert.deepEqual(groups.at(-1).people.map(p => p.names), [['Ann Lee'], ['Bob'], ['Bob']]);
  await save('ann@example.com', { firstName: 'Ann' });
  assert.equal((await person('ann@example.com')).nickname, '', 'a detail can be cleared');
});

test('a new email address moves to every entry, and nothing else changes', async () => {
  await save('ann@example.com', { firstName: 'Ann' });
  await save('ann@example.com', { firstName: 'Ann', email: 'Ann.Lee@example.com' });
  assert.equal(await person('ann@example.com'), undefined);
  const ann = await person('ann.lee@example.com');
  assert.deepEqual([ann.firstName, ann.pools.length], ['Ann', 2]);
  const rows = await query(`SELECT name, picks, paid FROM entries WHERE email = 'ann.lee@example.com' ORDER BY name`);
  assert.deepEqual(rows, ['Ann', 'Annie'].map(name => ({ name, picks: { winner: 'P1' }, paid: true })));
  assert.equal((await query(`SELECT * FROM entries WHERE email = 'bob@example.com'`)).length, 1);
});

test('someone without an email can be given one', async () => {
  await save('name cy', { firstName: 'Cy', email: 'cy@example.com' });
  assert.deepEqual((await person('cy@example.com')).names, ['Cy']);
  assert.equal(await person('name cy'), undefined);
});

test('two people are only combined on request, and blanks keep the other details', async () => {
  await save('bob@example.com', { firstName: 'Bob', nickname: 'Bear' });
  const typo = { firstName: 'Robert', email: 'bob@example.com' };
  assert.equal((await save('bob@example.con', typo)).status, 409);
  assert.ok(await person('bob@example.con'));
  assert.equal((await save('bob@example.con', { ...typo, combine: true })).status, 200);
  const bob = await person('bob@example.com');
  assert.deepEqual([bob.firstName, bob.nickname, bob.pools.length], ['Robert', 'Bear', 2]);
  assert.equal(await person('bob@example.con'), undefined);
});

test('refuses bad details', async () => {
  for (const [status, id, over] of [
    [400, 'ann@example.com', { email: 'nope' }],
    [400, 'ann@example.com', { firstName: 'x'.repeat(61) }],
    [400, 'ann@example.com', { nickname: null }],
    [409, 'nobody@example.com', {}],
  ]) assert.equal((await save(id, over)).status, status, JSON.stringify([id, over]));
  assert.equal((await query('SELECT * FROM people')).length, 0);
});
