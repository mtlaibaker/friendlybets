// Local site with a throwaway in-memory database, so nothing real is touched.
// Usage: npm run dev, then open http://localhost:3000 (admin password: local-admin-password)
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, normalize, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { useQuery } from '../lib/db.js';
import { setupDatabase } from '../lib/setup.js';

process.env.ADMIN_PASSWORD ||= 'local-admin-password';
const pg = new PGlite();
useQuery(async (text, params) => (await pg.query(text, params)).rows);
await setupDatabase();

const routes = {};
for (const name of ['admin', 'pool', 'pools']) routes[`/api/${name}`] = (await import(`../api/${name}.js`)).default;
const root = fileURLToPath(new URL('../public/', import.meta.url));
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css' };
const port = process.env.PORT || 3000;

http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${port}`);
  const route = routes[url.pathname];
  if (route) {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const hasBody = !['GET', 'HEAD'].includes(req.method);
    const out = await route.fetch(new Request(url, { method: req.method, headers: req.headers, body: hasBody ? Buffer.concat(chunks) : undefined }));
    res.writeHead(out.status, Object.fromEntries(out.headers));
    return res.end(await out.text());
  }
  const path = join(root, normalize(url.pathname === '/' ? '/index.html' : url.pathname));
  try {
    const body = await readFile(path);
    res.writeHead(200, { 'Content-Type': types[extname(path)] || 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404).end('Not found');
  }
}).listen(port, () => console.log(`http://localhost:${port}`));
