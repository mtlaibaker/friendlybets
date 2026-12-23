import { senderAddress, sendEach } from './email.js';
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

// Emails the organiser about a submission. A failure never affects the saved entry.
export async function notify(pool, saved) {
  const organiser = senderAddress();
  if (!organiser) return;
  const { name, email, picks, updated } = saved;
  try {
    const intro = `${name} (${email}) just ${updated ? 'updated' : 'submitted'} their picks for ${pool.name}.`;
    const sections = pickSections(pool, picks);
    await sendEach([organiser], {
      subject: `${pool.name}: ${name} ${updated ? 'updated' : 'submitted'} their picks`,
      text: [intro, ...sections.map(({ title, rows }) =>
        [title, ...rows.map(r => `  ${r.label}: ${r.pick}${r.over ? ` over ${r.over}` : ''}`)].join('\n'))].join('\n\n'),
      html: `<div style="font:16px/1.5 Arial,sans-serif;color:#2b3244;max-width:560px"><p>${esc(intro)}</p>${sections.map(({ title, rows }) =>
        `<h3 style="font-size:16px;margin:22px 0 6px">${esc(title)}</h3><table style="border-collapse:collapse;font-size:16px">${rows.map(r =>
          `<tr><td style="padding:3px 16px 3px 0;color:#667085;vertical-align:top;white-space:nowrap">${esc(r.label)}</td><td style="padding:3px 0"><b>${esc(r.pick)}</b>${
            r.over ? ` <span style="color:#667085">over ${esc(r.over)}</span>` : ''}</td></tr>`).join('')}</table>`).join('')}</div>`,
    });
  } catch (err) {
    console.error('Notification email failed:', err.message);
  }
}
