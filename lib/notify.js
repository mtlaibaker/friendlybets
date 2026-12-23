import { senderAddress, sendEach } from './email.js';

// Emails the organiser about a submission. A failure never affects the saved entry.
export async function notify(pool, saved) {
  const organiser = senderAddress();
  if (!organiser) return;
  const { name, email, picks, updated } = saved;
  const action = updated ? 'updated' : 'submitted';
  const lines = pool.kind === 'golf'
    ? [`Winner: ${picks.winner}`, `Winning score: ${picks.score}`, `Winning margin: ${picks.margin}`, `Lowest round: ${picks.lowRound}`,
       ...picks.places.map((p, i) => `P${i + 2}: ${p}`)]
    : pool.kind === 'nfl'
    ? [`Super Bowl: ${picks.AC} vs ${picks.NC}`, `Champion: ${picks.SB}`, `Total points: ${picks.tiebreak}`]
    : [`Games picked: ${Object.keys(picks).length}`];
  try {
    await sendEach([organiser], {
      subject: `${pool.name}: ${name} ${action} their picks`,
      text: [`${name} (${email}) just ${action} their picks.`, '', ...lines].join('\n'),
    });
  } catch (err) {
    console.error('Notification email failed:', err.message);
  }
}
