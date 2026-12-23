// The golf pick'em page. Each golf pool's own page sets GOLF (names, dates, players) and loads this file.
document.getElementById('app').innerHTML = `
<style>
.combo-wrap { position:relative; font-weight:400; }
.combo-dropdown { display:none; position:absolute; z-index:20; top:calc(100% + 3px); left:0; right:0; background:var(--paper); border:1.5px solid var(--brand); border-radius:6px; box-shadow:0 10px 28px rgba(20,21,43,0.2); max-height:240px; overflow-y:auto; }
.combo-dropdown.open { display:block; }
.combo-option { padding:10px 12px; cursor:pointer; }
.combo-option:hover, .combo-option.kbfocus { background:var(--brand-tint); }
.combo-option.add-new { color:var(--brand); font-weight:500; border-top:1px solid var(--line); }
.tied { display:flex; gap:6px; align-items:flex-end; }
.tied > div { flex:1; }
.add-tie { background:none; border:0; padding:6px 0; color:var(--brand); font-weight:500; cursor:pointer; }
.chips { display:flex; flex-wrap:wrap; gap:6px; max-height:190px; overflow-y:auto; margin-bottom:16px; }
.chips span { background:var(--soft); border-radius:4px; padding:4px 4px 4px 10px; }
.chips button { background:none; border:0; padding:0 7px; color:var(--bad); font-weight:500; cursor:pointer; }
#entriesTable { font-size:0.88rem; }
#panel-entries .wrong { color:var(--muted); }
#entriesTable th, #entriesTable td { padding:9px 8px; min-width:74px; }
#entriesTable .name { position:sticky; left:0; background:var(--paper); min-width:110px; }
</style>
<div class="tabs"><div class="wrap" role="tablist">
  <button role="tab" id="tab-picks" aria-controls="panel-picks">Picks</button>
  <button role="tab" id="tab-leaderboard" aria-controls="panel-leaderboard">Leaderboard</button>
  <button role="tab" id="tab-entries" aria-controls="panel-entries">All entries</button>
  <button role="tab" id="tab-admin" aria-controls="panel-admin" hidden>Admin</button>
  <a href="users.html">Users</a>
</div></div>
<main>
  <section id="panel-picks" role="tabpanel" aria-labelledby="tab-picks" hidden>
    <div class="box">
      <h2>How you score</h2>
      <ul class="points-list">
        <li><b>5</b>Exact winner</li>
        <li><b>3</b>Exact winning score</li>
        <li><b>2</b>Exact lowest round</li>
        <li><b>2</b>Exact position, 2nd–12th</li>
        <li><b>1</b>In the top 12, wrong spot</li>
        <li><b>1</b>Your winner finishes 2nd–12th</li>
        <li><b>27</b>The most you can score</li>
      </ul>
    </div>
    <p class="notice" id="lockNotice" hidden>${GOLF.event} has started, so picks are closed. Check the leaderboard to follow the action.</p>
    <div id="pickFormBody">
      <div class="box panel-soft">
        <div class="fields">
          <label>Already entered? Load your picks to change them <input id="lookupName" placeholder="Your name"></label>
          <button class="btn" onclick="loadExistingPicks()">Load my picks</button>
        </div>
        <p class="message" id="lookupMsg" role="status"></p>
      </div>
      <div class="box">
        <h2>Your picks</h2>
        <p class="muted">Start typing to find a player. If a player isn't listed, type the full name.</p>
        <h3>Your details</h3>
        <div class="fields">
          <label>Name <input id="pickerName" autocomplete="name"></label>
          <label>Email <input type="email" id="pickerEmail" autocomplete="email"></label>
        </div>
        <h3>Winner <small>5 points</small></h3>
        <div class="fields"><div class="field"><label for="ci-winner">${GOLF.championLabel}</label><div id="combo-winner"></div></div></div>
        <h3>Scores <small>3 points and 2 points</small></h3>
        <div class="fields">
          <label>Winning score, against par <input type="number" id="pick-score" placeholder="e.g. ${GOLF.hints.score}"></label>
          <label>Lowest single round <input type="number" id="pick-lowround" placeholder="e.g. ${GOLF.hints.lowRound}" min="55" max="80"></label>
        </div>
        <h3>Finishing order <small>2nd through 12th</small></h3>
        <div class="grid" id="place-combos"></div>
        <h3>Tiebreaker <small>closest wins ties, no points</small></h3>
        <div class="fields"><label>Winning margin, in strokes <input type="number" id="pick-margin" placeholder="e.g. ${GOLF.hints.margin}" min="1" max="20"></label></div>
        <div class="actions">
          <button class="btn main" id="submitBtn" onclick="submitPicks()">Submit my picks</button>
          <button class="btn" onclick="autoPick()">Pick for me</button>
          <button class="btn" onclick="clearForm()">Clear</button>
        </div>
      </div>
    </div>
  </section>

  <section id="panel-leaderboard" role="tabpanel" aria-labelledby="tab-leaderboard" hidden>
    <div class="box"><h2>Leaderboard</h2><div id="leaderboard"><p class="muted">Loading…</p></div></div>
  </section>

  <section id="panel-entries" role="tabpanel" aria-labelledby="tab-entries" hidden>
    <div class="box">
      <div class="head"><h2>All entries</h2><button class="btn" onclick="exportCSV()">Download CSV</button></div>
      <p class="key" id="entriesKey" hidden><span class="right">Correct</span><span class="part">In the top 12</span><span class="wrong">Missed</span></p>
      <div class="scroll"><table id="entriesTable"><thead id="entriesHead"></thead><tbody id="entriesBody"></tbody></table></div>
      <p class="muted" id="entriesEmpty">Loading…</p>
    </div>
  </section>

  <section id="panel-admin" role="tabpanel" aria-labelledby="tab-admin" hidden>
    <div class="box"><h2>Pool lock</h2>
      <p class="message" id="lockIndicator" style="margin:0 0 6px"></p>
      <p class="muted">Lock the pool when play starts. Nobody can add or change picks while it is locked, and you can still enter results.</p>
      <div class="actions"><button id="lockBtn" onclick="toggleLock()"></button></div>
    </div>
    <div class="box"><h2>Players</h2>
      <div class="chips" id="playerChips"></div>
      <div class="fields">
        <label>Add a player <input id="newPlayerInput" onkeydown="if(event.key==='Enter')addPlayer()"></label>
        <button class="btn main" onclick="addPlayer()">Add</button>
        <button class="btn" onclick="resetPlayers()">Reset to default field</button>
      </div>
    </div>
    <div class="box"><h2>Official results</h2>
      <div class="fields">
        <div class="field"><label for="ci-rwinner">Winner</label><div id="result-combo-winner"></div></div>
        <label>Winning score, against par <input type="number" id="result-score" placeholder="e.g. ${GOLF.hints.score}"></label>
        <label>Lowest round <input type="number" id="result-lowround" placeholder="e.g. ${GOLF.hints.lowRound}" min="55" max="80"></label>
        <label>Winning margin, in strokes <input type="number" id="result-margin" placeholder="e.g. ${GOLF.hints.margin}" min="1" max="20"></label>
      </div>
      <h3>Finishing order</h3>
      <div class="grid" id="result-place-combos"></div>
      <div class="actions"><button class="btn main" onclick="saveResults()">Save results</button><button class="btn danger" onclick="clearResults()">Clear results</button></div>
    </div>
    <div class="box"><h2>Manage entries</h2>
      <div class="scroll"><table id="adminEntriesTable"><thead><tr><th>Name</th><th>Email</th><th>Submitted</th><th>Paid</th><th></th></tr></thead><tbody id="adminEntriesBody"></tbody></table></div>
      <p class="muted" id="adminEntriesEmpty" hidden>No entries yet.</p>
      <div class="actions"><button class="btn danger" onclick="clearAllEntries()">Delete all entries</button></div>
    </div>
    <div id="poolEmail"></div>
  </section>
</main>
<dialog class="small" id="adminModal" aria-labelledby="adminTitle"><form id="adminForm">
  <h2 id="adminTitle">Admin sign-in</h2>
  <label style="display:block;margin-top:16px">Password <input type="password" id="adminPwInput" autocomplete="current-password"></label>
  <p class="message bad" id="adminPwError" role="alert"></p>
  <div class="actions"><button class="btn main">Sign in</button><button type="button" class="btn" id="adminCancelBtn">Cancel</button></div>
</form></dialog>`;

const $ = id => document.getElementById(id);
const PLACE_LABELS = ['2nd','3rd','4th','5th','6th','7th','8th','9th','10th','11th','12th'];

const LOAD_FAILED = 'The pool could not be loaded. Please refresh the page.';

let players = [...GOLF.players];
let entries = [];
let results = null;
let locked = false;
let loaded = false;
const combos = {};
let adminUnlocked = false;
let resultSlotCounts = new Array(11).fill(1); // number of tied players per position slot

// ── API HELPERS ──
async function api(action, data = {}) {
  return poolApi(GOLF.pool, action, data);
}

async function loadAll() {
  try {
    const data = await api('get');
    if (data.entries) entries = data.entries;
    if (data.results !== undefined) results = data.results;
    if (data.locked !== undefined) locked = data.locked;
    if (data.players && data.players.length) players = data.players;
    loaded = true;
    applyLockToForm();
    renderLockStatus();
    renderPlayerChips();
  } catch(e) { console.error('loadAll failed', e); }
}

// ── FORMS ──

function createCombo(containerId, comboId) {
  const container = document.getElementById(containerId);
  if (!container) return null;
  container.innerHTML = `
    <div class="combo-wrap">
      <input type="text" class="combo-input" id="ci-${comboId}" placeholder="Type to search…" autocomplete="off">
      <div class="combo-dropdown" id="cd-${comboId}"></div>
    </div>`;
  const input = document.getElementById('ci-' + comboId);
  const dropdown = document.getElementById('cd-' + comboId);
  let selectedValue = '';
  let kbIdx = -1;

  function filtered(q) {
    const lq = q.toLowerCase();
    return q ? players.filter(p => p.toLowerCase().includes(lq)) : [...players];
  }
  function renderOpts(q) {
    const matches = filtered(q);
    kbIdx = -1;
    let html = matches.map((p, i) => `<div class="combo-option" data-val="${esc(p)}" data-i="${i}">${esc(p)}</div>`).join('');
    const exactMatch = players.some(p => p.toLowerCase() === q.toLowerCase());
    if (q && !exactMatch) html += `<div class="combo-option add-new" data-val="${esc(q)}" data-i="${matches.length}">Add "${esc(q)}"</div>`;
    dropdown.innerHTML = html;
    dropdown.classList.toggle('open', html.length > 0);
    dropdown.querySelectorAll('.combo-option').forEach(el => {
      el.addEventListener('mousedown', e => { e.preventDefault(); pick(el.dataset.val); });
    });
  }
  function pick(val) { selectedValue = val; input.value = val; dropdown.classList.remove('open'); }
  input.addEventListener('focus', () => renderOpts(input.value));
  input.addEventListener('input', () => { selectedValue = ''; renderOpts(input.value); });
  input.addEventListener('blur', () => setTimeout(() => dropdown.classList.remove('open'), 160));
  input.addEventListener('keydown', e => {
    const opts = [...dropdown.querySelectorAll('.combo-option')];
    if (e.key === 'ArrowDown') { e.preventDefault(); kbIdx = Math.min(kbIdx+1, opts.length-1); opts.forEach((o,i)=>o.classList.toggle('kbfocus',i===kbIdx)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); kbIdx = Math.max(kbIdx-1, 0); opts.forEach((o,i)=>o.classList.toggle('kbfocus',i===kbIdx)); }
    else if (e.key === 'Enter') { e.preventDefault(); if(kbIdx>=0&&opts[kbIdx]) pick(opts[kbIdx].dataset.val); else if(input.value.trim()) pick(input.value.trim()); dropdown.classList.remove('open'); }
    else if (e.key === 'Escape') dropdown.classList.remove('open');
  });
  return {
    getValue() { return selectedValue || input.value.trim(); },
    setValue(v) { pick(v || ''); },
    reset() { selectedValue=''; input.value=''; dropdown.classList.remove('open'); }
  };
}

function buildPickForm() {
  combos['winner'] = createCombo('combo-winner', 'winner');
  const grid = document.getElementById('place-combos');
  grid.innerHTML = PLACE_LABELS.map((label, i) => `<div class="field"><label for="ci-place${i}">${label} place</label><div id="combo-place-${i}"></div></div>`).join('');
  PLACE_LABELS.forEach((_, i) => { combos[`place${i}`] = createCombo(`combo-place-${i}`, `place${i}`); });
}

function renderPlaceSlot(i) {
  const count = resultSlotCounts[i];
  let rows = '';
  for (let j = 0; j < count; j++) {
    rows += `<div class="tied"><div id="rcombo-place-${i}-${j}"></div>
      ${count > 1 ? `<button type="button" class="btn danger" onclick="removeTiedPlayer(${i},${j})" aria-label="Remove tied player">×</button>` : ''}</div>`;
  }
  return `<div class="field" id="place-slot-${i}"><label for="ci-rplace${i}_0">${PLACE_LABELS[i]} place</label>
    ${rows}<button type="button" class="add-tie" onclick="addTiedPlayer(${i})">Add a tie</button></div>`;
}

function initPlaceSlotCombos(i, vals) {
  for (let j = 0; j < resultSlotCounts[i]; j++) {
    combos[`rplace${i}_${j}`] = createCombo(`rcombo-place-${i}-${j}`, `rplace${i}_${j}`);
    if (vals && vals[j]) combos[`rplace${i}_${j}`].setValue(vals[j]);
  }
}

function getPlaceSlotValues(i) {
  const vals = [];
  for (let j = 0; j < resultSlotCounts[i]; j++) {
    vals.push(combos[`rplace${i}_${j}`]?.getValue() || '');
  }
  return vals;
}

function addTiedPlayer(i) {
  const vals = getPlaceSlotValues(i);
  resultSlotCounts[i]++;
  document.getElementById(`place-slot-${i}`).outerHTML = renderPlaceSlot(i);
  initPlaceSlotCombos(i, vals);
}

function removeTiedPlayer(i, j) {
  const vals = getPlaceSlotValues(i);
  vals.splice(j, 1);
  resultSlotCounts[i]--;
  document.getElementById(`place-slot-${i}`).outerHTML = renderPlaceSlot(i);
  initPlaceSlotCombos(i, vals);
}

function buildResultForm() {
  combos['rwinner'] = createCombo('result-combo-winner', 'rwinner');
  // Set slot counts from existing results (handles legacy string or new array format)
  resultSlotCounts = new Array(11).fill(1);
  if (results && results.places) {
    results.places.forEach((p, i) => {
      if (Array.isArray(p)) resultSlotCounts[i] = Math.max(1, p.length);
    });
  }
  const grid = document.getElementById('result-place-combos');
  grid.innerHTML = PLACE_LABELS.map((_, i) => renderPlaceSlot(i)).join('');
  PLACE_LABELS.forEach((_, i) => {
    const existing = results && results.places ? results.places[i] : null;
    const vals = existing ? (Array.isArray(existing) ? existing : [existing]) : [];
    initPlaceSlotCombos(i, vals);
  });
  if (results) {
    combos['rwinner']?.setValue(results.winner);
    document.getElementById('result-score').value = results.score;
    document.getElementById('result-margin').value = results.margin || '';
    document.getElementById('result-lowround').value = results.lowRound;
  }
}

// ── NAVIGATION ──
function showPanel(name) {
  for (const id of ['picks', 'entries', 'leaderboard', 'admin']) {
    $('panel-' + id).hidden = id !== name;
    $('tab-' + id).setAttribute('aria-selected', id === name);
  }
  if (name === 'picks') loadAll();
  if (name === 'entries') { if (loaded) renderEntries(); loadAll().then(renderEntries); }
  if (name === 'leaderboard') { if (loaded) renderLeaderboard(); loadAll().then(renderLeaderboard); }
  if (name === 'admin') renderAdmin();
}

// ── SUBMIT PICKS ──
async function submitPicks() {
  if (locked) return alert(`The pool is locked — ${GOLF.event} has started and picks are closed.`);
  const name = document.getElementById('pickerName').value.trim();
  if (!name) return alert('Please enter your name.');
  const email = document.getElementById('pickerEmail').value.trim();
  if (!email || !email.includes('@')) return alert('Please enter a valid email address.');
  const winner = combos['winner'].getValue();
  if (!winner) return alert('Please pick a winner.');
  const scoreVal = document.getElementById('pick-score').value;
  if (scoreVal === '') return alert('Please enter a predicted winning score (vs par).');
  const marginVal = document.getElementById('pick-margin').value;
  const margin = parseInt(marginVal);
  if (!marginVal || isNaN(margin) || margin < 1) return alert(`Please enter the predicted winning margin (strokes, e.g. ${GOLF.hints.margin}).`);
  const lowRound = parseInt(document.getElementById('pick-lowround').value);
  if (!document.getElementById('pick-lowround').value || isNaN(lowRound)) return alert(`Please enter the lowest round score (e.g. ${GOLF.hints.lowRound}).`);
  const places = [];
  for (let i = 0; i < 11; i++) {
    const v = combos[`place${i}`].getValue();
    if (!v) return alert(`Please pick ${PLACE_LABELS[i]} place.`);
    places.push(v);
  }
  // Duplicate check
  const allPicks = [{ label: 'Winner', val: winner }, ...places.map((v, i) => ({ label: PLACE_LABELS[i] + ' place', val: v }))];
  const seen = {};
  const dupes = [];
  allPicks.forEach(({ label, val }) => {
    const key = val.toLowerCase();
    if (seen[key]) {
      if (!dupes.find(d => d.player === val)) dupes.push({ player: val, positions: [] });
      dupes.find(d => d.player === val).positions.push(label);
      if (!seen[key].reported) { dupes.find(d => d.player === val).positions.unshift(seen[key].label); seen[key].reported = true; }
    } else { seen[key] = { label }; }
  });
  if (dupes.length) {
    const msg = dupes.map(d => `• ${d.player} picked in: ${d.positions.join(', ')}`).join('\n');
    return alert(`Duplicate players found — each player can only appear once:\n\n${msg}`);
  }

  const entry = { name, email, winner, score: parseInt(scoreVal), margin, lowRound, places, ts: new Date().toLocaleString() };
  const btn = document.getElementById('submitBtn');
  btn.disabled = true;
  btn.textContent = 'Saving…';

  try {
    const res = await api('saveEntry', { entry });
    if (!res.ok) return alert('Error saving picks: ' + (res.error || 'Unknown error')); // keep the form filled in
    await loadAll();
    alert(`${res.updated ? 'Picks updated' : 'Picks submitted'} for ${name}!${res.emailed ? ` We emailed a copy to ${email}.` : ''}`);
    clearForm();
  } catch(e) {
    alert('Error saving picks. Check your connection and try again.');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Submit my picks';
  }
}

function clearForm() {
  document.getElementById('pickerName').value = '';
  document.getElementById('pickerEmail').value = '';
  document.getElementById('pick-score').value = '';
  document.getElementById('pick-margin').value = '';
  document.getElementById('pick-lowround').value = '';
  document.getElementById('lookupName').value = '';
  document.getElementById('lookupMsg').textContent = '';
  ['winner', ...PLACE_LABELS.map((_,i) => `place${i}`)].forEach(k => combos[k]?.reset());
}

function autoPick() {
  const between = ([low, high]) => low + Math.floor(Math.random() * (high - low + 1));
  const pool = [...players].sort(() => Math.random() - 0.5);
  combos['winner'].setValue(pool[0]);
  pool.slice(1, 12).forEach((p, i) => combos[`place${i}`].setValue(p));
  const { score, lowRound, margins } = GOLF.autoPick;
  $('pick-score').value = between(score);
  $('pick-lowround').value = between(lowRound);
  $('pick-margin').value = margins[between([0, margins.length - 1])];
}

async function loadExistingPicks() {
  const name = $('lookupName').value.trim();
  const say = (text, good) => { $('lookupMsg').textContent = text; $('lookupMsg').className = 'message' + (good == null ? '' : good ? ' good' : ' bad'); };
  if (!name) return say('Please enter your name.', false);
  say('Looking up picks…');
  await loadAll();
  const entry = entries.find(e => e.name.toLowerCase() === name.toLowerCase());
  if (!entry) return say(`No entry found for "${name}". Check your spelling.`, false);
  $('pickerName').value = entry.name;
  $('pick-score').value = entry.score;
  $('pick-margin').value = entry.margin || '';
  $('pick-lowround').value = entry.lowRound;
  combos['winner'].setValue(entry.winner);
  entry.places.forEach((p, i) => combos[`place${i}`].setValue(p));
  say(`Picks loaded for ${entry.name}. Enter the same email as before, make your changes and submit.`, true);
  $('pickerName').scrollIntoView({ behavior: 'smooth', block: 'center' });
}

// ── ENTRIES TABLE ──
function renderEntries() {
  const scored = results != null;
  $('entriesEmpty').textContent = loaded ? 'No entries yet.' : LOAD_FAILED;
  $('entriesEmpty').hidden = entries.length > 0;
  $('entriesTable').hidden = !entries.length;
  $('entriesKey').hidden = !entries.length || !scored;

  const cols = ['Name', ...(scored ? ['Points'] : []), 'Winner', 'Score', 'Low round', 'Margin', ...PLACE_LABELS];
  $('entriesHead').innerHTML = `<tr>${cols.map((c, i) => `<th${i ? '' : ' class="name"'}>${c}</th>`).join('')}</tr>`;
  const cell = (text, cls) => `<td class="${scored ? cls : ''}">${text}</td>`;
  $('entriesBody').innerHTML = entries.map(e => {
    const inTop12 = p => scored && (p === results.winner || placesIncludesAny(results.places, p));
    return `<tr><td class="name">${esc(e.name)}</td>${scored ? `<td class="total">${calcScore(e)}</td>` : ''}`
      + cell(esc(e.winner), scored && e.winner === results.winner ? 'right' : inTop12(e.winner) ? 'part' : 'wrong')
      + cell(fmtScore(e.score), scored && e.score === results.score ? 'right' : 'wrong')
      + cell(e.lowRound, scored && e.lowRound === results.lowRound ? 'right' : 'wrong')
      + `<td>${e.margin != null ? e.margin : '–'}</td>`
      + (e.places || []).map((p, i) => cell(esc(p), scored && placeIncludes(results.places?.[i], p) ? 'right' : inTop12(p) ? 'part' : 'wrong')).join('')
      + '</tr>';
  }).join('');
}

// ── LEADERBOARD ──
function renderLeaderboard() {
  const lb = $('leaderboard');
  if (!entries.length) { lb.innerHTML = `<p class="muted">${loaded ? 'No entries yet.' : LOAD_FAILED}</p>`; return; }

  const paidCount = entries.filter(e => e.paid).length;
  const pot = paidCount * 10;
  const prizes = [Math.floor(pot*0.7), Math.floor(pot*0.2), Math.floor(pot*0.1)];
  const figures = `<dl class="figures">${[['Prize pool', pot], ['1st', prizes[0]], ['2nd', prizes[1]], ['3rd', prizes[2]]]
    .map(([name, amount]) => `<div><dt>${name}</dt><dd>$${amount}</dd></div>`).join('')}</dl>`;
  const unpaidTitle = `<h3 class="unpaid">Not paid yet <small>$${(entries.length - paidCount) * 10} still to come</small></h3>`;
  const row = (rank, name, detail, prize, points) => `<div class="row${rank === 1 && results ? ' first' : ''}">
    <div class="rank">${rank}</div><div class="who"><b>${esc(name)}</b><span>${detail}</span></div>
    ${prize ? `<div class="prize">$${prize}</div>` : ''}${points == null ? '' : `<div class="points">${points} <small>pts</small></div>`}</div>`;

  if (!results) {
    const plain = list => list.map(e => row('–', e.name, `Submitted ${esc(e.ts)}`)).join('');
    const unpaid = entries.filter(e => !e.paid);
    lb.innerHTML = `${figures}<p class="notice">Results are not in yet. Scores appear here once the organiser enters them.</p>`
      + plain(entries.filter(e => e.paid)) + (unpaid.length ? unpaidTitle + plain(unpaid) : '');
    return;
  }

  const scored = entries.map(e => ({
    name: e.name,
    paid: e.paid || false,
    total: calcScore(e),
    w: e.winner===results.winner ? 5 : (placesIncludesAny(results.places, e.winner) ? 1 : 0),
    s: e.score===results.score ? 3 : 0,
    r: e.lowRound===results.lowRound ? 2 : 0,
    p: (e.places||[]).reduce((acc, pick, i) => {
      if (results.places && placeIncludes(results.places[i], pick)) return acc + 2;
      if (pick === results.winner || placesIncludesAny(results.places, pick)) return acc + 1;
      return acc;
    }, 0),
    marginDiff: results.margin != null && e.margin != null ? Math.abs(e.margin - results.margin) : 999
  })).sort((a,b) => b.total !== a.total ? b.total - a.total : a.marginDiff - b.marginDiff);
  const paidScored = scored.filter(s => s.paid);
  const unpaidScored = scored.filter(s => !s.paid);

  // Assign ranks and, where the pool's rules say so, split prizes across tied entries
  const rankedPaid = [];
  for (let pos = 0; pos < paidScored.length;) {
    let end = pos + 1;
    while (GOLF.splitTies && end < paidScored.length &&
           paidScored[end].total === paidScored[pos].total &&
           paidScored[end].marginDiff === paidScored[pos].marginDiff) end++;
    let share = 0;
    for (let k = pos; k < end; k++) share += (prizes[k] || 0);
    const prize = Math.round(share / (end - pos));
    for (let k = pos; k < end; k++) rankedPaid.push({ ...paidScored[k], rank: pos + 1, prize });
    pos = end;
  }

  const detail = s => `Winner ${s.w} · Score ${s.s} · Low round ${s.r} · Positions ${s.p}`
    + (results.margin != null && s.marginDiff !== 999 ? ` · Margin off by ${s.marginDiff}` : '');
  lb.innerHTML = figures + rankedPaid.map(s => row(s.rank, s.name, detail(s), s.prize, s.total)).join('')
    + (unpaidScored.length ? unpaidTitle + unpaidScored.map(s => row('–', s.name, detail(s), 0, s.total)).join('') : '');
}

// ── ADMIN ──
function renderAdmin() {
  renderLockStatus();
  renderPlayerChips();
  buildResultForm();
  renderAdminEntries();
}

async function toggleLock() {
  try { await api('setLocked', { locked: !locked }); } catch(e) { console.error(e); }
  await loadAll();
}

function renderLockStatus() {
  $('lockIndicator').textContent = locked ? 'The pool is locked.' : 'The pool is open for picks.';
  $('lockIndicator').className = 'message ' + (locked ? 'bad' : 'good');
  $('lockBtn').textContent = locked ? 'Unlock pool' : 'Lock pool';
  $('lockBtn').className = locked ? 'btn' : 'btn danger';
}

function applyLockToForm() {
  $('lockNotice').hidden = !locked;
  $('pickFormBody').hidden = locked;
}

function renderPlayerChips() {
  $('playerChips').innerHTML = players.map((p,i) =>
    `<span>${esc(p)}<button onclick="removePlayer(${i})" aria-label="Remove ${esc(p)}">×</button></span>`
  ).join('');
}

async function addPlayer() {
  const inp = document.getElementById('newPlayerInput');
  const v = inp.value.trim();
  inp.value = '';
  if (!v || players.includes(v)) return;
  await savePlayers([...players, v].sort());
}

async function removePlayer(i) {
  await savePlayers(players.filter((_, n) => n !== i));
}

async function resetPlayers() {
  if (!confirm('Reset to the default field?')) return;
  await savePlayers([...DEFAULT_PLAYERS]);
}

async function savePlayers(list) {
  try { await api('setPlayers', { players: list }); players = list; } catch(e) { console.error(e); }
  renderPlayerChips();
}

async function saveResults() {
  const winner = combos['rwinner'].getValue();
  const scoreVal = document.getElementById('result-score').value;
  const lowRoundVal = document.getElementById('result-lowround').value;
  const lowRound = parseInt(lowRoundVal);
  const marginVal = document.getElementById('result-margin').value;
  const margin = parseInt(marginVal);
  if (!winner || scoreVal==='' || !marginVal || isNaN(margin) || !lowRoundVal || isNaN(lowRound)) return alert('Please fill in Winner, Score, Margin, and Lowest Round.');
  const places = [];
  for (let i=0; i<11; i++) {
    const vals = getPlaceSlotValues(i).filter(v => v);
    if (!vals.length) return alert(`Please enter ${PLACE_LABELS[i]} place result.`);
    places.push(vals); // always store as array (supports ties)
  }
  const saved = { winner, score: parseInt(scoreVal), margin, lowRound, places };
  try { await api('setResults', { results: saved }); } catch(e) { return; }
  results = saved;
  alert('Results saved! Leaderboard updated.');
}

async function clearResults() {
  if (!confirm('Clear all results? Leaderboard will go blank.')) return;
  try { await api('setResults', { results: null }); } catch(e) { return; }
  results = null;
  buildResultForm(); // rebuilds clean since results is now null
}

function renderAdminEntries() {
  $('adminEntriesTable').hidden = !entries.length;
  $('adminEntriesEmpty').hidden = entries.length > 0;
  $('adminEntriesBody').innerHTML = entries.map((e, i) => `<tr>
    <td class="name">${esc(e.name)}</td><td>${esc(e.email)}</td><td class="muted">${esc(e.ts)}</td>
    <td><label><input type="checkbox" ${e.paid ? 'checked' : ''} onchange="togglePaid(${i}, this.checked)">Paid</label></td>
    <td><button class="btn danger" onclick="removeEntry(${i})">Remove</button></td></tr>`).join('');
}

async function togglePaid(i, paid) {
  try { await api('setPaid', { name: entries[i].name, paid }); entries[i].paid = paid; } catch(e) { console.error(e); }
  renderAdminEntries();
}

async function removeEntry(i) {
  const name = entries[i].name;
  if (!confirm(`Remove entry for "${name}"?`)) return;
  try { await api('deleteEntry', { name }); await loadAll(); } catch(e) { console.error(e); }
  renderAdminEntries();
}

async function clearAllEntries() {
  if (!confirm('Delete ALL entries? This cannot be undone.')) return;
  try { await api('clearEntries'); await loadAll(); } catch(e) { console.error(e); }
  renderAdminEntries();
}

// ── SCORING & UTILS ──
// A finishing position holds one name or, when players tied, a list of names.
function placeIncludes(slot, player) {
  if (!slot || !player) return false;
  return Array.isArray(slot) ? slot.includes(player) : slot === player;
}

function placesIncludesAny(places, player) {
  return (places||[]).some(slot => placeIncludes(slot, player));
}

function calcScore(e) {
  if (!results) return 0;
  let pts = 0;
  if (e.winner === results.winner) pts += 5;
  else if (placesIncludesAny(results.places, e.winner)) pts += 1;
  if (e.score === results.score) pts += 3;
  if (e.lowRound === results.lowRound) pts += 2;
  (e.places||[]).forEach((pick, i) => {
    if (results.places && placeIncludes(results.places[i], pick)) pts += 2;
    else if (pick === results.winner || placesIncludesAny(results.places, pick)) pts += 1;
  });
  return pts;
}

function fmtScore(n) { return n > 0 ? '+'+n : String(n); }

function esc(s) { return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }

function exportCSV() {
  if (!entries.length) return alert('No entries to export.');
  const h = ['Name','Email','Winner','Score','Margin','Low Round',...PLACE_LABELS,'Submitted'];
  if (results) h.push('Total Points');
  let csv = h.join(',') + '\n';
  entries.forEach(e => {
    const r = [`"${e.name}"`,`"${e.email||''}"`,`"${e.winner}"`,e.score,e.margin||'',e.lowRound,...(e.places||[]).map(p=>`"${p}"`),`"${e.ts||''}"`];
    if (results) r.push(calcScore(e));
    csv += r.join(',') + '\n';
  });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv],{type:'text/csv'}));
  a.download = GOLF.csv;
  a.click();
}

// ── ADMIN GATE ──
async function unlockAdmin() {
  adminUnlocked = true;
  await loadAll(); // now includes email addresses
  drawPoolEmail($('poolEmail'), GOLF.pool);
}
async function requestAdmin() {
  if (!adminUnlocked && await adminSignedIn()) await unlockAdmin();
  if (adminUnlocked) return showPanel('admin');
  $('adminPwInput').value = $('adminPwError').textContent = '';
  $('adminModal').showModal();
}
$('adminForm').onsubmit = async event => {
  event.preventDefault();
  const error = await adminSignIn($('adminPwInput').value);
  $('adminPwInput').value = '';
  $('adminPwError').textContent = error;
  if (error) return $('adminPwInput').focus();
  await unlockAdmin();
  $('adminModal').close();
  showPanel('admin');
};
$('adminCancelBtn').onclick = () => $('adminModal').close();

// ── INIT ──
for (const id of ['picks', 'entries', 'leaderboard']) $('tab-' + id).onclick = () => showPanel(id);
$('tab-admin').onclick = requestAdmin;
buildPickForm();

{
  const now = new Date(), start = new Date(GOLF.starts), over = now > new Date(GOLF.ends);
  const days = Math.ceil((start - now) / (1000 * 60 * 60 * 24));
  $('status').textContent = over ? 'Tournament complete'
    : now < start ? `${days} ${days === 1 ? 'day' : 'days'} to go`
    : `Day ${Math.floor((now - start) / (1000 * 60 * 60 * 24)) + 1} of ${GOLF.event.replace(/^The (?!Open)/, 'the ')}`;
  $('tab-picks').hidden = over;
  showPanel(over ? 'leaderboard' : 'picks');
  if (new URLSearchParams(window.location.search).has('admin')) {
    $('tab-admin').hidden = false;
    requestAdmin();
  }
}
