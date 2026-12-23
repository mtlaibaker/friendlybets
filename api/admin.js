import { isAdmin, signIn, signOut } from '../lib/admin.js';
import { handler, json, readBody, HttpError } from '../lib/http.js';

// GET: am I signed in?  POST {password}: sign in.  DELETE: sign out.
export default handler(async request => {
  if (request.method === 'GET') return json({ admin: isAdmin(request) });
  if (request.method === 'DELETE') return json({ ok: true }, 200, { 'Set-Cookie': signOut() });
  if (request.method !== 'POST') throw new HttpError(405, 'Method not allowed.');
  const { password } = await readBody(request);
  return json({ ok: true }, 200, { 'Set-Cookie': await signIn(request, password) });
});
