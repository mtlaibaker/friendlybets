import { requireAdmin } from '../lib/admin.js';
import { handler, json, readBody, HttpError } from '../lib/http.js';
import { listPeople, savePerson } from '../lib/people.js';

// Admin only. GET: everyone from every pool.
// POST {id, firstName, lastName, nickname, email, combine}: save one person.
export default handler(async request => {
  requireAdmin(request);
  if (request.method === 'GET') return json({ people: await listPeople() });
  if (request.method !== 'POST') throw new HttpError(405, 'Method not allowed.');
  return json({ ok: true, person: await savePerson(await readBody(request)) });
});
