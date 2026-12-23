import { requireAdmin } from '../lib/admin.js';
import { query } from '../lib/db.js';
import { senderAddress, sendEach } from '../lib/email.js';
import { handler, json, readBody, HttpError } from '../lib/http.js';
import { emailKey, savedName, usableEmail } from '../lib/people.js';

// Everyone who entered each pool (practice pools aside), once per email address, under their saved name or else the names they typed.
async function groups() {
  const pools = await query('SELECT id, slug, name FROM pools WHERE NOT practice ORDER BY ends_at DESC, id DESC');
  const entries = await query('SELECT e.pool_id, e.name, e.email FROM entries e JOIN pools p ON p.id = e.pool_id WHERE NOT p.practice ORDER BY e.id DESC');
  const saved = new Map((await query('SELECT * FROM people')).map(p => [p.email, savedName(p)]));
  const group = rows => {
    const people = new Map();
    for (const { name, email } of rows) {
      const address = email.trim(), key = emailKey(address);
      if (!usableEmail(address)) continue;
      if (!people.has(key)) people.set(key, { email: address, names: saved.get(key) ? [saved.get(key)] : [] });
      if (saved.get(key)) continue;
      const { names } = people.get(key);
      if (!names.some(n => n.toLowerCase() === name.toLowerCase())) names.push(name);
    }
    return {
      people: [...people.values()].sort((a, b) => a.names[0].localeCompare(b.names[0])),
      noEmail: [...new Set(rows.filter(r => !usableEmail(r.email.trim())).map(r => r.name))],
    };
  };
  return [
    ...pools.map(p => ({ slug: p.slug, name: p.name, ...group(entries.filter(e => e.pool_id === p.id)) })),
    { slug: 'all', name: 'Everyone from all pools', ...group(entries) },
  ];
}

const line = (value, label, max) => {
  if (typeof value !== 'string' || !value.trim()) throw new HttpError(400, `${label} is empty.`);
  if (value.length > max) throw new HttpError(400, `${label} is too long.`);
  return value.trim();
};

// Admin only. GET: who can be emailed.
// POST {test: true, subject, message}: email the organiser.  POST {pool, to, subject, message}: email those people.
export default handler(async request => {
  requireAdmin(request);
  if (request.method === 'GET') return json({ sender: senderAddress(), groups: await groups() });
  if (request.method !== 'POST') throw new HttpError(405, 'Method not allowed.');

  const { pool, to, test, ...body } = await readBody(request);
  const email = { subject: line(body.subject, 'The subject', 200), text: line(body.message, 'The message', 20_000) };
  if (test === true) return json({ ok: true, ...await sendEach([senderAddress()], email) });

  const group = (await groups()).find(g => g.slug === pool);
  if (!group) throw new HttpError(404, 'Pool not found.');
  if (!Array.isArray(to) || !to.length) throw new HttpError(400, 'Choose at least one person.');
  // Only people who entered the pool can be emailed, never an address typed in by hand.
  const allowed = new Set(group.people.map(p => p.email));
  if (to.some(address => !allowed.has(address))) throw new HttpError(409, 'The list of people has changed. Reload the page and try again.');
  return json({ ok: true, ...await sendEach([...new Set(to)], email) });
});
