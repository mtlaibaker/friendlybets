// Saves a copy of each 2026 Google Sheet pool to backups/<pool>.json. Reads only.
// The files contain email addresses: backups/ is ignored by git and must stay that way.
import { mkdir, writeFile } from 'node:fs/promises';

const base = 'https://script.google.com/macros/s/';
const SHEETS = {
  'masters-2026': 'AKfycbxQYxMhRSonMipJPuJcUxAPGTGp_TTJxVBw7tbD30uVzrh-aXbqMamO24zJMnN3frqP',
  'pga-championship-2026': 'AKfycbwyFGKakLvU4aYZ04Mhvz5LyMSVzB_9lppZBX02fH-ykgXXtWJs_qFxnFTk3QiWVJSy',
  'us-open-2026': 'AKfycbwti8iSHVh5wMU4xt33aDEiGTh9qnaiOIFCoeYDoa_qijCRw1B3SnmGMkD4-kxPQtnMdw',
  'the-open-2026': 'AKfycbybosmYcFSQI8TDK7NFzAVNc1BMlbdYcHKVRg-30rUf3IrylRn_iN3Cs41BZ7xVXTRTCg',
  'world-cup-2026': 'AKfycbzoSUbLS9rIZ0Mk55lGDdBf8V6evwmpXvtcsJYAt779-GGQT6ENu-FvFzfGtYmeNP2QUQ',
};

await mkdir('backups', { recursive: true });
let failed = false;
for (const [slug, id] of Object.entries(SHEETS)) {
  try {
    const res = await fetch(`${base}${id}/exec?action=get`);
    if (!res.ok) throw new Error(`status ${res.status}`);
    const data = await res.json();
    if (!Array.isArray(data.entries)) throw new Error(data.error || 'no entries in the response');
    await writeFile(`backups/${slug}.json`, JSON.stringify(data, null, 2), { mode: 0o600 });
    console.log(`${slug}: ${data.entries.length} entries saved`);
  } catch (err) {
    failed = true;
    console.error(`${slug}: FAILED (${err.message})`);
  }
}
process.exitCode = failed ? 1 : 0;
