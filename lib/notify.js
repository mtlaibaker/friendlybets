import { query } from './db.js';
import { senderAddress, sendEach } from './email.js';
import { emailKey } from './people.js';
import { CONFERENCES, ROUNDS, matchups } from '../public/nfl-bracket.js';

// Every pick as [{ title, rows: [{ label, pick, over }] }], in the order it should be read.
function pickSections(pool, picks) {
  if (pool.kind === 'golf') return [{ title: 'Picks', rows: [
    { label: 'Winner', pick: picks.winner }, { label: 'Winning score', pick: picks.score },
    { label: 'Winning margin', pick: picks.margin }, { label: 'Lowest round', pick: picks.lowRound },
    ...picks.places.map((p, i) => ({ label: `P${i + 2}`, pick: p })),
  ] }];
  if (pool.kind === 'nfl') {
    const games = matchups(pool.config.bracket, picks);
    return [
      { title: 'Summary', rows: [{ label: 'Champion', pick: picks.SB }, { label: 'Super Bowl total', pick: `${picks.tiebreak} points` }] },
      ...ROUNDS.map(({ label, points, games: ids }) => ({
        title: `${label} (${points} ${points === 1 ? 'point' : 'points'}${ids.length > 1 ? ' each' : ''})`,
        rows: ids.map(id => ({ label: CONFERENCES[id[0]] ?? 'Champion', pick: picks[id], over: games[id].find(team => team !== picks[id]) })),
      })),
    ];
  }
  return [{ title: 'Picks', rows: [{ label: 'Games picked', pick: Object.keys(picks).length }] }];
}

const esc = value => String(value).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

// The same message as plain text and as HTML. before and after are lists of paragraphs.
function compose(before, sections, after = []) {
  const grey = 'color:#667085';
  return {
    text: [
      ...before,
      ...sections.map(({ title, rows }) => [title, ...rows.map(r => `  ${r.label}: ${r.pick}${r.over ? ` over ${r.over}` : ''}`)].join('\n')),
      ...after,
    ].join('\n\n'),
    html: `<div style="font:16px/1.5 Arial,sans-serif;color:#2b3244;max-width:560px">${before.map(p => `<p>${esc(p)}</p>`).join('')}${
      sections.map(({ title, rows }) => `<h3 style="font-size:16px;margin:22px 0 6px">${esc(title)}</h3><table style="border-collapse:collapse;font-size:16px">${
        rows.map(r => `<tr><td style="padding:3px 16px 3px 0;${grey};vertical-align:top;white-space:nowrap">${esc(r.label)}</td><td style="padding:3px 0"><b>${esc(r.pick)}</b>${
          r.over ? ` <span style="${grey}">over ${esc(r.over)}</span>` : ''}</td></tr>`).join('')}</table>`).join('')}${
      after.length ? `<div style="margin-top:26px">${after.map(p => `<p>${esc(p)}</p>`).join('')}</div>` : ''}</div>`,
  };
}

// Anyone can type any address into the form, so this caps what it can send:
// 10 confirmations an hour to one address, and 200 a day in all (Gmail allows 500 emails a day).
async function mayConfirm(email) {
  await query(`DELETE FROM confirmations WHERE at < now() - interval '1 day'`);
  const rows = await query(
    `INSERT INTO confirmations (email) SELECT $1
      WHERE (SELECT count(*) FROM confirmations WHERE email = $1 AND at > now() - interval '1 hour') < 10
        AND (SELECT count(*) FROM confirmations) < 200
     RETURNING email`, [emailKey(email)]);
  return rows.length > 0;
}

// Emails the organiser about a submission, and the player a copy of their picks.
// Resolves to true when the player's copy was sent. A failure never affects the saved entry.
export async function notify(pool, { name, email, picks, updated }, site) {
  const organiser = senderAddress();
  if (!organiser) return false;
  const attempt = async (what, send) => {
    try { return (await send()).sent.length > 0; }
    catch (err) { console.error(`${what} failed:`, err.message); return false; }
  };
  const sections = pickSections(pool, picks);
  const closes = pool.locks_at && new Date(pool.locks_at).toLocaleString('en-US',
    { timeZone: 'America/Toronto', weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
  const [, confirmed] = await Promise.all([
    attempt('Notice to the organiser', () => sendEach([organiser], {
      subject: `${pool.name}: ${name} ${updated ? 'updated' : 'submitted'} their picks`,
      ...compose([`${name} (${email}) just ${updated ? 'updated' : 'submitted'} their picks for ${pool.name}.`], sections),
    })),
    attempt('Confirmation to the player', async () => !await mayConfirm(email) ? { sent: [] } : sendEach([email], {
      subject: `Your picks are ${updated ? 'updated' : 'in'}: ${pool.name}`,
      ...compose([`Hi ${name},`, `We have your ${updated ? 'updated ' : ''}picks for ${pool.name}. Here is everything you chose.`], sections, [
        'If you did not enter this pool, please reply to this email.',
        // The link ends the paragraph, so no punctuation can become part of it.
        `You can change your picks until they close${closes ? ` on ${closes}` : ''}. Use the same name and email here: ${site}/${pool.page ?? ''}`,
      ]),
    })),
  ]);
  return confirmed;
}
