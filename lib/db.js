import { neon } from '@neondatabase/serverless';

let run;

// query(text, params) resolves to an array of rows.
export function query(text, params = []) {
  if (!run) {
    if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set');
    const sql = neon(process.env.DATABASE_URL);
    run = (t, p) => sql.query(t, p);
  }
  return run(text, params);
}

// Lets tests and the local dev server use an in-process Postgres.
export function useQuery(fn) { run = fn; }
