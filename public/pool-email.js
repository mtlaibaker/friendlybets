// The "Email players" form on every Admin tab. Needs an empty element and a signed-in admin:
//   <div id="poolEmail"></div>  then  drawPoolEmail(document.getElementById('poolEmail'), 'masters-2026')
// The second argument is the pool selected at first.
async function drawPoolEmail(container, currentPool) {
  // Text always goes in through textContent, so names can never run as code.
  const el = (tag, props = {}, ...children) => {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  };
  const request = async (options) => {
    try { return await (await fetch('/api/email', options)).json(); }
    catch { return { ok: false, error: 'Could not reach the server. Check your Gmail Sent folder before trying again.' }; }
  };
  const count = n => n === 1 ? '1 person' : n + ' people';

  const { groups, sender, error } = await request();
  const box = el('div', { className: 'box' }, el('h2', { textContent: 'Email players' }));
  container.replaceChildren(box);
  if (!groups) return box.append(el('p', { className: 'message bad', textContent: error }));

  const group = el('select', {}, ...groups.map(g =>
    el('option', { value: g.slug, textContent: `${g.name} (${count(g.people.length)})`, selected: g.slug === currentPool })));
  const list = el('div');
  const summary = el('summary');
  const missing = el('p', { className: 'muted' });
  const subject = el('input', { type: 'text', maxLength: 200 });
  const message = el('textarea', { rows: 9, maxLength: 20000 });
  const testButton = el('button', { type: 'button', className: 'btn', textContent: 'Send me a test' });
  const sendButton = el('button', { type: 'button', className: 'btn main' });
  const status = el('p', { className: 'message' });
  status.setAttribute('role', 'status');

  const chosen = () => [...list.querySelectorAll('input:checked')].map(i => i.value);
  const say = (text, good) => { status.textContent = text; status.className = 'message ' + (good ? 'good' : 'bad'); };
  const refresh = () => {
    const n = chosen().length;
    summary.textContent = `Going to ${count(n)}. Show or change the list`;
    sendButton.textContent = `Send to ${count(n)}`;
    sendButton.disabled = !sender || !n;
    testButton.disabled = !sender;
  };
  const drawPeople = () => {
    const { people, noEmail } = groups.find(g => g.slug === group.value);
    list.replaceChildren(...people.map(p => {
      const label = el('label', {}, el('input', { type: 'checkbox', value: p.email, checked: true, onchange: refresh }),
        ` ${p.names.join(', ')} `, el('span', { className: 'muted', textContent: p.email }));
      label.style.cssText = 'display:block;padding:4px 0;overflow-wrap:anywhere';
      return label;
    }));
    missing.textContent = noEmail.length ? `No email address for ${noEmail.join(', ')}.` : '';
    status.textContent = '';
    refresh();
  };
  const send = async (data) => {
    if (!subject.value.trim() || !message.value.trim()) return say('Write a subject and a message first.', false);
    if (!data.test && !confirm(`Send "${subject.value.trim()}" to ${count(data.to.length)}?`)) return;
    const controls = [group, subject, message, testButton, sendButton, ...list.querySelectorAll('input')];
    controls.forEach(c => { c.disabled = true; });
    say('Sending…', true);
    const res = await request({
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...data, subject: subject.value, message: message.value }),
    });
    controls.forEach(c => { c.disabled = false; });
    if (!res.ok) say(res.error || 'Not sent. Please try again.', false);
    else if (data.test) say(res.sent.length ? `Test sent to ${sender}.` : 'Gmail refused the test email.', res.sent.length > 0);
    else {
      // Whoever got it is unticked, so sending again only reaches the rest.
      for (const input of list.querySelectorAll('input')) if (res.sent.includes(input.value)) input.checked = false;
      say(res.failed.length
        ? `Sent to ${count(res.sent.length)}. Not sent to ${res.failed.join(', ')}. Only they are still ticked, so you can send again.`
        : `Sent to ${count(res.sent.length)}.`, !res.failed.length);
    }
    refresh();
  };

  group.onchange = drawPeople;
  testButton.onclick = () => send({ test: true });
  sendButton.onclick = () => send({ pool: group.value, to: chosen() });

  const field = (text, input) => { const label = el('label', {}, text, input); label.style.cssText = 'display:block;margin-bottom:12px'; return label; };
  const intro = el('p', { className: sender ? 'muted' : 'message bad', textContent: sender
      ? `Each person gets their own copy from ${sender}, and replies go there too.`
      : 'Email is not set up yet. Add GMAIL_USER and GMAIL_APP_PASSWORD in Vercel, then redeploy.' });
  const people = el('details', {}, summary, list, missing);
  intro.style.marginBottom = people.style.marginBottom = '12px';
  box.append(
    intro, field('Send to', group), people,
    field('Subject', subject), field('Message', message),
    el('div', { className: 'fields' }, testButton, sendButton), status);
  drawPeople();
}
