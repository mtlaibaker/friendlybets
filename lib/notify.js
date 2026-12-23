// Emails the organiser about a submission. A failure never affects the saved entry.
export async function notify(pool, saved) {
  const { RESEND_API_KEY, NOTIFY_EMAIL, NOTIFY_FROM } = process.env;
  if (!RESEND_API_KEY || !NOTIFY_EMAIL) return;
  const { name, email, picks, updated } = saved;
  const action = updated ? 'updated' : 'submitted';
  const lines = pool.kind === 'golf'
    ? [`Winner: ${picks.winner}`, `Winning score: ${picks.score}`, `Winning margin: ${picks.margin}`, `Lowest round: ${picks.lowRound}`,
       ...picks.places.map((p, i) => `P${i + 2}: ${p}`)]
    : pool.kind === 'nfl'
    ? [`Super Bowl: ${picks.AC} vs ${picks.NC}`, `Champion: ${picks.SB}`, `Total points: ${picks.tiebreak}`]
    : [`Games picked: ${Object.keys(picks).length}`];
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      signal: AbortSignal.timeout(5000),
      headers: { Authorization: `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: NOTIFY_FROM || 'FriendlyBets <onboarding@resend.dev>',
        to: NOTIFY_EMAIL,
        subject: `${pool.name}: ${name.replace(/[\r\n]+/g, ' ')} ${action} their picks`,
        text: [`${name} (${email}) just ${action} their picks.`, '', ...lines].join('\n'),
      }),
    });
    if (!res.ok) console.error('Notification email failed with status', res.status);
  } catch (err) {
    console.error('Notification email failed:', err.message);
  }
}
