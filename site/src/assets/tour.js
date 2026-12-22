/**
 * The home page's tour, in a dialog over the page (`#demo`): "Watch demo"
 * under the heading, or the billboard's demo poster, opens it and the story
 * starts at once; Close, Esc or a click beside it closes it and stops the
 * story. Inside is a pretend app, "Your app" and its skeleton, and the real
 * widget in `demo` mode, its round button kept out of sight until the tour
 * needs it (site.css). It plays one story through, once, then its end stays.
 *
 * It starts with why PleaseNoBugs is there, in six short scenes drawn on
 * the pretend app (`INTRO`; the drawing is site.css's), each with its big
 * line typed out: imagine this is your app, its first users, what each
 * says, scattered, most of them leaving without a word and what they said
 * left all over the place, the answer, a round button, and all that
 * feedback on one board everyone can see. "Skip intro" goes straight on.
 * Until then the box shows no round button at all. Then, big over the
 * dimmed app under a small "How it works", a title says whose side comes
 * next:
 *
 * - **Your user's perspective**, as a user meets it: tap the round button, pick
 *   Report a bug on the tiles, describe it, send it, and only then the
 *   board, with their bug on it and one other; then, faded over it, the
 *   same board as everybody else reads it (`demo="guest"`).
 * - **Your perspective**, the owner's (`demo="owner"`): the round button, the
 *   board, that same bug picked, marked fixed in a version with a link,
 *   answered, and the card as everybody now sees it.
 * - **Back to your user's perspective**: they open the app again, find "Your
 *   bug is fixed" on top of the board, and read the owner's answer. The
 *   loop is closed where it started.
 * - An end that stays: the whole story in three steps ("Your users speak.
 *   You fix. Everyone sees."), with "Make it yours" and "Watch again".
 *
 * Every board holds only that bug and one other (`samples`), so the story is
 * all there is to look at, and that bug is on top of each: one vote apiece,
 * and it is the newer. The owner's is a widget of its own, with the user's
 * bug already on it, as the user sent it; so is the user's at the end, with
 * it fixed and answered.
 *
 * A subtitle says what each step is (`USER`, `OWNER`, `BACK`), a ring shows
 * each tap, as in the configurator's step 1; the subtitle is typed out before
 * the step it says. It does not pause: a click on the box's left third goes
 * back to the start of the part before (an intro scene, the user's side,
 * the owner's, the user's again), on its right third on to the next, and its middle does
 * nothing; so do the arrow keys, and Esc stops it. Nothing shows this but
 * the cursor.
 *
 * The widget is `inert`: a visitor watches, nothing in it takes a tap. The
 * taps here are the widget's own buttons, clicked from this script, so what
 * plays is what the widget really does. A fresh widget every time, so the
 * demo board starts over too: its posts live only in the page's memory and
 * nothing leaves the browser. It waits while the box is off screen or the
 * tab is hidden.
 */
const box = document.getElementById('tour');
const frame = document.getElementById('tour-frame');
const page = box?.querySelector('.tour-page');
const subtitle = document.getElementById('tour-say');
const watch = document.getElementById('tour-watch');
const titleCard = document.getElementById('tour-title');
const endCard = document.getElementById('tour-end');
const again = document.getElementById('tour-again');
const intro = document.getElementById('tour-intro');
const caption = intro?.querySelector('.ti-caption');
const skip = document.getElementById('tour-skip');
const still = window.matchMedia('(prefers-reduced-motion: reduce)');

const said = document.getElementById('ti-said');
const demo = document.getElementById('demo');
const demoClose = document.getElementById('demo-close');

/**
 * The intro's scenes: the big line, typed out; the small one under it;
 * whether the drawing plays `during` the typing or after it; and how long
 * it plays on once the words are all there (ms, as drawn in site.css).
 */
const INTRO = [
  { title: 'Imagine this is your app.', line: '', ms: 3000 },
  { title: 'You gained your first users!', line: '', during: true, ms: 2000 },
  {
    title: 'They give feedback, all over the place.',
    line: 'In reviews, chats and DMs.',
    during: true,
    ms: 2000,
  },
  {
    title: 'And then most of your users leave, and never tell you why.',
    line: "Most apps don't die loudly.",
    during: true,
    ms: 2800,
  },
  {
    title: 'This open source feedback widget is your solution!',
    line: 'PleaseNoBugs: one button in your app.',
    ms: 3000,
  },
  {
    title: 'All your feedback in one place.',
    line: 'Visible to all your users.',
    ms: 3600,
  },
];

/** The intro's scenes. */
const scenes = () => INTRO;

/**
 * The subtitles, one per step: about your user on one side, about you on
 * the other. Only the first says who; the rest go on from it.
 */
const USER = [
  'Your user taps the button',
  'Picks what it is',
  'Describes the bug',
  'Sends it',
  'Picks a name others see',
  'Sent',
  'Visible to everyone',
];
const OWNER = ['You open your board', 'Pick the bug you fixed', 'Mark it fixed', 'Answer the user', 'See it on the board'];
/** Back with the user, once it is fixed. */
const BACK = ['Your user comes back', 'Their bug is fixed', 'And they read your answer'];

/** What the tour writes, typed out a letter at a time. */
const BUG = 'The save button does nothing on my phone';
/** The owner's, fixing that same bug. */
const VERSION = '1.4.3';
const PULL = 'github.com/you/app/pull/42';
const REPLY = 'Thanks for reporting! Fixed, it is in the next version.';

/** Who the user in the tour is, typed into the name field. */
const WHO = 'Mila';

/**
 * One story on a quiet board: the bug the user sends, and one other bug of
 * somebody else's, still open. The user's board starts with that other bug
 * alone; the owner's has the user's bug too, as the user sent it: with their
 * name, and (`mine`) the same identicon the user had.
 *
 * One vote each, so the user's bug, the newer, stays on top on every board:
 * the widget lists by votes, and right after sending by newest. With more
 * votes on the other one, the two cards swapped places as the tour went from
 * the user's board to everybody's.
 */
const MINUTE = 60_000;
const OTHER = { kind: 'bug', text: 'The send button does nothing after I switch accounts', votes: 1, ago: 20 * 60 * MINUTE, who: 'Sam' };
const SAMPLES = {
  user: [OTHER],
  // A few minutes later: the owner is quick.
  owner: [{ kind: 'bug', text: BUG, votes: 1, ago: 5 * MINUTE, who: WHO, mine: true }, OTHER],
  // The user's bug as anybody else reads it, the moment it went up: with
  // their name and identicon, where the user's own board says "You".
  guest: [{ kind: 'bug', text: BUG, votes: 1, ago: 20_000, who: WHO, mine: true }, OTHER],
  // Back with the user: their bug fixed in that version, with the answer.
  back: [{ kind: 'bug', text: BUG, votes: 1, ago: 7 * MINUTE, who: WHO, mine: true, status: 'done', fix: VERSION, reply: REPLY }, OTHER],
};

/** The same settings as the configurator's widgets, and no screenshots: the tour never adds one. */
function widget(pov) {
  const el = document.createElement('please-no-bugs');
  for (const [k, v] of Object.entries({
    demo: pov === 'owner' ? 'owner' : pov === 'guest' ? 'guest' : '',
    mode: 'floating',
    // The site's mode (assets/mode.js), which also changes it while it plays.
    theme: window.PNBMode?.theme() ?? 'light',
    screenshots: 'off',
    // Only for the identicons: the tour's posts stay in the page (demo.ts).
    server: '%BOARD_SERVER%',
    // An owner comes for the board, and so does a user back to see what
    // became of their bug; a user with something to say, as in an app, to
    // the tiles; and somebody else is shown the board already open.
    ...(pov === 'owner' || pov === 'back' ? { start: 'board' } : {}),
    ...(pov === 'guest' ? { start: 'board', screen: 'board' } : {}),
  })) {
    el.setAttribute(k, v);
  }
  el.samples = SAMPLES[pov in SAMPLES ? pov : 'user'];
  el.inert = true;
  el.setAttribute('aria-hidden', 'true');
  return el;
}

/**
 * The widget sizes its corner panel to the window (at most 640px high), and
 * the box is shorter: without this its top would be cut off. Put in from
 * here rather than in the widget. And no
 * "Said already, maybe?" while the bug is typed: the sample board has one
 * like it, and in a tour it is one thing too many. And what the tour taps
 * comes forward a little (`lift`), a soft shadow under it, and is pressed
 * in for a moment as it is tapped, as under a finger.
 *
 * On a phone the box is narrower than any phone the widget fills, so
 * "Everyone" beside "Post to board" is left to its three identicons, and the
 * button keeps its words on one line. And the board as everybody reads it
 * (`guest`) comes in over the user's own without a "Sign in": it is not
 * there to sign in to, and it would be the one thing that changed besides
 * the name.
 */
function fit(el, pov) {
  let style = el.shadowRoot.querySelector('style[data-site]');
  if (!style) {
    style = document.createElement('style');
    style.dataset.site = '';
    el.shadowRoot.append(style);
  }
  // The owner's page for answering a post, as tall as the box allows, so
  // what they fill in is not squeezed into a short panel.
  const h = box.clientHeight - 48;
  style.textContent =
    `@media (min-width: 640px) { .overlay, .overlay .app { max-height: ${h}px; }` +
    ` .overlay .app:has(.manage) { height: ${h}px; } }` +
    ` .alike { display: none !important; }` +
    ` [data-tour-lift] { z-index: 1; transform: translateY(-1px) scale(1.03) !important;` +
    ` box-shadow: 0 6px 16px rgba(10, 10, 30, 0.28) !important;` +
    ` transition: transform 240ms ease, box-shadow 240ms ease !important; }` +
    ` [data-tour-lift][data-tour-press] { transform: scale(0.97) !important;` +
    ` box-shadow: 0 2px 6px rgba(10, 10, 30, 0.22) !important; transition-duration: 90ms !important; }` +
    ` @media (prefers-reduced-motion: reduce) { [data-tour-lift] { transition: none !important; } }` +
    ` @media (max-width: 639px) { .audience:not(.audience--private) .audience__who { display: none; }` +
    ` .send__row .btn { white-space: nowrap; } }` +
    (pov === 'guest' ? ' .signin-btn { visibility: hidden; } .overlay { animation: none !important; }' : '');
}

/** A fresh widget in the box, the old one and any ring gone. */
function mount(pov) {
  for (const old of box.querySelectorAll('please-no-bugs, .tour-tap')) old.remove();
  const el = widget(pov);
  box.append(el);
  fit(el, pov);
  return el;
}

/**
 * A fresh widget faded in over the one in the box, which goes once it is
 * covered: the board the same, only what differs changing under the eye.
 */
async function swap(pov, ready) {
  const old = [...box.querySelectorAll('please-no-bugs, .tour-tap')];
  const el = widget(pov);
  el.style.opacity = '0';
  box.append(el);
  fit(el, pov);
  try {
    await find(el, ready, 100);
    el.style.transition = still.matches ? 'none' : 'opacity 450ms ease';
    // The next frame, so it fades from where it starts.
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    el.style.opacity = '1';
    await sleep(still.matches ? 0 : 450);
  } finally {
    el.style.opacity = '';
    el.style.transition = '';
    for (const o of old) o.remove();
  }
  return el;
}

// ---- Time: it only runs while it plays, where it can be seen ----------

/** Thrown out of a tour that was stopped. */
const STOP = Symbol('stop');
/** Which tour is current, and which is running: one that is not current stops at its next wait. */
let current = 0;
let running = 0;
let seen = true;

/** How much longer every pause is than the numbers below say: time to take each step in. */
const PACE = 1.5;

/**
 * `ms` of the tour's own time, counted in short steps: none passes while it
 * is out of sight, and a stop ends it within a step.
 */
async function sleep(ms) {
  let left = ms;
  while (left > 0) {
    const step = Math.min(left, 50);
    await new Promise((r) => setTimeout(r, step));
    if (running !== current) throw STOP;
    if (seen) left -= step;
  }
}
/** A pause between steps. Typing and taps keep their speed. */
const wait = (ms) => sleep(ms * PACE);

function watchSight() {
  let onScreen = true;
  const update = () => (seen = onScreen && !document.hidden);
  new IntersectionObserver(([e]) => {
    onScreen = e.isIntersecting;
    update();
  }).observe(box);
  document.addEventListener('visibilitychange', update);
}

// ---- What the tour does --------------------------------------------------

/** The widget's own element, by a selector in its shadow root, once it is there. */
async function find(el, selector, tries = 40) {
  for (let i = 0; i < tries; i++) {
    const found = typeof selector === 'function' ? selector(el.shadowRoot) : el.shadowRoot.querySelector(selector);
    if (found) return found;
    await sleep(50);
  }
  throw new Error(`Tour: no ${selector}`);
}

/**
 * Two rings going out from `target`, the round button, as it popped up in
 * the intro: here it is, before it is tapped.
 */
async function pulse(target) {
  const b = box.getBoundingClientRect();
  const t = target.getBoundingClientRect();
  const el = document.createElement('span');
  el.className = 'tour-pulse';
  Object.assign(el.style, {
    left: `${t.left - b.left}px`,
    top: `${t.top - b.top}px`,
    width: `${t.width}px`,
    height: `${t.height}px`,
  });
  box.append(el);
  try {
    await sleep(1900);
  } finally {
    el.remove();
  }
}

/** The tap's ring, once, over `target`. */
function ring(target) {
  const b = box.getBoundingClientRect();
  const t = target.getBoundingClientRect();
  const el = document.createElement('span');
  el.className = 'tour-tap';
  el.style.left = `${t.left + t.width / 2 - b.left}px`;
  el.style.top = `${t.top + t.height / 2 - b.top}px`;
  box.append(el);
  // The next frame, so the ring starts from its resting state.
  requestAnimationFrame(() => el.classList.add('tour-tap--on'));
  setTimeout(() => el.remove(), 600);
}

/**
 * Bring `target`, in the widget, forward, and the one before it back. It
 * stays forward until the next tap, or until the widget moves on and it is
 * gone. An attribute rather than a class, which the widget leaves alone when
 * it draws the element again.
 */
function lift(target) {
  const root = target.getRootNode();
  for (const old of root.querySelectorAll?.('[data-tour-lift]') ?? []) old.removeAttribute('data-tour-lift');
  target.setAttribute('data-tour-lift', '');
}

/**
 * Show a tap on `target`, brought forward first, then tap it: pressed in as
 * the ring shows, and up again, still forward, as the tap lands.
 */
async function tap(target) {
  lift(target);
  await sleep(300);
  ring(target);
  target.setAttribute('data-tour-press', '');
  await sleep(160);
  target.click();
  setTimeout(() => target.removeAttribute('data-tour-press'), 120);
}

/** Scroll the panel, or the page in it, just enough to show `target`, so a tap on it is seen. */
async function reveal(target) {
  const list = target.closest('.scroll');
  if (!list) return;
  const l = list.getBoundingClientRect();
  const t = target.getBoundingClientRect();
  const by = t.bottom > l.bottom - 24 ? t.bottom - l.bottom + 24 : t.top < l.top + 24 ? t.top - l.top - 24 : 0;
  if (!by) return;
  list.scrollBy({ top: by, behavior: still.matches ? 'auto' : 'smooth' });
  await wait(600);
}

/** Type `text` into a field of the widget's, the way a person would, as the widget hears it. */
async function type(field, text) {
  for (let i = 1; i <= text.length; i++) {
    field.value = text.slice(0, i);
    field.dispatchEvent(new Event('input', { bubbles: true }));
    await sleep(40 + Math.random() * 35);
  }
}

/** A button in the panel's bar, by its label. */
const barButton = (label) => (root) => root.querySelector(`.bar [aria-label="${label}"]`);
/** The card whose text starts with `text`. */
const card = (text) => (root) =>
  [...root.querySelectorAll('.card')].find((c) => c.querySelector('.card__text')?.textContent.startsWith(text));
/** A button by what it says. */
const button = (selector, text) => (root) =>
  [...root.querySelectorAll(selector)].find((b) => b.textContent.trim() === text);

/**
 * Put step `n` (from 1) of `steps` in the subtitle, the old one fading out
 * first, typed out as the intro's words are; the step waits for it. A
 * screen reader hears it whole.
 */
async function say(steps, n) {
  const text = steps[n - 1];
  const shown = subtitle.querySelector('.tour-say__title');
  subtitle.classList.add('tour-say--away');
  await sleep(180);
  shown.textContent = '';
  subtitle.querySelector('[role="status"]').textContent = text;
  subtitle.classList.remove('tour-say--away');
  subtitle.classList.add('tour-say--typing');
  try {
    for (let i = 1; i <= text.length; i++) {
      shown.textContent = text.slice(0, i);
      await sleep(42);
    }
    await sleep(250);
  } finally {
    shown.textContent = text;
    subtitle.classList.remove('tour-say--typing');
  }
}

/**
 * `text` big over the dimmed app for a moment, `kicker` small above it, then
 * faded out; the subtitle waits meanwhile. `under` runs once it covers the
 * app, to change what is under it unseen.
 */
async function title(text, kicker = '', under = () => {}) {
  titleCard.querySelector('small').textContent = kicker;
  titleCard.querySelector('b').textContent = text;
  titleCard.classList.remove('tour-title--away');
  titleCard.hidden = false;
  frame.classList.add('tour--title');
  try {
    await sleep(320);
    under();
    await wait(1400);
    titleCard.classList.add('tour-title--away');
    await sleep(320);
  } finally {
    titleCard.hidden = true;
    // The last side's subtitle stays out of sight until the next one says its first step.
    subtitle.classList.add('tour-say--away');
    frame.classList.remove('tour--title');
  }
}

/** Whether "Skip intro" was clicked in this play. */
let skipped = false;

/** `ms` of the intro's time, as `sleep`, but over at once on "Skip intro". */
async function hold(ms) {
  let left = ms;
  while (left > 0 && !skipped) {
    await new Promise((r) => setTimeout(r, 50));
    if (running !== current) throw STOP;
    if (seen) left -= 50;
  }
}

/** Scene 1's arrow: just right of "Your app", level with it, pointing at it. */
function placeArrow() {
  const label = box.querySelector('.tour-app b');
  const arrow = intro.querySelector('.ti-arrow:not(.ti-arrow--fab)');
  if (!label || !arrow) return;
  const b = box.getBoundingClientRect();
  const r = label.getBoundingClientRect();
  arrow.style.left = `${r.right - b.left + 18}px`;
  arrow.style.top = `${r.top + r.height / 2 - b.top - arrow.getBoundingClientRect().height / 2}px`;
}

/**
 * Scene 5's round button: drawn where the real one sits, with its colours
 * and icon, as the real one stays hidden until the intro is over; and its
 * arrow, just left of it, level with it, pointing at it.
 */
function drawFab() {
  const fab = box.querySelector('please-no-bugs')?.shadowRoot?.querySelector('.fab');
  const drawn = intro.querySelector('.ti-fab');
  if (!fab) return;
  const b = box.getBoundingClientRect();
  const r = fab.getBoundingClientRect();
  const look = getComputedStyle(fab);
  Object.assign(drawn.style, {
    left: `${r.left - b.left}px`,
    top: `${r.top - b.top}px`,
    width: `${r.width}px`,
    height: `${r.height}px`,
    // Both: a theme may paint it with a gradient (pleasenobugs' raised turquoise).
    backgroundColor: look.backgroundColor,
    backgroundImage: look.backgroundImage,
    boxShadow: look.boxShadow,
    color: look.color,
  });
  drawn.innerHTML = fab.querySelector('svg')?.outerHTML ?? '';
  // On a phone the words run up to the button: there it points down at it
  // from above instead.
  const arrow = intro.querySelector('.ti-arrow--fab');
  const down = box.clientWidth < 640;
  arrow.classList.toggle('ti-arrow--down', down);
  arrow.setAttribute('viewBox', down ? '0 0 24 56' : '0 0 56 24');
  arrow.querySelector('path').setAttribute('d', down ? 'M12 4V50M12 50l-8-9M12 50l8-9' : 'M4 12H50M50 12l-9-8M50 12l-9 8');
  const a = arrow.getBoundingClientRect();
  if (down) {
    arrow.style.left = `${r.left + r.width / 2 - b.left - a.width / 2}px`;
    arrow.style.top = `${r.top - b.top - 14 - a.height}px`;
  } else {
    arrow.style.left = `${r.left - b.left - 18 - a.width}px`;
    arrow.style.top = `${r.top + r.height / 2 - b.top - a.height / 2}px`;
  }
}

/**
 * Scene 6's board: right above the round button it opens from, as the
 * widget's own panel. Where the words would be under it (a phone, a narrow
 * box), right above the words instead, still at the button's side. Never
 * under "Skip intro".
 */
function placeBoard() {
  const board = intro.querySelector('.ti-board');
  const fab = intro.querySelector('.ti-fab').getBoundingClientRect();
  const b = box.getBoundingClientRect();
  const r = board.getBoundingClientRect();
  // The words as they stand, not the box they may fill.
  const words = document.createRange();
  words.selectNodeContents(caption);
  const w = words.getBoundingClientRect();
  let bottom = fab.top - b.top - 12;
  if (r.left < w.right && bottom > w.top - b.top - 12) bottom = w.top - b.top - 12;
  intro.style.setProperty('--bt', `${Math.max(58, bottom - r.height)}px`);
}

/** A curve from (x1, y1) up or down to (x2, y2), leaving and arriving upright. */
function curve(x1, y1, x2, y2) {
  return `M${x1} ${y1}C${x1} ${(y1 + y2) / 2} ${x2} ${(y1 + y2) / 2} ${x2} ${y2}`;
}

/**
 * Level from (x1, y1) to the right, then round the corner and down to
 * (x2, y2): clear of the words in the bottom left on its way to the button.
 */
function elbow(x1, y1, x2, y2) {
  const r = Math.max(0, Math.min(20, x2 - x1, y2 - y1));
  return `M${x1} ${y1}H${x2 - r}Q${x2} ${y1} ${x2} ${y1 + r}V${y2}`;
}

/** Start scene `n`'s drawing. */
function draw(n) {
  if (n === 1) placeArrow();
  if (n === 5) drawFab();
  if (n === 6) placeBoard();
  frame.dataset.intro = String(n);
  // The round button, tapped: the board opens from it.
  if (n === 6) ring(intro.querySelector('.ti-fab'));
}

/**
 * Scene `n` (from 1): the old words out, the big line typed, the small one
 * after it; its drawing while it is typed, or after.
 */
async function scene(n) {
  const s = scenes()[n - 1];
  const { title: big, line, during } = s;
  caption.classList.add('ti-caption--away');
  await hold(250);
  if (skipped) return;
  if (during) draw(n);
  const bigEl = caption.querySelector('b');
  bigEl.textContent = '';
  caption.querySelector('span').textContent = line;
  caption.classList.remove('ti-caption--away', 'ti-caption--line');
  caption.classList.add('ti-caption--typing');
  // Said whole for a screen reader; the letters are for the eye.
  said.textContent = line ? `${big} ${line}` : big;
  for (let i = 1; i <= big.length && !skipped; i++) {
    bigEl.textContent = big.slice(0, i);
    await hold(i === big.length ? 0 : 42);
  }
  bigEl.textContent = big;
  await hold(300);
  caption.classList.remove('ti-caption--typing');
  caption.classList.add('ti-caption--line');
  if (!during && !skipped) draw(n);
}

/** Why PleaseNoBugs is there, in six scenes, unless skipped. */
async function playIntro(from = 1) {
  skipped = false;
  // A fresh widget, closed, whatever a later part left open: scene 5 draws
  // its round button where this one's sits.
  const el = mount('user');
  intro.hidden = false;
  skip.hidden = false;
  skip.focus({ preventScroll: true });
  // No widget or subtitle from the start; the drawing waits for scene 1. A
  // later scene starts where the one before it ended.
  frame.dataset.intro = '0';
  if (from > 1) {
    await find(el, '.fab');
    settle(from - 1);
  }
  for (let n = from; n <= scenes().length && !skipped; n++) {
    chapter = n - 1;
    await scene(n);
    await hold(scenes()[n - 1].ms);
  }
}

/** The intro drawn as scene `n` (from 1) left it, at once: for starting at the scene after it. */
function settle(n) {
  if (n === 1) placeArrow();
  // From scene 5 on the round button is there, from 6 on the board too.
  if (n >= 5) drawFab();
  if (n >= 6) placeBoard();
  frame.dataset.intro = String(n);
  // Every movement of that scene at its end. Not the cursor, which blinks
  // for ever and has no end.
  for (const a of document.getAnimations()) {
    if (inFrame(a.effect?.target) && a.effect?.getComputedTiming().endTime !== Infinity) a.finish();
  }
}

/** The intro gone, the app and the widget as they were. */
function endIntro() {
  const hadFocus = skip.contains(document.activeElement);
  delete frame.dataset.intro;
  intro.hidden = true;
  skip.hidden = true;
  caption.classList.add('ti-caption--away');
  caption.classList.remove('ti-caption--typing', 'ti-caption--line');
  said.textContent = '';
  if (hadFocus && frame.classList.contains('tour--playing')) subtitle.focus({ preventScroll: true });
}

/** The whole story: why, then the user sends a bug, and the owner fixes it. */
async function story(from = 0) {
  if (from < scenes().length) await playIntro(from + 1);
  if (from <= userPart()) {
    chapter = userPart();
    await title("Your user's perspective", 'How it works', endIntro);
    await userRound();
  }
  if (from <= ownerPart()) {
    chapter = ownerPart();
    await title('Your perspective', 'How it works', endIntro);
    await ownerRound();
  }
  if (from <= backPart()) {
    chapter = backPart();
    await title("Your user's perspective", 'Back to', endIntro);
    await backRound();
  }
}

/**
 * The story's parts, to go back or on by: the intro's scenes (0 to 5), the
 * user's side, the owner's and the user's again. On from that is the end.
 */
const userPart = () => scenes().length;
const ownerPart = () => scenes().length + 1;
const backPart = () => scenes().length + 2;
/** The part playing now. */
let chapter = 0;

/** The app user's side. */
async function userRound() {
  const el = mount('user');

  const fab = await find(el, '.fab');
  await say(USER, 1);
  await wait(300);
  await pulse(fab);
  await wait(300);
  await tap(fab);

  // The tiles: a bug.
  const tile = await find(el, '.tile--bug');
  await say(USER, 2);
  await wait(2200);
  await tap(tile);

  // Written and sent.
  const field = await find(el, 'textarea.field');
  await say(USER, 3);
  await wait(1200);
  await type(field, BUG);
  await wait(700);
  const send = await find(el, '.send .btn:not([disabled])');
  await reveal(send);
  await say(USER, 4);
  await wait(600);
  await tap(send);
  // Their first post asks how others should see them, once: the name goes
  // out with their wallet's identicon. Slowly, so the question can be read
  // before it is answered.
  const asked = await find(el, (root) => root.querySelector('.sent') || root.querySelector('.sheet .name-field input'));
  if (asked.tagName === 'INPUT') {
    await say(USER, 5);
    await wait(1800);
    await type(asked, WHO);
    await wait(1200);
    await tap(await find(el, '.sheet .btn:not([disabled])'));
    await find(el, '.sent');
    await say(USER, 6);
  }
  await find(el, '.sent');

  // Only now the board, with their bug on it. The widget goes there by
  // itself after "Feedback sent!", as in an app.
  await find(el, card(BUG), 100);
  await wait(1400);
  // Then as anybody else reads it: their name and identicon, not "You". Said
  // first, then faded in over their own board, the cards where they were.
  await say(USER, 7);
  const other = await swap('guest', card(BUG));
  await wait(3600);

  await tap(await find(other, barButton('Close')));
  await wait(900);
}

/** The app owner's side. */
async function ownerRound() {
  const el = mount('owner');

  const fab = await find(el, '.fab');
  await say(OWNER, 1);
  await wait(300);
  await pulse(fab);
  await wait(300);
  await tap(fab);
  await find(el, '.list');
  await wait(1600);

  // The user's bug: a tap on a card opens the owner's page for it.
  const bug = await find(el, card(BUG));
  await say(OWNER, 2);
  await reveal(bug);
  await wait(1400);
  await tap(bug);

  // Fixed, with the version it is fixed in and the pull request.
  const done = await find(el, button('.manage .states .chip-pick', 'Fixed'));
  await say(OWNER, 3);
  await wait(1200);
  await reveal(done);
  await tap(done);
  const [version, link] = await find(el, (root) => {
    const inputs = root.querySelectorAll('.fix-box input');
    return inputs.length === 2 ? [...inputs] : null;
  });
  await reveal(version);
  await wait(500);
  await type(version, VERSION);
  await wait(300);
  await reveal(link);
  await type(link, PULL);
  await wait(900);

  // A word to the person who reported it.
  const reply = await find(el, '.manage textarea.field');
  await say(OWNER, 4);
  await reveal(reply);
  await wait(600);
  await type(reply, REPLY);
  await wait(800);
  const save = await find(el, '.manage__actions .btn:not([disabled])');
  await reveal(save);
  await tap(save);

  // The card, as everybody sees it now.
  const fixed = await find(el, (root) => !root.querySelector('.manage') && card(BUG)(root)?.querySelector('.fix') && card(BUG)(root));
  await say(OWNER, 5);
  await reveal(fixed);
  lift(fixed);
  await wait(3000);

  await tap(await find(el, barButton('Close')));
  await wait(900);
}

/**
 * Back with the user, some time later: they open the app's board and find
 * "Your bug is fixed" on top, then their post with the owner's answer.
 */
async function backRound() {
  // Opening their post is seeing it: in a browser that watched before, the
  // note would not come back. The tour's own demo board, nobody else's.
  try {
    localStorage.removeItem('pleasenobugs.fixed.demo');
  } catch {
    // Not stored, so nothing to forget.
  }
  const el = mount('back');

  const fab = await find(el, '.fab');
  await say(BACK, 1);
  await wait(300);
  await pulse(fab);
  await wait(300);
  await tap(fab);

  // "Your bug is fixed", on top of the board, brought forward.
  const note = await find(el, '.fixed__card');
  await say(BACK, 2);
  lift(note);
  await wait(2200);
  await tap(note);

  // Their post: fixed in that version, and the owner's words under it.
  const answer = await find(el, '.msg--app');
  await say(BACK, 3);
  await reveal(answer);
  await wait(3000);
}

// ---- Playing, pausing, stopping -----------------------------------------

/** The tour that is playing, so a new one starts only once it is out. */
let last = Promise.resolve();

/** Whether `el` is in the box, or in the widget there. */
function inFrame(el) {
  for (let node = el; node; ) {
    if (frame.contains(node)) return true;
    const root = node.getRootNode();
    node = root instanceof ShadowRoot ? root.host : null;
  }
  return false;
}

/** The pretend app for the tour, or the heading back. */
function app(on) {
  frame.classList.toggle('tour--app', on);
  page.inert = on;
  if (on) subtitle.focus({ preventScroll: true });
  else if (!document.activeElement || document.activeElement === document.body || frame.contains(document.activeElement)) {
    // Back where the visitor came from, unless they went elsewhere meanwhile.
    watch.focus({ preventScroll: true });
  }
}

/** Back to the start, with a fresh widget, closed: ready for the dialog to open again. */
function rest() {
  frame.classList.remove('tour--playing', 'tour--end');
  endCard.hidden = true;
  endIntro();
  app(false);
  mount('user');
}

/** Play the story, once, then rest. */
async function play(from = 0) {
  const mine = ++current;
  await last;
  if (mine !== current) return;
  running = mine;
  endCard.hidden = true;
  frame.classList.remove('tour--end');
  subtitle.querySelector('.tour-say__title').textContent = '';
  subtitle.classList.add('tour-say--away');
  frame.classList.add('tour--playing');
  app(true);
  last = story(from)
    .catch((e) => {
      // A step that did not find its button ends the tour rather than hang it.
      if (e !== STOP) console.warn(e);
    })
    .then(() => {
      if (mine === current) end();
    });
}

/**
 * The end, over the app as the story left it: the whole story in three
 * steps, and where to go next. It stays until the visitor picks, or closes
 * the dialog.
 */
function end() {
  frame.classList.remove('tour--playing');
  frame.classList.add('tour--end');
  endIntro();
  endCard.hidden = false;
  again.focus({ preventScroll: true });
}

/** Stop wherever it is: the tour ends at its next step. */
function stop() {
  current += 1;
  rest();
}

/**
 * Back to the start of the part before this one (`by` -1), or on to the next
 * (1). Back from the first starts it over; on from the last ends the tour.
 */
function jump(by) {
  if (!frame.classList.contains('tour--playing')) return;
  const to = Math.max(0, chapter + by);
  if (to > backPart()) {
    // The story stops where it is, and its end comes over it.
    current += 1;
    return end();
  }
  chapter = to;
  void play(to);
}

/** Where on the box a click lands: its left third goes back, its right third on, the middle nowhere (0). */
function side(e) {
  const r = box.getBoundingClientRect();
  const x = (e.clientX - r.left) / r.width;
  return x < 1 / 3 ? -1 : x > 2 / 3 ? 1 : 0;
}

if (box && frame && page && subtitle && watch && titleCard && endCard && again && intro && caption && skip && said && demo && demoClose) {
  await customElements.whenDefined('please-no-bugs');
  mount('user');
  watchSight();
  // While it plays, the page's own round button (the real board, bottom
  // right) steps aside: two of the same button, one pretend, is one too many.
  // Back as soon as the story stops or ends (site.css, `.real-aside`).
  new MutationObserver(() => document.body.classList.toggle('real-aside', frame.classList.contains('tour--playing'))).observe(frame, {
    attributes: true,
    attributeFilter: ['class'],
  });
  // The drawing's lines and round button follow the box as it changes size.
  new ResizeObserver(() => {
    const n = Number(frame.dataset.intro ?? 0);
    if (!n) return;
    if (n >= 5) drawFab();
    if (n >= 6) placeBoard();
    }).observe(box);

  watch.addEventListener('click', (e) => {
    // Not also a click on the box, which would skip what just started.
    e.stopPropagation();
    void play();
  });
  skip.addEventListener('click', (e) => {
    // Not a skip either.
    e.stopPropagation();
    skipped = true;
    skip.hidden = true;
    subtitle.focus({ preventScroll: true });
  });
  // While it plays, a visitor's click on the box's left third goes a part
  // back, on its right third a part on; the middle does nothing. Nothing
  // shows the thirds but the cursor over them. Not the tour's own taps,
  // which bubble up here too.
  frame.addEventListener('click', (e) => {
    if (!e.isTrusted || !frame.classList.contains('tour--playing')) return;
    const by = side(e);
    if (by) jump(by);
  });
  frame.addEventListener('mousemove', (e) => {
    const by = frame.classList.contains('tour--playing') ? side(e) : 0;
    frame.classList.toggle('tour--at-back', by < 0);
    frame.classList.toggle('tour--at-next', by > 0);
  });
  frame.addEventListener('mouseleave', () => frame.classList.remove('tour--at-back', 'tour--at-next'));
  // And with the arrow keys, while it plays, unless they are typing
  // somewhere; Esc stops it.
  again.addEventListener('click', (e) => {
    e.stopPropagation();
    void play();
  });
  document.addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    // Esc closes the dialog (its own `cancel`), which stops the story.
    if (!frame.classList.contains('tour--playing')) return;
    if (e.target instanceof HTMLElement && e.target.closest('input, textarea, [contenteditable]')) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      jump(e.key === 'ArrowLeft' ? -1 : 1);
    }
  });

  // The dialog: open, the story starts; closed (Close, Esc, a click on the
  // dimmed page beside it), it stops and is ready to start over. Focus goes
  // back to what opened it (the browser does that for a modal dialog).
  for (const way of document.querySelectorAll('[data-demo]')) {
    way.addEventListener('click', () => {
      if (!demo.open) demo.showModal();
      void play();
    });
  }
  demoClose.addEventListener('click', () => demo.close());
  demo.addEventListener('click', (e) => {
    if (e.target === demo) demo.close();
  });
  demo.addEventListener('close', () => stop());
}
