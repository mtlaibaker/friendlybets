// Shared by every pool page: talks to the FriendlyBets API.
async function poolApi(pool, action, data = {}) {
  const url = '/api/pool?pool=' + encodeURIComponent(pool);
  if (action === 'get') {
    const r = await fetch(url);
    if (!r.ok) throw new Error('Could not load the pool (' + r.status + ')');
    return r.json();
  }
  const send = async () => {
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, ...data }),
    });
    return r.json();
  };
  if (action === 'saveEntry') return send(); // the form shows its own messages
  let res;
  try { res = await send(); } catch { res = { ok: false, error: 'Could not reach the server.' }; }
  if (!res.ok) {
    alert('Not saved: ' + (res.error || 'unknown error'));
    throw new Error(res.error);
  }
  return res;
}

// Resolves to '' when signed in, or to the reason it failed.
async function adminSignIn(password) {
  try {
    const r = await fetch('/api/admin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    const res = await r.json();
    return res.ok ? '' : res.error;
  } catch { return 'Could not reach the server. Please try again.'; }
}

async function adminSignedIn() {
  try { return (await (await fetch('/api/admin')).json()).admin === true; } catch { return false; }
}
