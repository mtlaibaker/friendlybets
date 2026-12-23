export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export function json(data, status = 200, headers = {}) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
}

export async function readBody(request) {
  const text = await request.text();
  if (text.length > 100_000) throw new HttpError(413, 'Request is too large.');
  let body;
  try { body = JSON.parse(text); } catch { throw new HttpError(400, 'Request is not valid JSON.'); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new HttpError(400, 'Request is not valid.');
  return body;
}

// Wraps a route so expected errors keep their message and unexpected ones are logged, not shown.
export function handler(route) {
  return {
    async fetch(request) {
      try {
        return await route(request);
      } catch (err) {
        if (err instanceof HttpError) return json({ ok: false, error: err.message }, err.status);
        console.error(err);
        return json({ ok: false, error: 'Something went wrong. Please try again.' }, 500);
      }
    },
  };
}
