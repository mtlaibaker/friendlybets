// Loads backups/<pool>.json into the database. Usage: npm run db:import [-- --replace]
import { readdir, readFile } from 'node:fs/promises';
import { importPool } from '../lib/import.js';

const replace = process.argv.includes('--replace');
let failed = false;
for (const file of (await readdir('backups')).filter(f => f.endsWith('.json'))) {
  const slug = file.slice(0, -5);
  try {
    const r = await importPool(slug, JSON.parse(await readFile(`backups/${file}`, 'utf8')), { replace });
    console.log(`${slug}: ${r.stored} of ${r.read} entries imported, ${r.paid} paid${r.noTime ? `, ${r.noTime} without a time` : ''}`);
    for (const t of r.top) console.log(`   ${t.rank}. ${t.name}: ${t.points} points, $${t.prize}`);
    if (r.stored !== r.read) failed = true;
  } catch (err) {
    failed = true;
    console.error(`${slug}: FAILED (${err.message})`);
  }
}
process.exitCode = failed ? 1 : 0;
