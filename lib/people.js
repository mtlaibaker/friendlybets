import { query } from './db.js';
import { HttpError } from './http.js';

// A person is their email address, ignoring case and spaces around it.
export const emailKey = email => email.trim().toLowerCase();
export const usableEmail = email => /^[^\s@]+@[^\s@]+$/.test(email);
export const savedName = p => `${p.first_name} ${p.last_name}`.trim() || p.nickname;

// Everyone who has entered any pool except a practice one, with the details saved for them. Entries without an email are grouped by name.
async function findPeople() {
  const entries = await query(
    'SELECT e.id, e.name, e.email, p.name AS pool FROM entries e JOIN pools p ON p.id = e.pool_id WHERE NOT p.practice ORDER BY p.ends_at DESC, e.id');
  const people = new Map();
  const add = (id, email) => {
    if (!people.has(id)) people.set(id, { id, email, firstName: '', lastName: '', nickname: '', names: [], pools: [], entryIds: [] });
    return people.get(id);
  };
  for (const p of await query('SELECT * FROM people')) {
    Object.assign(add(p.email, p.email), { firstName: p.first_name, lastName: p.last_name, nickname: p.nickname });
  }
  for (const { id, name, email, pool } of entries) {
    const person = add(emailKey(email) || `name ${name.trim().toLowerCase()}`, email.trim());
    person.entryIds.push(id);
    if (!person.names.some(n => n.toLowerCase() === name.trim().toLowerCase())) person.names.push(name.trim());
    if (!person.pools.includes(pool)) person.pools.push(pool);
  }
  return [...people.values()];
}

const shown = ({ entryIds, ...person }) => person;
const label = p => `${p.firstName} ${p.lastName}`.trim() || p.names[0] || p.email;

export async function listPeople() {
  return (await findPeople()).map(shown).sort((a, b) => label(a).localeCompare(label(b)));
}

const optional = (value, what) => {
  if (typeof value !== 'string') throw new HttpError(400, `${what} is missing.`);
  const clean = value.trim();
  if (clean.length > 60) throw new HttpError(400, `${what} is too long.`);
  return clean;
};

// Saves one person's details, and puts a changed address on all of their entries.
// Using someone else's address makes the two one person, which needs combine: true because it cannot be undone.
export async function savePerson({ id, combine, ...body }) {
  const details = [optional(body.firstName, 'First name'), optional(body.lastName, 'Last name'), optional(body.nickname, 'Nickname')];
  const email = typeof body.email === 'string' ? emailKey(body.email) : '';
  if (!usableEmail(email) || email.length > 254) throw new HttpError(400, 'Enter a valid email address.');

  const people = await findPeople();
  const person = people.find(p => p.id === id);
  if (!person) throw new HttpError(409, 'This person has changed. Reload the page and try again.');
  const joining = email !== id && people.some(p => p.id === email);
  if (joining && combine !== true) throw new HttpError(409, 'Someone else already has this email address. Reload the page and try again.');

  // One statement, so the entries and the details always change together.
  // When combining, a blank box keeps what the other person had.
  await query(
    `WITH moved AS (UPDATE entries SET email = $1 WHERE id = ANY($2::int[]) AND $1 <> $3),
          gone AS (DELETE FROM people WHERE email = $3 AND email <> $1)
     INSERT INTO people (email, first_name, last_name, nickname) VALUES ($1, $4, $5, $6)
     ON CONFLICT (email) DO UPDATE SET
       first_name = CASE WHEN $7 AND excluded.first_name = '' THEN people.first_name ELSE excluded.first_name END,
       last_name = CASE WHEN $7 AND excluded.last_name = '' THEN people.last_name ELSE excluded.last_name END,
       nickname = CASE WHEN $7 AND excluded.nickname = '' THEN people.nickname ELSE excluded.nickname END`,
    [email, person.entryIds, id, ...details, joining]);
  return shown((await findPeople()).find(p => p.id === email));
}
