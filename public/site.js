// Shared by every page: the top bar and the event pictures.
// An event's colour is set in theme.css with the same id.
const EVENTS = [
  { id: 'masters', name: 'Masters', page: 'masters.html', sport: 'golf' },
  { id: 'pga-championship', name: 'PGA Championship', page: 'pga-championship.html', sport: 'golf' },
  { id: 'us-open', name: 'US Open', page: 'us-open.html', sport: 'golf' },
  { id: 'the-open', name: 'The Open', page: 'the-open.html', sport: 'golf' },
  { id: 'world-cup', name: 'World Cup', page: 'world-cup.html', sport: 'soccer' },
  { id: 'nfl-playoffs', name: 'NFL Playoffs', page: 'nfl-playoffs.html', sport: 'football' },
];
// Pool slugs start with the event id, such as masters-2026.
const eventOf = slug => EVENTS.find(e => slug.startsWith(e.id)) || { id: '', sport: 'golf' };

let clipCount = 0;
// A ball in a 100 × 100 box, lit from the top left.
function ballSvg(sport) {
  const point = (x, y, r, degrees) => [x + r * Math.cos(degrees * Math.PI / 180), y + r * Math.sin(degrees * Math.PI / 180)];
  if (sport === 'football') {
    return `<g transform="rotate(-32 50 50)"><path d="M-6 50C14 10 86 10 106 50C86 90 14 90 -6 50Z" fill="#c08064"/>
      <path d="M-6 50C22 66 78 66 106 50C86 90 14 90 -6 50Z" fill="#a56a51"/>
      <path d="M13 30.5Q21 50 13 69.5L21 74Q30 50 21 26ZM87 30.5Q79 50 87 69.5L79 74Q70 50 79 26Z" fill="#fff"/>
      <path d="M34 42H66M39 36.5V47.5M46 36V48M54 36V48M61 36.5V47.5" stroke="#fff" stroke-width="3" stroke-linecap="round" fill="none"/></g>`;
  }
  let marks = '';
  if (sport === 'golf') {
    for (let row = -4; row <= 4; row++) for (let col = -4; col <= 4; col++) {
      const x = col * 12 + (row % 2 ? 6 : 0), y = row * 10.5;
      if (Math.hypot(x, y) < 44) marks += `<circle cx="${50 + x}" cy="${50 + y}" r="3.3"/>`;
    }
    marks = `<g fill="#dfe2ec">${marks}</g>`;
  } else {
    const pentagon = (x, y, r, turn) => [0, 1, 2, 3, 4].map(k => point(x, y, r, turn + 72 * k));
    const middle = pentagon(50, 50, 16, -90);
    const outer = middle.map((_, k) => pentagon(...point(50, 50, 47, -90 + 72 * k), 17, 90 + 72 * k));
    const seams = middle.map((p, k) => [p, outer[k][0]]).concat(outer.map((p, k) => [p[4], outer[(k + 1) % 5][1]]));
    const id = `ball${clipCount++}`;
    marks = `<clipPath id="${id}"><circle cx="50" cy="50" r="50"/></clipPath><g clip-path="url(#${id})" fill="#3d4458" stroke="#3d4458" stroke-width="2">
      ${[middle, ...outer].map(p => `<polygon points="${p.join(' ')}"/>`).join('')}<path d="${seams.map(([a, b]) => `M${a}L${b}`).join('')}"/></g>`;
  }
  return `<circle cx="50" cy="50" r="50" fill="#fff"/>${marks}<path d="M78.7 9A50 50 0 1 1 9 78.7A62 62 0 0 0 78.7 9Z" fill="#3d4458" opacity="0.12"/>`;
}

const badge = sport => `<svg viewBox="-30 -30 160 160" aria-hidden="true"><circle cx="50" cy="50" r="80" fill="var(--accent)"/>${ballSvg(sport)}</svg>`;

function heroArt(sport) {
  let net = '';
  for (let x = 105; x < 500; x += 28) net += `M${x} 70V330`;
  for (let y = 98; y < 330; y += 28) net += `M80 ${y}H500`;
  const behind = {
    golf: `<path d="M428 312V24" stroke="var(--art-line)" stroke-width="6" stroke-linecap="round"/><path d="M425 28L318 62L425 100Z" fill="#fff"/><path d="M425 64L318 62L425 100Z" fill="#3d4458" opacity="0.16"/>`,
    soccer: `<path d="${net}" stroke="var(--art-line)" stroke-width="1.5" opacity="0.5"/><path d="M80 345V70H500V345" stroke="var(--art-line)" stroke-width="8" stroke-linejoin="round" fill="none"/>`,
    football: `<path d="M400 340V196M312 14V196H488V14" stroke="var(--art-line)" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`,
  }[sport];
  const hole = sport === 'golf' ? '<ellipse cx="428" cy="314" rx="30" ry="7" fill="#3d4458"/>' : '';
  return `<svg viewBox="0 0 520 390" aria-hidden="true">${sport === 'golf' ? '' : behind}
    <ellipse cx="300" cy="560" rx="620" ry="270" fill="var(--accent)"/>${sport === 'golf' ? hole + behind : ''}
    <ellipse cx="${sport === 'football' ? 176 : 212}" cy="316" rx="${sport === 'football' ? 92 : 118}" ry="17" fill="#3d4458" opacity="0.16"/>
    <svg x="62" y="${sport === 'football' ? 98 : 78}" width="236" height="236" viewBox="0 0 100 100" overflow="visible">${ballSvg(sport)}</svg></svg>`;
}

{
  const here = document.body.dataset.event;
  document.getElementById('siteNav').innerHTML = `<div class="wrap"><a class="brand" href="index.html">FriendlyBets</a>
    <div class="pools">${EVENTS.map(e => `<a href="${e.page}"${e.id === here ? ' aria-current="page"' : ''}>${e.name}</a>`).join('')}</div>
    <a href="${here ? '?admin' : 'users.html'}"${document.body.classList.contains('users') ? ' aria-current="page"' : ''}>Admin</a></div>`;
  const pools = document.querySelector('.pools'), current = pools.querySelector('[aria-current]');
  if (current) pools.scrollLeft = current.offsetLeft - pools.offsetLeft - 20;
  if (here) document.getElementById('art').innerHTML = heroArt(eventOf(here).sport);
}
