/**
 * The Apps page: apps built on Nimiq that use PleaseNoBugs, for people to
 * try. Read from the collector's public list (`GET /telemetry/apps`, see
 * packages/server/src/telemetry.ts) in the visitor's browser, so it is
 * today's.
 *
 * Each app on a card: its screenshot (or its logo where its maker chose
 * none), its name and address, one line about it, its stars and its newest
 * review, and a button to try it. Apps with 3 reviews or more stand under
 * "Best rated", most stars first; the others under "New here", the newest
 * first. A tap on the review opens all of them: a panel on the right, a
 * sheet from the bottom on a phone. Figma: the widget file, page "Website",
 * section "Apps showcase", variant B.
 *
 * Everything on a card comes from other people's servers, so text only ever
 * goes in as text, a link only as an https address that opens apart, and a
 * picture only from the collector, never from the app's own site.
 */

/**
 * Apps the page leaves out, by name. Shitti was the makers' own first app;
 * it stopped, but its board still runs on the collector and reports.
 */
const HIDDEN = new Set(['shitti']);

/** From how many reviews an app is ranked by its stars (`RANKED_FROM` on the collector). */
export const RANKED_FROM = 3;

/** How many reviews the panel shows at first, and adds per tap on "Show more". */
const PAGE = 10;

// Guarded so a test can import the helpers without a page.
const root = typeof document === 'undefined' ? null : document.querySelector('[data-apps]');
if (root) void start(root);

async function start(root) {
  const collector = root.dataset.apps;
  const state = root.querySelector('[data-state]');
  let apps;
  try {
    const res = await fetch(`${collector}/telemetry/apps`, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) throw new Error(String(res.status));
    apps = (await res.json()).apps;
    if (!Array.isArray(apps)) throw new Error('no list');
  } catch {
    state.textContent = 'The apps could not be loaded just now. Try again in a minute.';
    return;
  }
  state.hidden = true;
  const { rated, fresh } = tidy(apps);
  if (!rated.length && !fresh.length) {
    root.querySelector('[data-group="empty"]').hidden = false;
    // The empty box says what the band at the end would.
    document.querySelector('[data-cta]').hidden = true;
    return;
  }
  const panel = reviewsPanel(document.querySelector('[data-reviews]'), collector);
  for (const [name, list] of [['rated', rated], ['fresh', fresh]]) {
    if (!list.length) continue;
    const group = root.querySelector(`[data-group="${name}"]`);
    group.querySelector('[data-cards]').append(...list.map((app) => card(app, collector, panel.open)));
    group.hidden = false;
  }
  root.querySelector('[data-note]').hidden = false;
}

/**
 * The list as the page shows it, in two: `rated`, the apps with
 * {@link RANKED_FROM} reviews or more, most stars first (then more reviews,
 * then by name); and `fresh`, the others, the newest first.
 *
 * A server that does not keep its database comes back as a new installation
 * after every restart, so one app can be on the list several times under the
 * same name: only its latest report counts. An app without an https link is
 * not shown: the page is for trying apps.
 */
export function tidy(apps) {
  const latest = new Map();
  for (const a of apps) {
    if (!a || typeof a.name !== 'string' || !safeUrl(a.url)) continue;
    const key = a.name.trim().toLowerCase();
    if (!key || HIDDEN.has(key)) continue;
    const had = latest.get(key);
    if (!had || (Number(a.seen) || 0) > (Number(had.seen) || 0)) latest.set(key, a);
  }
  const all = [...latest.values()];
  const isRated = (a) => (Number(a.reviews) || 0) >= RANKED_FROM && typeof a.stars === 'number';
  const byName = (a, b) => a.name.localeCompare(b.name, 'en');
  return {
    rated: all.filter(isRated).sort((a, b) => b.stars - a.stars || b.reviews - a.reviews || byName(a, b)),
    fresh: all.filter((a) => !isRated(a)).sort((a, b) => (Number(b.firstSeen) || 0) - (Number(a.firstSeen) || 0) || byName(a, b)),
  };
}

// ---- Words ---------------------------------------------------------------

const UNITS = [
  ['year', 365 * 86_400_000],
  ['month', 30 * 86_400_000],
  ['week', 7 * 86_400_000],
  ['day', 86_400_000],
  ['hour', 3_600_000],
  ['minute', 60_000],
];
const RELATIVE = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

/** "2 days ago", "yesterday", "5 hours ago", "just now". */
export function ago(at, now = Date.now()) {
  const ms = Math.max(0, now - at);
  for (const [unit, size] of UNITS) {
    if (ms >= size) return RELATIVE.format(-Math.floor(ms / size), unit);
  }
  return 'just now';
}

/** "1 review", "31 reviews". */
export function reviewCount(n) {
  return `${n} ${n === 1 ? 'review' : 'reviews'}`;
}

/** What the card's review offers to open: none for one review, which the card already shows. */
export function readAll(n) {
  if (n < 2) return null;
  return n === 2 ? 'Read both reviews →' : `Read all ${n} reviews →`;
}

/** coffeetab.app: the address without https:// and www. */
export function address(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

/** How many reviews gave each number of stars, 5 down to 1. */
export function perStar(reviews) {
  const counts = [0, 0, 0, 0, 0];
  for (const r of reviews) if (r.rating >= 1 && r.rating <= 5) counts[5 - r.rating]++;
  return counts;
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

/** A picture on the collector, by the path its list gives; nothing else. */
function picture(collector, path) {
  return typeof path === 'string' && path.startsWith('/telemetry/apps/') ? `${collector}${path}` : null;
}

// ---- Pieces --------------------------------------------------------------

const SVG = 'http://www.w3.org/2000/svg';

function el(tag, className, text) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}

function svg(className, inner, attrs = {}) {
  const s = document.createElementNS(SVG, 'svg');
  s.setAttribute('class', className);
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('aria-hidden', 'true');
  for (const [k, v] of Object.entries(attrs)) s.setAttribute(k, v);
  s.innerHTML = inner;
  return s;
}

const STAR = '<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9L12 3.5z"/>';
const out = () =>
  svg('sc-out', '<path d="M7 17L17 7M7 7h10v10"/>', {
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': '2.25',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
  });

/** Five stars, as many lit as the rating rounds to; read out as "4.8 out of 5 stars". */
function stars(rating, into = el('span', 'sc-stars')) {
  into.replaceChildren();
  into.setAttribute('role', 'img');
  into.setAttribute('aria-label', `${rating} out of 5 stars`);
  const lit = Math.round(rating);
  for (let i = 1; i <= 5; i++) into.append(svg(i <= lit ? 'on' : '', STAR, { fill: 'currentColor' }));
  return into;
}

/** The colours a first letter stands on when its app names none: the site's own. */
const COLOURS = ['#8b5cf6', '#21bca5', '#e9a00b', '#e5484d'];

function colourOf(app) {
  if (typeof app.color === 'string' && /^#[0-9a-f]{6}$/i.test(app.color)) return app.color;
  let n = 0;
  for (const ch of app.name) n = (n * 31 + ch.codePointAt(0)) >>> 0;
  return COLOURS[n % COLOURS.length];
}

/** Dark words on a light colour, white on a dark one. */
function inkOn(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.6 ? '#111111' : '#ffffff';
}

/** The app's logo, or its first letter on its colour. */
function logo(app, collector, into = el('span', 'sc-logo')) {
  into.replaceChildren();
  into.classList.remove('sc-logo--letter');
  const src = picture(collector, app.logo);
  if (src) {
    const img = el('img');
    img.src = src;
    img.alt = '';
    img.loading = 'lazy';
    img.decoding = 'async';
    into.style.removeProperty('color');
    into.append(img);
  } else {
    const colour = colourOf(app);
    into.classList.add('sc-logo--letter');
    into.style.setProperty('--app', colour);
    into.style.color = inkOn(colour);
    into.textContent = [...app.name.trim()][0]?.toUpperCase() ?? '?';
  }
  into.setAttribute('aria-hidden', 'true');
  return into;
}

function tryLink(app, label, className) {
  const a = el('a', className);
  a.href = safeUrl(app.url);
  a.target = '_blank';
  a.rel = 'nofollow ugc noopener';
  a.append(el('span', '', label), out());
  return a;
}

function card(app, collector, openReviews) {
  const li = el('li', 'sc-card');
  li.style.setProperty('--app', colourOf(app));

  // The screenshot, or the logo big on the app's colour: a way in too.
  const shot = el('a', 'sc-card__shot');
  shot.href = safeUrl(app.url);
  shot.target = '_blank';
  shot.rel = 'nofollow ugc noopener';
  shot.tabIndex = -1;
  shot.setAttribute('aria-hidden', 'true');
  const src = picture(collector, app.image);
  if (src) {
    const img = el('img');
    img.src = src;
    img.alt = '';
    img.loading = 'lazy';
    img.decoding = 'async';
    shot.append(img);
  } else {
    shot.classList.add('sc-card__shot--logo');
    shot.append(logo(app, collector, el('span', 'sc-logo sc-logo--big')));
  }

  const info = el('div', 'sc-card__info');
  const head = el('div', 'sc-card__head');
  const names = el('div', 'sc-card__names');
  names.append(el('h3', '', app.name), el('span', '', address(app.url)));
  head.append(logo(app, collector), names);
  info.append(head);
  if (typeof app.about === 'string' && app.about) info.append(el('p', 'sc-card__about', app.about));

  const rating = el('p', 'sc-card__rating');
  if (typeof app.stars === 'number' && app.reviews > 0) {
    rating.append(stars(app.stars), el('b', '', app.stars.toFixed(1)), el('span', '', `· ${reviewCount(app.reviews)}`));
  } else {
    rating.append(el('span', '', 'No reviews yet'));
  }
  info.append(rating);

  const newest = app.newest;
  if (newest && typeof newest.text === 'string') {
    const box = el('figure', 'sc-review');
    box.append(el('blockquote', '', `“${newest.text}”`), el('figcaption', '', `Newest review · ${ago(newest.at)}`));
    const more = app.words ? readAll(app.reviews) : null;
    if (more) {
      const btn = el('button', 'sc-review__more', more);
      btn.type = 'button';
      btn.setAttribute('aria-haspopup', 'dialog');
      btn.addEventListener('click', () => openReviews(app, btn));
      box.append(btn);
    }
    info.append(box);
  }

  info.append(tryLink(app, 'Try it', 'btn sc-card__try'));
  li.append(shot, info);
  return li;
}

// ---- One app's reviews -----------------------------------------------------

function reviewsPanel(dialog, collector) {
  const $ = (sel) => dialog.querySelector(sel);
  const list = $('[data-list]');
  const more = $('[data-more]');
  const state = $('[data-review-state]');
  let shown = [];
  let count = 0;
  let asked = 0;

  const close = () => dialog.close();
  $('[data-close]').addEventListener('click', close);
  // A tap on the dim page around it closes it, as a tap outside any sheet does.
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) close();
  });
  dialog.addEventListener('close', () => document.documentElement.classList.remove('has-sheet'));
  more.querySelector('button').addEventListener('click', () => showMore());

  function showMore() {
    const next = shown.slice(count, count + PAGE);
    list.append(...next.map(item));
    count += next.length;
    more.hidden = count >= shown.length;
  }

  function item(r) {
    const li = el('li', 'reviews__item');
    const top = el('div', 'reviews__top');
    top.append(stars(r.rating, el('span', 'sc-stars sc-stars--small')), el('span', '', ago(r.at)));
    li.append(top, el('p', '', r.text));
    return li;
  }

  function bars(reviews) {
    const counts = perStar(reviews);
    const most = Math.max(1, ...counts);
    $('[data-bars]').replaceChildren(
      ...counts.map((n, i) => {
        const li = el('li');
        li.setAttribute('aria-label', `${5 - i} stars: ${n}`);
        const track = el('span', 'reviews__track');
        const fill = el('i');
        fill.style.width = `${(n / most) * 100}%`;
        track.append(fill);
        li.append(el('span', '', String(5 - i)), track, el('span', '', String(n)));
        return li;
      }),
    );
  }

  async function open(app) {
    const ask = ++asked;
    logo(app, collector, $('[data-logo]'));
    $('[data-name]').textContent = app.name;
    $('[data-address]').textContent = address(app.url);
    $('[data-avg]').textContent = app.stars.toFixed(1);
    stars(app.stars, $('[data-avg-stars]'));
    $('[data-count]').textContent = reviewCount(app.reviews);
    $('[data-where]').textContent = `These reviews come from ${app.name}’s own board. To write one, open the app and tap its feedback button.`;
    const go = $('[data-try]');
    go.href = safeUrl(app.url);
    go.querySelector('span').textContent = `Try ${app.name}`;
    $('[data-bars]').replaceChildren();
    list.replaceChildren();
    more.hidden = true;
    state.hidden = false;
    state.textContent = 'Loading the reviews…';
    document.documentElement.classList.add('has-sheet');
    dialog.showModal();
    $('.reviews__body').scrollTop = 0;

    try {
      const res = await fetch(`${collector}/telemetry/apps/${encodeURIComponent(app.id)}/reviews`, { signal: AbortSignal.timeout(10_000) });
      if (!res.ok) throw new Error(String(res.status));
      const { reviews } = await res.json();
      if (!Array.isArray(reviews)) throw new Error('no list');
      if (ask !== asked) return;
      shown = reviews.filter((r) => r && typeof r.text === 'string' && typeof r.rating === 'number' && typeof r.at === 'number');
      count = 0;
      state.hidden = true;
      bars(shown);
      showMore();
    } catch {
      if (ask === asked) state.textContent = 'The reviews could not be loaded just now. Try again in a minute.';
    }
  }

  return { open };
}
