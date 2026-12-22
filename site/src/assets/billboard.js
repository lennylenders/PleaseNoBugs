/**
 * The home page's billboard, the first thing on the page: the story of the
 * Make it yours prototype (Light, Dark, Nimiq Pay), then what PleaseNoBugs is.
 * Like a tri-vision board by the road, its slats turn to the next poster every
 * few seconds, but only while the board is in sight, the tab is shown and the
 * demo is closed; a pointer or focus on the board holds the poster that is up.
 * The dots under it (tabs, one per poster) pick a poster: it gets its full
 * time up, and then the turning goes on from there. The dot of the poster that
 * is up is a short pill that fills until the next turn. With reduced motion
 * nothing turns by itself and a tab swaps the poster at once.
 *
 * A turn is drawn over the screen and then taken away: each slat a prism
 * with a side for each poster, each side a copy of its whole poster moved so
 * the slat shows its own strip of it, the side turning away going darker (as
 * the billboard of Make it yours' prototype, site/dev/make-it-yours-steps.js).
 * Once the slats stand still the real poster is up in their place.
 */
const bill = document.getElementById('bill');
const screen = bill?.querySelector('.bill__screen');
const pick = document.querySelector('.bill__pick');
const tabs = [...document.querySelectorAll('.bill__tab')];
/** The posters in the order they turn, after the last one the first again. */
const ORDER = ['light', 'dark', 'pay', 'start'];
const posters = Object.fromEntries(ORDER.map((name) => [name, document.getElementById(`poster-${name}`)]));
const demo = document.getElementById('demo');

/** How long each poster stays up before the slats turn, in ms. */
const STAY = { start: 5000, light: 3000, dark: 3000, pay: 3000 };
/** One slat's turn, and how much later each next slat starts its own. */
const TURN = 900;
const NEXT = 55;
const still = matchMedia('(prefers-reduced-motion: reduce)');

let up = ORDER[0];
const auto = !still.matches;
let turning = null;
/** How many turns are on their way (a tab picked mid-turn waits its turn). */
let pending = 0;
/** Time left before the next turn, in ms: a poster that comes up gets its full time. */
let left = STAY[up];
let inView = false;
let held = false;

/** In and out, with a small mechanical overshoot as the slat locks into place. */
function slatEase(x) {
  const c = 0.55 * 1.525;
  return x < 0.5 ? ((2 * x) ** 2 * ((c + 1) * 2 * x - c)) / 2 : ((2 * x - 2) ** 2 * ((c + 1) * (x * 2 - 2) + c) + 2) / 2;
}

/** A slat turned to `deg`: each side darker the more it faces away, as a real prism in the light. */
function turnSlat(slat, deg) {
  slat.el.style.setProperty('--turn', `${deg}deg`);
  slat.faces.forEach((f, j) => {
    const rel = ((((deg + j * 120) % 360) + 540) % 360) - 180;
    f.style.setProperty('--shade', Math.max(0, (1 - Math.cos((rel * Math.PI) / 180)) * 0.42).toFixed(3));
  });
}

/** Poster `name` up, the others away, and the tabs to match. */
function show(name) {
  up = name;
  for (const [k, el] of Object.entries(posters)) el.hidden = k !== name;
  for (const t of tabs) {
    const on = t.dataset.show === name;
    t.setAttribute('aria-selected', String(on));
    t.tabIndex = on ? 0 : -1;
  }
  setTime(0);
}

/** How far the poster that is up is to its turn, 0 to 1, on its tab's bar. */
function setTime(p) {
  pick.style.setProperty('--p', p.toFixed(3));
}

/** A copy of a poster for a slat's side: to look at only, nothing in it to reach. */
function copyOf(poster, left, w, h) {
  const c = poster.cloneNode(true);
  c.hidden = false;
  for (const a of ['id', 'role', 'aria-labelledby']) c.removeAttribute(a);
  for (const el of c.querySelectorAll('[id]')) el.removeAttribute('id');
  c.style.cssText = `inset: 0 auto auto ${left}px; width: ${w}px; height: ${h}px;`;
  return c;
}

/** The slats turn from the poster that is up to `to`, left to right, each a moment after the one before. */
async function turn(to) {
  if (to === up) return;
  if (still.matches) return show(to);
  const w = screen.clientWidth;
  const h = screen.clientHeight;
  const n = Math.max(6, Math.min(14, Math.round(w / 84)));
  const sw = w / n;
  const box = document.createElement('div');
  box.className = 'bill__slats';
  box.setAttribute('aria-hidden', 'true');
  box.inert = true;
  box.style.perspective = `${Math.round(w * 2.4)}px`;
  const slats = [];
  for (let s = 0; s < n; s++) {
    const el = document.createElement('div');
    el.className = 'bill__slat';
    el.style.cssText = `left: ${s * sw}px; width: ${sw + 0.5}px; --a: ${(sw * 0.2887).toFixed(2)}px;`;
    const faces = [up, to].map((name, f) => {
      const face = document.createElement('div');
      face.className = 'bill__face';
      face.style.setProperty('--f', String(f));
      face.append(copyOf(posters[name], -s * sw, w, h));
      el.append(face);
      return face;
    });
    box.append(el);
    slats.push({ el, faces });
  }
  for (const s of slats) turnSlat(s, 0);
  screen.append(box);
  // The pictures are the ones already on the page: in at once, but decoded first so no slat turns empty.
  await Promise.all([...slats[0].el.querySelectorAll('img')].map((i) => i.decode().catch(() => {})));
  await new Promise((done) => {
    const t0 = performance.now();
    const frame = (now) => {
      let all = true;
      slats.forEach((s, i) => {
        const p = Math.min(1, Math.max(0, (now - t0 - i * NEXT) / TURN));
        if (p < 1) all = false;
        turnSlat(s, -slatEase(p) * 120);
      });
      if (all) return done();
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
  show(to);
  box.remove();
}

/** One turn at a time: a tab picked mid-turn waits for it to stand still. */
function turnTo(to) {
  pending += 1;
  turning = (turning ?? Promise.resolve())
    .then(() => turn(to))
    .finally(() => {
      pending -= 1;
      if (!pending) left = STAY[up];
    });
  return turning;
}

/** The board's clock: it only runs while the board can be watched, and stands still while the slats turn. */
async function run() {
  const tick = 100;
  for (;;) {
    await new Promise((r) => setTimeout(r, tick));
    if (pending) continue;
    if (inView && !held && !document.hidden && !demo?.open) left -= tick;
    setTime(1 - Math.max(0, left) / STAY[up]);
    if (left <= 0) await turnTo(ORDER[(ORDER.indexOf(up) + 1) % ORDER.length]);
  }
}

if (bill && screen && pick && tabs.length === ORDER.length && ORDER.every((name) => posters[name])) {
  show(ORDER[0]);
  if (!auto) pick.classList.add('bill__pick--stopped');
  new IntersectionObserver(([e]) => (inView = e.isIntersecting), { threshold: 0.5 }).observe(bill);
  bill.addEventListener('pointerenter', () => (held = true));
  bill.addEventListener('pointerleave', () => (held = bill.contains(document.activeElement)));
  bill.addEventListener('focusin', () => (held = true));
  bill.addEventListener('focusout', (e) => (held = bill.contains(e.relatedTarget) || bill.matches(':hover')));
  // A dot turns to its poster; the clock starts over from there.
  for (const t of tabs) t.addEventListener('click', () => void turnTo(t.dataset.show));
  // Left and right between the dots, as tabs go.
  pick.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const step = e.key === 'ArrowRight' ? 1 : tabs.length - 1;
    const next = tabs[(Math.max(0, tabs.indexOf(document.activeElement)) + step) % tabs.length];
    next.focus();
    next.click();
  });
  if (auto) void run();
}
