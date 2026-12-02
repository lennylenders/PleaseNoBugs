/**
 * The Apps page: every app whose server reports, read from the collector's
 * public list (`GET /telemetry/apps`, see packages/server/src/telemetry.ts)
 * in the visitor's browser, so the numbers are today's.
 *
 * The collector already ranks them: share of bugs fixed, then how many, apps
 * without bugs at the end. This draws the totals, the top three on a podium
 * and the whole ranking. Names come from other people's servers, so they only
 * ever go in as text, and a link only as an https address that opens apart.
 */

const root = document.querySelector('[data-apps]');
if (root) void start(root);

async function start(root) {
  const state = root.querySelector('[data-state]');
  let apps;
  try {
    const res = await fetch(root.dataset.apps, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) throw new Error(String(res.status));
    apps = (await res.json()).apps;
    if (!Array.isArray(apps)) throw new Error('no list');
  } catch {
    state.textContent = 'The list could not be loaded just now. Try again in a minute.';
    return;
  }
  totals(root, apps);
  if (!apps.length) {
    state.textContent = 'No app has reported yet.';
    return;
  }
  state.hidden = true;
  root.querySelector('[data-podium]').append(...apps.slice(0, 3).map(podiumPlace));
  root.querySelector('[data-rows]').append(...apps.map(row));
  root.querySelector('[data-count]').textContent = `${apps.length} ${apps.length === 1 ? 'app' : 'apps'} · sorted by share fixed`;
  root.querySelector('[data-ranked]').hidden = false;
}

function totals(root, apps) {
  const bugs = sum(apps, 'bugs');
  const fixed = sum(apps, 'bugsDone');
  const set = (k, v) => (root.querySelector(`[data-total="${k}"]`).textContent = v);
  set('apps', String(apps.length));
  set('fixed', String(fixed));
  set('open', String(bugs - fixed));
  set('share', bugs ? pct(fixed / bugs) : '–');
}

/** Rounded, but 100% only when every bug is fixed: 199 of 200 reads 99%. */
function pct(share) {
  return `${share >= 1 ? 100 : Math.min(99, Math.round(share * 100))}%`;
}

function sum(apps, key) {
  return apps.reduce((n, a) => n + (Number(a[key]) || 0), 0);
}

// ---- Pieces --------------------------------------------------------------

const SVG = 'http://www.w3.org/2000/svg';

function el(tag, className, text) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}

function icon(className, viewBox, inner, attrs = {}) {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('class', className);
  svg.setAttribute('viewBox', viewBox);
  svg.setAttribute('aria-hidden', 'true');
  for (const [k, v] of Object.entries(attrs)) svg.setAttribute(k, v);
  svg.innerHTML = inner;
  return svg;
}

const star = () => icon('star', '0 0 24 24', '<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9L12 3.5z"/>', { fill: 'currentColor' });
const out = () =>
  icon('out', '0 0 24 24', '<path d="M7 17L17 7M7 7h10v10"/>', {
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': '2.25',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
  });

/** The first letter of the name: the telemetry sends no logo. */
function mono(name, large) {
  const m = el('span', large ? 'mono mono--l' : 'mono', [...name.trim()][0]?.toUpperCase() ?? '?');
  m.setAttribute('aria-hidden', 'true');
  return m;
}

/** An https address only; anything else is shown as no link. */
function safeUrl(url) {
  if (typeof url !== 'string') return null;
  try {
    const u = new URL(url);
    return u.protocol === 'https:' ? u.href : null;
  } catch {
    return null;
  }
}

/** The name, as a link to the app when its maker set one. */
function name(app) {
  const label = el('span', '', app.name);
  const url = safeUrl(app.url);
  if (!url) return label;
  const a = el('a');
  a.href = url;
  a.target = '_blank';
  a.rel = 'nofollow ugc noopener';
  a.title = `Open ${app.name}`;
  a.append(label, out());
  return a;
}

/** ★ 4.6 (31), or a dash: no reviews yet, or a server older than 0.6. */
function stars(app, className) {
  const s = el('span', className);
  if (typeof app.stars !== 'number') {
    s.append(el('span', 'none', '–'));
    s.title = app.reviews === null ? 'Stars come with version 0.6' : 'No reviews yet';
    return s;
  }
  s.append(star(), el('span', '', app.stars.toFixed(1)), el('small', '', `(${app.reviews})`));
  return s;
}

function podiumPlace(app, i) {
  const li = el('li');
  li.setAttribute('aria-label', `Place ${i + 1}: ${app.name}`);
  if (i === 0) {
    const crown = el('span', 'tile tile--crown');
    crown.setAttribute('aria-hidden', 'true');
    crown.append(
      icon('', '0 0 24 24', '<path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 9H5Z" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><rect x="5" y="19" width="14" height="2.5" rx="1.25"/>', { fill: 'currentColor' }),
    );
    li.append(crown);
  }
  const card = el('div', 'podium__card');
  const title = el('div', 'podium__name');
  title.append(name(app));
  card.append(mono(app.name, true), title);
  if (app.share === null) {
    card.append(el('div', 'podium__pct none', '–'), el('div', 'podium__of', 'No bugs yet'));
  } else {
    card.append(el('div', 'podium__pct', pct(app.share)), el('div', 'podium__of', `${app.bugsDone} of ${app.bugs} ${app.bugs === 1 ? 'bug' : 'bugs'} fixed`));
  }
  card.append(stars(app, 'podium__stars'));
  const step = el('div', 'podium__step', String(i + 1));
  step.setAttribute('aria-hidden', 'true');
  li.append(card, step);
  return li;
}

function row(app, i) {
  const li = el('li', 'rank');
  const place = el('span', 'rank__place', String(i + 1));
  const who = el('span', 'rank__app');
  who.append(mono(app.name), name(app));

  const meta = el('span', 'rank__meta');
  const count = (cls, n, word) => {
    const c = el('span', cls);
    c.append(el('i', `dot dot--${word === 'open' ? 'open' : 'fixed'}`), el('span', '', String(n)), el('span', 'rank__word', word));
    return c;
  };
  meta.append(count('rank__open', app.open, 'open'), count('rank__fixed', app.bugsDone, 'fixed'), stars(app, 'rank__stars'));

  const share = el('span', 'rank__share');
  if (app.share === null) {
    share.append(el('span', 'none', 'No bugs yet'));
  } else {
    const bar = el('span', 'bar');
    const fill = el('i');
    fill.style.width = `${Math.round(app.share * 100)}%`;
    bar.append(fill);
    share.append(el('b', '', pct(app.share)), bar);
  }
  li.append(place, who, meta, share);
  return li;
}
