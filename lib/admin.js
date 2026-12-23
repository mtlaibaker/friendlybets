import { createHmac, createHash, timingSafeEqual } from 'node:crypto';
import { query } from './db.js';
import { HttpError } from './http.js';

const COOKIE = 'fb_admin';
const SESSION_SECONDS = 12 * 60 * 60;
const MAX_ATTEMPTS = 10; // per address, per 15 minutes

function password() {
  const value = process.env.ADMIN_PASSWORD || '';
  if (value.length < 12) throw new HttpError(503, 'Admin sign-in is off until ADMIN_PASSWORD (12 or more characters) is set.');
  return value;
}

function same(a, b) {
  const hash = v => createHash('sha256').update(v).digest();
  return timingSafeEqual(hash(a), hash(b));
}

// Signed with the password itself, so changing the password ends every session.
function sign(expires) {
  return createHmac('sha256', password()).update(`admin-session:${expires}`).digest('hex');
}

function cookie(value, maxAge) {
  return `${COOKIE}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Strict`;
}

export function isAdmin(request) {
  const match = (request.headers.get('cookie') || '').match(/(?:^|;\s*)fb_admin=(\d+)\.([0-9a-f]{64})(?:;|$)/);
  if (!match || Number(match[1]) < Date.now() / 1000) return false;
  try { return same(match[2], sign(match[1])); } catch { return false; }
}

export function requireAdmin(request) {
  if (!isAdmin(request)) throw new HttpError(401, 'Your admin session has ended. Reload the page and sign in again.');
}

export async function signIn(request, given) {
  const expected = password();
  // Vercel sets x-forwarded-for itself, so visitors cannot forge it.
  const ip = (request.headers.get('x-forwarded-for') || 'unknown').split(',')[0].trim();
  await query(`DELETE FROM admin_attempts WHERE at < now() - interval '15 minutes'`);
  await query('INSERT INTO admin_attempts (ip) VALUES ($1)', [ip]);
  const [{ count }] = await query('SELECT count(*)::int AS count FROM admin_attempts WHERE ip = $1', [ip]);
  if (count > MAX_ATTEMPTS) throw new HttpError(429, 'Too many attempts. Try again in 15 minutes.');
  if (typeof given !== 'string' || !same(given, expected)) throw new HttpError(401, 'Incorrect password.');
  await query('DELETE FROM admin_attempts WHERE ip = $1', [ip]);
  const expires = Math.floor(Date.now() / 1000) + SESSION_SECONDS;
  return cookie(`${expires}.${sign(expires)}`, SESSION_SECONDS);
}

export function signOut() { return cookie('', 0); }
