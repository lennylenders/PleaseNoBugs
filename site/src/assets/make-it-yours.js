/**
 * Make it yours, one choice at a time (make-it-yours.html), as designed in
 * Figma on the page "Creating new idea make it yours" (505:21437): pick a
 * brand (PleaseNoBugs or Nimiq Pay), then a widget of it (Light or Dark;
 * Nimiq Pay has one, so it goes straight on), and the widget is ready: one
 * prompt to copy, and a phone where somebody sends a bug in it.
 *
 * Each brand's box shows its widget at work: somebody sends a bug and gives
 * four stars, clicked by a mouse pointer (`live`).
 *
 * Every choice slides the whole step out to the left and the next one in
 * from the right, as one block; Back slides the other way. The phone stays
 * where it is between two steps that both show it.
 *
 * How it opens and where the app runs are not asked here: the prompt asks
 * the developer through their agent, and the code starts as a round button
 * in the corner.
 */

const VERSION = '%VERSION%';
const SERIES = '%SERIES%';
const BOARD_SERVER = '%BOARD_SERVER%';
const REPO = 'https://github.com/lennylenders/PleaseNoBugs';

const $ = (id) => document.getElementById(id);
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
const wide = window.matchMedia('(min-width: 900px)');

// ---- The widgets -------------------------------------------------------------------

/** The widgets to pick, a brand and a name each; `theme` is the widget's own theme. A new widget is one more entry. */
const PRESETS = [
  { id: 'light', brand: 'PleaseNoBugs', name: 'Light', theme: 'light' },
  { id: 'dark', brand: 'PleaseNoBugs', name: 'Dark', theme: 'dark' },
  { id: 'nimiq-pay', brand: 'Nimiq Pay', name: null, theme: 'nimiq-pay' },
];

const state = {
  preset: 'light',
  /** How the copied code opens the widget; the prompt asks about it first. */
  mode: 'floating',
};

const preset = () => PRESETS.find((p) => p.id === state.preset) ?? PRESETS[0];

// ---- The phone ---------------------------------------------------------------------

const screenEl = $('screen');
const track = $('track');
const stage = $('stage');
const backBtn = $('back');
const phone = $('phone');
const phoneScreen = $('phone-screen');
const said = $('phone-said');

/** Writing in the Nimiq Pay look as on a phone: who sees it beside the button. */
const PAY_CSS = `
  .overlay .pay-write__body { flex: 1 0 auto; gap: 10px; padding-bottom: 10px; }
  .overlay .pay-write__foot { display: grid; grid-template-columns: minmax(0, auto) minmax(max-content, 1fr); align-items: center;
    gap: 8px 12px; padding: 6px 24px 16px; }
  .overlay .pay-write__foot:not(:has(> .pay-who)) > .pay-button { grid-column: 1 / -1; }
  .overlay .pay-who > span { display: none; }`;

/**
 * The widget measures the window to pick a sheet (a phone) or a corner panel
 * (wider); here it is always on a phone, so the phone's look is put in from
 * this page, as on the home page's demo. And no "Said already, maybe?" while
 * the bug is typed: in a demo it is one thing too many.
 */
const PHONE_CSS = `
  .overlay, .overlay--leaving { inset: calc(var(--pnb-sheet-top) + 8px) 0 0 0 !important; width: auto !important;
    max-height: none !important; border-radius: var(--pnb-radius-sheet) var(--pnb-radius-sheet) 0 0 !important; }
  .overlay .app { height: 100% !important; max-height: none !important; min-height: 0 !important; }
  .overlay .sheet--tall { height: 100% !important; }
  ${PAY_CSS}
  .overlay .pay-field { flex: 1 0 96px; max-height: none; field-sizing: fixed; }
  .backdrop { display: block !important; }
  .overlay:not(:has(.app--pay)) .grip { display: block !important; }
  .fab { right: 16px !important; bottom: 16px !important; }
  .alike, .pay-alike { display: none !important; }
  @media (max-width: 560px) {
    .audience:not(.audience--private) .audience__who { display: none; }
    .send__row .btn { white-space: nowrap; }
  }`;

let widget = null;
/** What the phone shows now: `preset:<id>`, or null. */
let onPhone = null;

/** A fresh widget on the phone. */
function mount(attrs) {
  widget?.remove();
  widget = document.createElement('please-no-bugs');
  // data-own-theme: the site's light/dark switch (mode.js) leaves this one's theme alone.
  for (const [k, v] of Object.entries({ demo: '', mode: 'floating', screenshots: 'off', server: BOARD_SERVER, 'data-own-theme': '', ...attrs })) widget.setAttribute(k, v);
  phoneScreen.append(widget);
  const style = document.createElement('style');
  style.textContent = PHONE_CSS;
  const mine = widget;
  customElements.whenDefined('please-no-bugs').then(() => mine.shadowRoot?.append(style));
  return widget;
}

// ---- The story on the phone: somebody sends a bug, then a review --------------------

const BUG = 'The save button does nothing on my phone';
const WHO = 'Mila';
const REVIEW = 'Quick and easy to use. A dark mode would make it perfect.';
const SAMPLES = [{ kind: 'bug', text: 'The send button does nothing after I switch accounts', votes: 4, ago: 20 * 3_600_000, who: 'Sam' }];

/** What the story taps and waits for, per look of the widget: Nimiq Pay's screens are its own (packages/widget/src/ui/Pay*.tsx). */
const SEE = {
  standard: {
    fab: '.fab', bug: '.tile--bug', review: '.tile--review', field: 'textarea.field', send: '.send .btn:not([disabled])',
    name: '.sheet .name-field input', saveName: '.sheet .btn:not([disabled])', sent: '.sent', text: '.card__text', write: '.send-fab', star: '.rate__star',
    rating: '.rating',
  },
  'nimiq-pay': {
    fab: '.fab', bug: '.pay-tile--bug', review: '.pay-tile--review', field: 'textarea.pay-field',
    send: '.pay-write-page:not([style*="none"]) .pay-write__foot .pay-button--big:not([disabled])', name: '.pay-name input.pay-input',
    saveName: '.pay-write-page:has(.pay-name) .pay-write__foot .pay-button--big:not([disabled])', sent: '.pay-sent', text: '.pay-row__text',
    write: '.pay-bar .pay-button:not([disabled])', star: '.pay-rate__star',
    rating: '.pay-line__rating',
  },
};

// Time that only runs while the phone can be seen; a newer round stops an older one.
const STOP = Symbol('stop');
let round = 0;
let seen = true;
new IntersectionObserver(([e]) => (seen = e.isIntersecting)).observe(phone);
async function sleep(ms, mine) {
  let left = ms;
  while (left > 0) {
    await new Promise((r) => setTimeout(r, 50));
    if (mine !== round) throw STOP;
    if (seen && !document.hidden) left -= 50;
  }
}
async function find(sel, mine, tries = 60) {
  for (let i = 0; i < tries; i++) {
    const root = widget?.shadowRoot;
    const hit = root && (typeof sel === 'function' ? sel(root) : root.querySelector(sel));
    if (hit) return hit;
    await sleep(80, mine);
  }
  throw new Error(`Make it yours demo: no ${sel}`);
}
async function tap(target, mine) {
  const b = phone.getBoundingClientRect();
  const t = target.getBoundingClientRect();
  const ring = document.createElement('span');
  ring.className = 'tour-tap';
  ring.style.left = `${t.left + t.width / 2 - b.left}px`;
  ring.style.top = `${t.top + t.height / 2 - b.top}px`;
  phone.append(ring);
  requestAnimationFrame(() => ring.classList.add('tour-tap--on'));
  setTimeout(() => ring.remove(), 600);
  await sleep(220, mine);
  target.click();
}
async function type(field, text, mine) {
  for (let i = 1; i <= text.length; i++) {
    field.value = text.slice(0, i);
    field.dispatchEvent(new Event('input', { bubbles: true }));
    await sleep(45 + Math.random() * 35, mine);
  }
}
const step = (words) => (said.textContent = words);

function mountPreset() {
  mount({ theme: preset().theme });
  widget.samples = SAMPLES;
  widget.inert = true;
}

async function story(mine) {
  const S = SEE[preset().theme] ?? SEE.standard;
  for (;;) {
    mountPreset();
    step('');
    await sleep(900, mine);
    step('Your user taps the button');
    await sleep(900, mine);
    await tap(await find(S.fab, mine), mine);
    await sleep(1100, mine);
    step('Picks Bug');
    await sleep(900, mine);
    await tap(await find(S.bug, mine), mine);
    await sleep(700, mine);
    step('Describes it');
    await type(await find(S.field, mine), BUG, mine);
    await sleep(700, mine);
    step('Sends it');
    await sleep(600, mine);
    await tap(await find(S.send, mine), mine);
    // Her first post asks how others should see her, once. Slowly, so the
    // question can be read before it is answered.
    const asked = await find((root) => root.querySelector(S.sent) || root.querySelector(S.name), mine);
    if (asked.tagName === 'INPUT') {
      step('Picks a name others see');
      await sleep(2400, mine);
      await type(asked, WHO, mine);
      await sleep(1600, mine);
      await tap(await find(S.saveName, mine), mine);
      await find(S.sent, mine);
      step('Sent');
    }
    await find(S.sent, mine);
    // The widget goes on to the board by itself after "Feedback sent!", as in an app.
    await find((root) => !root.querySelector(S.sent) && [...root.querySelectorAll(S.text)].find((t) => t.textContent.startsWith(BUG)), mine, 150);
    step('On the board, for everyone');
    await sleep(3200, mine);
    step('Mila adds a review');
    await sleep(700, mine);
    await tap(await find(S.write, mine), mine);
    await sleep(900, mine);
    await tap(await find(S.review, mine), mine);
    await sleep(700, mine);
    step('Four stars');
    await tap(await find((root) => root.querySelectorAll(S.star)[3], mine), mine);
    // Long enough to see the four stars light up before the words come.
    await sleep(2400, mine);
    step('Says why');
    await type(await find(S.field, mine), REVIEW, mine);
    await sleep(1000, mine);
    step('Sends it');
    await tap(await find(S.send, mine), mine);
    await find(S.sent, mine);
    await find((root) => !root.querySelector(S.sent) && [...root.querySelectorAll(S.text)].find((t) => t.textContent.startsWith(REVIEW)), mine, 150);
    step('Her review is on the board too');
    await sleep(3600, mine);
  }
}

/** A widget on the phone: the story playing in it, or its board when motion is reduced. */
function playPreset() {
  const mine = ++round;
  onPhone = `preset:${state.preset}`;
  phone.classList.toggle('phone--dark', preset().theme === 'dark');
  phone.classList.toggle('phone--pay', preset().theme === 'nimiq-pay');
  if (reduce.matches) {
    mountPreset();
    widget.setAttribute('screen', 'board');
    step('');
    return;
  }
  story(mine).catch((e) => {
    if (e !== STOP) console.warn(e);
  });
}

function stopStory() {
  round++;
  step('');
  onPhone = null;
}

// With reduced motion switched on or off, the phone starts again the right way.
reduce.addEventListener('change', () => onPhone && playPreset());

// ---- The brand boxes: the widget at work ---------------------------------------------------

/**
 * The board in a brand's box: a review that sets the rating, an idea and
 * somebody else's bug. Mila's bug comes on top of it, and her four stars
 * take the rating from 5.0 to 4.5.
 */
const LIVE_SAMPLES = [
  { kind: 'review', text: 'Fast, simple and it never asks me twice.', votes: 3, ago: 3 * 86_400_000, rating: 5, who: 'Joost' },
  { kind: 'idea', text: 'A dark mode that follows my phone', votes: 24, ago: 6 * 86_400_000, status: 'planned', who: 'Mira' },
  { kind: 'bug', text: 'The send button does nothing after I switch accounts', votes: 4, ago: 20 * 3_600_000, who: 'Sam' },
];

/** Nimiq Pay's rows are flatter than PleaseNoBugs' cards: a few more, so its board is as full. */
const LIVE_MORE = [
  { kind: 'idea', text: 'Remember the last amount I sent', votes: 11, ago: 4 * 86_400_000, who: 'Noor' },
  { kind: 'bug', text: 'The total jumps when I change the currency', votes: 2, ago: 9 * 86_400_000, status: 'done', who: 'Ben' },
  { kind: 'idea', text: 'Let me pick my own colour', votes: 1, ago: 12 * 86_400_000, who: 'Lena' },
];

/** The widget filling its little screen: no sheet edge, no round button, nothing behind it. */
const LIVE_CSS = `
  .overlay, .overlay--leaving { inset: 0 !important; width: auto !important; height: auto !important; max-height: none !important;
    border-radius: 0 !important; animation: none !important; box-shadow: none !important; }
  .overlay .app { height: 100% !important; max-height: none !important; min-height: 0 !important; }
  .backdrop, .grip, .fab { display: none !important; }
  ${PAY_CSS}
  .alike, .pay-alike { display: none !important; }
  .audience:not(.audience--private) .audience__who { display: none; }
  .send__row .btn { white-space: nowrap; }`;

/** The widget's screen, as a phone's: its size before it is scaled into the box. */
const LIVE_W = 390;
const LIVE_H = 760;

/** Every brand box in `section` plays its widget, unless motion is reduced: then its picture stays. */
function startLive(section) {
  if (reduce.matches) return;
  section.querySelectorAll('[data-live]').forEach((el) =>
    live(el).catch((e) => {
      if (e !== STOP) console.warn(e);
    }),
  );
}

/**
 * One brand box, over and over: on the board somebody taps Send feedback,
 * picks Bug, writes it and sends it, and sees it on the board; then gives
 * the app four stars and says why, and the rating takes it in. PleaseNoBugs
 * plays in Light, then Dark, then Light; Nimiq Pay in its one style.
 *
 * The widget is a phone screen scaled into the box, larger than fits: a
 * camera follows what happens (`pan`), and a mouse pointer goes to each
 * button and clicks it. The clicks are the widget's own buttons, clicked from
 * here, so what plays is what the widget does; they stay in the widget and
 * do not count as a click on the box. A visitor's click goes to the box.
 * Nothing happens while the box is out of sight, and it ends once the box is
 * gone.
 */
async function live(el) {
  const brand = el.dataset.live;
  const S = SEE[brand] ?? SEE.standard;
  const screen = el.querySelector('.ms-live__screen');
  const pointer = el.querySelector('.ms-live__cursor');
  const born = Date.now();
  let joined = false;
  let inView = false;
  new IntersectionObserver(([e]) => (inView = e.isIntersecting)).observe(el);

  const sleep = async (ms) => {
    let left = ms;
    while (left > 0) {
      await new Promise((r) => setTimeout(r, 50));
      if (el.isConnected) joined = true;
      else if (joined || Date.now() - born > 5000) throw STOP;
      if (joined && inView && !document.hidden) left -= 50;
    }
  };

  // The screen: scaled, centred, and moved up by `off` (screen px) to show what happens.
  let k = 0.5;
  let off = 0;
  const place = () => {
    const vw = el.clientWidth;
    const vh = el.clientHeight;
    if (!vw || !vh) return;
    k = Math.min((vw * 0.66) / LIVE_W, 0.7);
    off = Math.min(Math.max(off, 0), Math.max(0, LIVE_H - (vh - 32) / k));
    screen.style.transform = `translate(${(vw - LIVE_W * k) / 2}px, ${16 - off * k}px) scale(${k})`;
  };
  new ResizeObserver(place).observe(el);

  /** The camera on `target`, a part of the widget, at `at` of the box's height. */
  const pan = async (target, at = 0.5) => {
    const s = screen.getBoundingClientRect();
    const t = target.getBoundingClientRect();
    const mid = ((t.top + t.bottom) / 2 - s.top) / k;
    const before = off;
    off = (16 + mid * k - el.clientHeight * at) / k;
    place();
    if (Math.abs(off - before) * k > 3) await sleep(720);
  };
  const panTop = async () => {
    const before = off;
    off = 0;
    place();
    if (before * k > 3) await sleep(720);
  };

  /** `target` scrolled into the widget's own list, if it is out of it, without moving the page. */
  const into = async (target) => {
    for (let n = target.parentElement; n; n = n.parentElement) {
      if (!/(auto|scroll)/.test(getComputedStyle(n).overflowY) || n.scrollHeight <= n.clientHeight + 2) continue;
      const a = n.getBoundingClientRect();
      const b = target.getBoundingClientRect();
      const pad = 20 * k;
      const by = b.bottom > a.bottom - pad ? (b.bottom - a.bottom + pad) / k : b.top < a.top + pad ? -(a.top + pad - b.top) / k : 0;
      if (by) {
        n.scrollTo({ top: n.scrollTop + by, behavior: 'smooth' });
        await sleep(450);
      }
      return;
    }
  };

  // The pointer: where it is in the box, moved softly.
  let px = 0;
  let py = 0;
  const point = (x, y, now = false) => {
    px = x;
    py = y;
    if (now) pointer.style.transition = 'none';
    pointer.style.transform = `translate(${x - 4}px, ${y - 2}px)`;
    if (now) {
      void pointer.offsetWidth;
      pointer.style.transition = '';
    }
  };
  const to = async (target) => {
    const b = el.getBoundingClientRect();
    const t = target.getBoundingClientRect();
    point(t.left + t.width * 0.55 - b.left, t.top + t.height * 0.6 - b.top);
    await sleep(760);
  };
  const click = async (target) => {
    await into(target);
    await pan(target);
    await to(target);
    pointer.classList.add('ms-live__cursor--down');
    const ring = document.createElement('span');
    ring.className = 'ms-live__click';
    ring.style.left = `${px}px`;
    ring.style.top = `${py}px`;
    el.append(ring);
    setTimeout(() => ring.remove(), 500);
    await sleep(150);
    target.click();
    pointer.classList.remove('ms-live__cursor--down');
    await sleep(250);
  };
  const write = async (field, text) => {
    await pan(field, 0.42);
    await to(field);
    for (let i = 1; i <= text.length; i++) {
      field.value = text.slice(0, i);
      field.dispatchEvent(new Event('input', { bubbles: true }));
      await sleep(45 + Math.random() * 35);
    }
  };

  let board = null;
  const find = async (sel, tries = 80) => {
    for (let i = 0; i < tries; i++) {
      const root = board?.shadowRoot;
      const hit = root && (typeof sel === 'function' ? sel(root) : root.querySelector(sel));
      if (hit) return hit;
      await sleep(80);
    }
    throw new Error(`Make it yours box: no ${sel}`);
  };
  const onBoard = (text) => (root) => !root.querySelector(S.sent) && [...root.querySelectorAll(S.text)].find((t) => t.textContent.startsWith(text));
  const mountLive = (theme) => {
    board?.remove();
    const w = document.createElement('please-no-bugs');
    for (const [a, v] of Object.entries({ demo: '', mode: 'floating', screenshots: 'off', server: BOARD_SERVER, theme, start: 'board', screen: 'board', 'data-own-theme': '' })) w.setAttribute(a, v);
    w.samples = brand === 'nimiq-pay' ? [...LIVE_SAMPLES, ...LIVE_MORE] : LIVE_SAMPLES;
    w.inert = true;
    // Its clicks come from here: they stay in the widget, and do not open the box it is in.
    w.addEventListener('click', (e) => {
      if (!e.isTrusted) e.stopPropagation();
    });
    screen.append(w);
    customElements.whenDefined('please-no-bugs').then(() => {
      const style = document.createElement('style');
      style.textContent = LIVE_CSS;
      w.shadowRoot?.append(style);
    });
    board = w;
    off = 0;
    place();
  };

  for (let n = 0; ; n++) {
    // A new board, PleaseNoBugs in its other look; the old one fades out first.
    if (n) {
      el.classList.add('ms-live--fade');
      await sleep(400);
    }
    mountLive(brand === 'nimiq-pay' ? 'nimiq-pay' : n % 2 ? 'dark' : 'light');
    await find(S.write);
    point(el.clientWidth * 0.8, el.clientHeight * 0.9, true);
    el.classList.remove('ms-live--fade');
    el.classList.add('ms-live--on');
    await sleep(1500);

    // A bug, from the board.
    await click(await find(S.write));
    await sleep(600);
    await click(await find(S.bug));
    await sleep(500);
    await write(await find(S.field), BUG);
    await sleep(500);
    await click(await find(S.send));
    const asked = await find((root) => root.querySelector(S.sent) || root.querySelector(S.name));
    if (asked.tagName === 'INPUT') {
      await write(asked, WHO);
      await sleep(500);
      await click(await find(S.saveName));
    }
    const mine = await find(onBoard(BUG), 150);
    await sleep(300);
    await into(mine);
    await pan(mine);
    await sleep(2200);

    // Then four stars, and why.
    await click(await find(S.write));
    await sleep(600);
    await click(await find(S.review));
    await sleep(500);
    await click(await find((root) => root.querySelectorAll(S.star)[3]));
    await sleep(500);
    await write(await find(S.field), REVIEW);
    await sleep(500);
    await click(await find(S.send));
    await find(onBoard(REVIEW), 150);
    await sleep(300);

    // The rating, with hers in it.
    const rating = board.shadowRoot.querySelector(S.rating);
    if (rating) {
      await into(rating);
      await pan(rating, 0.35);
      await to(rating);
    } else await panTop();
    await sleep(2800);
  }
}

// ---- The steps -------------------------------------------------------------------------

const ICON = {
  next: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
  copy: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="8" y="8" width="13" height="13" rx="2.5"/><path d="M16 8V5.5A2.5 2.5 0 0 0 13.5 3h-8A2.5 2.5 0 0 0 3 5.5v8A2.5 2.5 0 0 0 5.5 16H8"/></svg>',
  code: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 7l-5 5 5 5M16 7l5 5-5 5"/></svg>',
};

/** The mouse pointer in a live box. */
const POINTER =
  '<svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true"><path d="M4 2.5v15.2l4.1-3.9 2.7 6 2.9-1.3-2.7-5.9h5.7z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';

/** The pictures of the boxes, from Figma (parts frame 510:2). */
const PICS = 'assets/make-it-yours/';

/**
 * A box to pick: its picture, its title and line, and the round arrow. With
 * `live`, the brand's widget at work over the picture (see `startLive`), the
 * picture staying underneath until it is ready, and in its place when motion
 * is reduced.
 */
const box = (act, pic, title, line, tag, isLive = false) => `
  <button type="button" class="ms-box" data-act="${act}">
    <span class="ms-box__media">
      <img class="ms-box__pic" src="${PICS}${pic}.png" alt="" width="376" height="208" />
      ${
        isLive
          ? `<span class="ms-live" data-live="${pic}" aria-hidden="true">
        <span class="ms-live__screen"></span>
        <span class="ms-live__sticker"><img src="${pic === 'nimiq-pay' ? `${PICS}nimiq-pay-icon.svg` : 'assets/logo.svg'}" alt="" /></span>
        <span class="ms-live__cursor">${POINTER}</span>
      </span>`
          : ''
      }
    </span>
    <span class="ms-box__foot">
      <span class="ms-box__words">
        <span class="ms-box__title">${title}${tag ? `<span class="ms-box__tag">${tag}</span>` : ''}</span>
        <span class="ms-box__line">${line}</span>
      </span>
      <span class="ms-box__go" aria-hidden="true">${ICON.next}</span>
    </span>
  </button>`;

/** The words over a step: its kicker, its heading and its line. */
const head = (kicker, title, lead, big = false) => `
  ${kicker ? `<p class="ms-kicker">${kicker}</p>` : ''}
  <${big ? 'h1' : 'h2'} tabindex="-1">${title}</${big ? 'h1' : 'h2'}>
  ${lead ? `<p class="ms-lead">${lead}</p>` : ''}`;

const copyButtons = `
  <div class="ms-actions">
    <button type="button" class="btn" data-copy="ai">${ICON.copy}Copy prompt</button>
    <button type="button" class="btn btn--quiet" data-peek="prompt" aria-expanded="false" aria-controls="peek">${ICON.code}See the prompt</button>
  </div>
  <p class="ms-paste">Paste it into Claude, Cursor or ChatGPT.</p>`;

const STEPS = {
  // A brand: the page's first step.
  brands: {
    layout: 'center',
    html: () => `
      ${head('Make it yours', 'Pick a brand.', 'Each brand comes with its own widgets.', true)}
      <div class="ms-boxes">
        ${box('brand-pnb', 'pleasenobugs', 'PleaseNoBugs', 'Light and dark.', '', true)}
        ${box('brand-pay', 'nimiq-pay', 'Nimiq Pay', 'Built for Nimiq. One widget.', 'NEW', true)}
      </div>`,
  },

  // A widget of the brand.
  widgets: {
    layout: 'center',
    html: () => `
      ${head('PleaseNoBugs', 'Pick a widget.', 'Pick the one that sits best in your app.')}
      <div class="ms-boxes">
        ${box('light', 'light', 'Light', 'White, for light apps.')}
        ${box('dark', 'dark', 'Dark', 'Black, for dark apps.')}
      </div>`,
  },

  // The widget, ready: the prompt, and the phone where somebody uses it.
  ready: {
    layout: 'split',
    phone: true,
    html: () => `
      ${head(preset().name ? `${preset().brand} · ${preset().name}` : preset().brand, 'Your widget<br />is ready.', 'Copy one prompt. Your AI agent adds the widget to your app and asks you the rest.', true)}
      ${copyButtons}`,
    phoneFor: () => (onPhone === `preset:${state.preset}` ? null : playPreset),
  },
};

// ---- Moving between steps: the whole step slides, the phone stays where it can -----------

const DURATION = 460;
const EASE = 'cubic-bezier(.22,.61,.36,1)';
const stack = [];
let current = null;
let moving = false;

function go(id) {
  if (moving) return;
  stack.push(id);
  show(id, 1);
}

function back() {
  if (moving || stack.length < 2) return;
  stack.pop();
  show(stack.at(-1), -1);
}

async function show(id, dir) {
  const def = STEPS[id];
  const old = current;
  const oldId = old?.dataset.step;
  const hadPhone = Boolean(oldId && STEPS[oldId].phone);
  const hasPhone = Boolean(def.phone);

  // What the step before was doing stops: the story on the phone, the prompt open under the frame.
  if (oldId === 'ready' && id !== 'ready') stopStory();
  showPeek('');

  const next = document.createElement('section');
  next.className = `ms-step ms-step--${def.layout}`;
  next.dataset.step = id;
  next.innerHTML = def.html();
  current = next;
  startLive(next);

  // The phone gets what this step shows before it slides in.
  if (hasPhone) def.phoneFor?.()?.();
  if (hasPhone) writeCode();

  const hasBack = stack.length > 1;
  backBtn.setAttribute('aria-hidden', String(!hasBack));
  backBtn.tabIndex = hasBack ? 0 : -1;

  if (!old) {
    track.append(next);
    stage.hidden = !hasPhone;
    arrive(next);
    return;
  }

  moving = true;
  const W = screenEl.clientWidth;
  const h0 = screenEl.offsetHeight;

  // The height it ends at: measured with the new step in place of the old.
  old.hidden = true;
  stage.hidden = !hasPhone;
  track.append(next);
  const h1 = screenEl.offsetHeight;
  old.hidden = false;
  stage.hidden = !(hasPhone || hadPhone);
  next.style.cssText = 'position:absolute;top:0;left:0;right:0;';
  screenEl.style.height = `${h0}px`;

  // Between two steps with the phone it stays put; on a wide screen the words slide under a clip, not under the phone.
  const keepPhone = hadPhone && hasPhone;
  if (keepPhone && wide.matches) track.style.clipPath = `inset(-40px ${stage.offsetWidth}px -40px 0)`;

  const fade = reduce.matches;
  const time = { duration: fade ? 200 : DURATION, easing: EASE, fill: 'both' };
  const out = fade ? [{ opacity: 1 }, { opacity: 0 }] : [{ transform: 'translateX(0)' }, { transform: `translateX(${-dir * W}px)` }];
  const into = fade ? [{ opacity: 0 }, { opacity: 1 }] : [{ transform: `translateX(${dir * W}px)` }, { transform: 'translateX(0)' }];
  const runs = [old.animate(out, time), next.animate(into, time), screenEl.animate([{ height: `${h0}px` }, { height: `${h1}px` }], time)];
  if (!keepPhone && hasPhone) runs.push(stage.animate(into, time));
  else if (!keepPhone && hadPhone) runs.push(stage.animate(out, time));
  await Promise.all(runs.map((a) => a.finished));

  old.remove();
  next.style.cssText = '';
  track.style.clipPath = '';
  screenEl.style.height = '';
  stage.hidden = !hasPhone;
  for (const a of runs) a.cancel();
  moving = false;
  arrive(next);
}

/** A step is in: its heading gets the focus, and the frame comes into view. */
function arrive(el) {
  el.querySelector('h1, h2')?.focus({ preventScroll: true });
  const top = screenEl.getBoundingClientRect().top;
  if (top < 0) window.scrollTo({ top: window.scrollY + top - 88, behavior: reduce.matches ? 'auto' : 'smooth' });
}

// ---- Clicks --------------------------------------------------------------------------------

const pick = (id) => () => {
  state.preset = id;
  go('ready');
};

const ACTS = {
  'brand-pnb': () => go('widgets'),
  'brand-pay': pick('nimiq-pay'),
  light: pick('light'),
  dark: pick('dark'),
};

backBtn.addEventListener('click', back);

track.addEventListener('click', (e) => {
  const act = e.target.closest('[data-act]');
  if (act && ACTS[act.dataset.act]) ACTS[act.dataset.act](act);
});

// ---- The code -----------------------------------------------------------------------

const attr = (v) => v.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/** The script tag and the element, with the widget picked. */
function html() {
  const attrs = [
    ['project', 'YOUR_PROJECT_ID'],
    ['server', 'https://YOUR_SERVER'],
    ['mode', state.mode],
    ['theme', preset().theme],
  ];
  return [`<script src="https://unpkg.com/pleasenobugs@${SERIES}"></script>`, `<please-no-bugs`, ...attrs.map(([k, v]) => `  ${k}="${attr(v)}"`), `></please-no-bugs>`].join('\n');
}

function highlight(code) {
  const e = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const span = (cls, s) => `<span class="${cls}">${e(s)}</span>`;
  const re = /(\/\*[\s\S]*?\*\/)|("(?:[^"\\\n]|\\.)*")|(<\/?[a-z-]+|>)|(\s)([a-z-]+)(?==)/g;
  let out = '';
  let last = 0;
  for (const m of code.matchAll(re)) {
    out += e(code.slice(last, m.index));
    if (m[1]) out += span('c', m[1]);
    else if (m[2]) out += span('s', m[2]);
    else if (m[3]) out += span('t', m[3]);
    else out += m[4] + span('a', m[5]);
    last = m.index + m[0].length;
  }
  return out + e(code.slice(last));
}

const HUB = 'https://cdn.jsdelivr.net/npm/@nimiq/hub-api@1.15.0/dist/standalone/HubApi.standalone.es.js';
const SIGNER = [
  "  const hub = new HubApi('https://hub.nimiq.com');",
  "  const hex = (b) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');",
  "  document.querySelector('please-no-bugs').signer = async (message) => {",
  "    const r = await hub.signMessage({ appName: 'Your app', message }); // your app's name, shown in the wallet",
  '    return { address: r.signer, publicKey: hex(r.signerPublicKey), signature: hex(r.signature) };',
  '  };',
];
function npmSignerOnly() {
  return ["import { insideNimiqPay } from 'pleasenobugs';", "import HubApi from '@nimiq/hub-api';", '', '// Once the element is in the page. Outside Nimiq Pay,', '// users sign with their Nimiq wallet through the Nimiq Hub.', 'if (!insideNimiqPay()) {', ...SIGNER, '}'].join('\n');
}
function htmlRoute() {
  const signer = ['', '<!-- Outside Nimiq Pay, users sign with their Nimiq wallet through the Nimiq Hub. -->', '<script type="module">', `  import HubApi from '${HUB}';`, '  if (!PleaseNoBugs.insideNimiqPay()) {', ...SIGNER.map((l) => `  ${l}`), '  }', '</script>'].join('\n');
  return `${html()}${signer}\n`;
}
function npmSteps() {
  const tag = html().split('\n').slice(1).join('\n');
  const [imports, signer] = npmSignerOnly().split('\n\n');
  return `npm install pleasenobugs@${VERSION} @nimiq/hub-api\n\n// Once, at startup:\n${imports}\n\n<!-- Where the board goes: -->\n${tag}\n\n${signer}\n`;
}

const PLACE = {
  floating: 'It draws a round button in the bottom-right corner by itself. Put the element once, near the root, so it is on every screen.',
  inline: 'It fills the element it is in. Give the app a Feedback page or panel, for example behind a Feedback item in its menu, and put it there with a height, such as the full height of that page.',
  overlay: "It covers the screen as soon as it is in the page. Show it from the app's own Feedback button or menu item, and take it away when it fires pleasenobugs:close.",
};
const APP_LOGIN = [
  "- If this app already has its users sign a login message with their Nimiq wallet (look in its code for Nimiq Pay's sign(), the Hub's signMessage() or similar), reuse it so nobody signs twice. Once the user is signed in, hand the widget that signature: document.querySelector('please-no-bugs').appLogin = { address, publicKey, signature, message } (publicKey and signature as hex, message exactly as signed), and set it to null when they sign out. The server must accept that message: PNB_PROJECT_LOGIN_MESSAGE is the message, or, if it carries something that changes every time (a date, a nonce), its fixed start followed by * (at least 12 characters before the *). Tell me what you found and what you wired.",
  '- If the app has no such login, add nothing for it: the widget asks the wallet to sign once by itself, at the first vote or post.',
].join('\n');

/** What the agent should know about the widget picked: Nimiq Pay's fonts. */
function lookNotes() {
  if (preset().theme !== 'nimiq-pay') return [];
  return [
    "- The Nimiq Pay style is drawn in the fonts Mulish (400, 600, 700) and Fira Mono (500), which the widget does not load itself. If the app does not load them yet, add them, self-hosted (for example npm install @fontsource/mulish @fontsource/fira-mono and import '@fontsource/mulish/400.css', '/600.css', '/700.css' and '@fontsource/fira-mono/500.css' once), not from a font service that tracks visitors. Without them it takes the app's own font.",
  ];
}

function prompt() {
  return [
    `Hi! Please add PleaseNoBugs to this app: a feedback board where its users report bugs, share ideas and write reviews, as one web component. I chose its look on PleaseNoBugs' "Make it yours" page; it is in the code below.`,
    `Docs: ${REPO}`,
    '',
    '1. The server',
    'The widget talks to a PleaseNoBugs server that I run myself, so nobody else holds the feedback. First ask me whether I have one. If I do, ask me for its project id and its address: it prints both in its log every time it starts.',
    "If not, show me the four ways below side by side, briefly and without picking one for me: what each depends on and what it asks of me. Let me choose, then walk me through only that one. Whichever it is, the server is one container and every post is in one file, pleasenobugs.db, so I can move later by copying it. Each way needs the same three values: PNB_PROJECT_NAME (what users call this app), PNB_PROJECT_ORIGINS (where it runs, comma-separated, the local dev address too, like https://my.app,http://localhost:5173) and PNB_PROJECT_OWNER (my NQ... wallet address, which answers posts).",
    '- Railway. Depends on Railway; no command line. I open https://railway.com/deploy/PdvdtB, sign in and fill in the three fields, then paste you what Deploy Logs says.',
    `- This app's own backend, if it has a Node one (Node 22.13 or newer). Depends on nothing new. npx @pleasenobugs/server create-project --name "..." --origin https://... --owner "NQ...", then npx @pleasenobugs/server. Or mount it in Express: ${REPO}/tree/main/packages/server`,
    '- Docker on a server I rent (a VPS, or Coolify on one). Depends on whoever rents me the machine, and I can switch. docker-compose.yml from the repo, a .env with PNB_DOMAIN and the three values, then docker compose up -d; Caddy in it gets the HTTPS certificate by itself; the project id is in docker compose logs pleasenobugs.',
    `- My own hardware (a Raspberry Pi, a NAS). Depends on my internet connection, a domain name, and keeping it switched on. The same Docker setup, with the domain pointing at my connection and ports 80 and 443 open, or behind a Cloudflare Tunnel without Caddy: ${REPO}#readme`,
    'If the app has its own wallet login (see 2), also set PNB_PROJECT_LOGIN_MESSAGE. On a server that already runs, add it as a variable and restart it: a server with one board adds it to that board by itself.',
    'Never make up my wallet address, the project id or the server address: ask me.',
    '',
    '2. The widget',
    'Add this, with YOUR_PROJECT_ID and https://YOUR_SERVER replaced by the real values:',
    '',
    html(),
    '',
    '- Plain HTML: the script once, the element where it goes.',
    `- With a bundler (React, Vue, Svelte, ...): npm install pleasenobugs@${VERSION}, import 'pleasenobugs' once at startup, and render <please-no-bugs> with the same attributes. It is a custom element: write the attributes as they are.`,
    ...lookNotes(),
    `- The code above opens it as a round button in the corner (mode="floating"). First ask me how it should open, and adjust the code to what I pick:\n  - floating: ${PLACE.floating}\n  - inline: ${PLACE.inline}\n  - overlay: ${PLACE.overlay}`,
    `- Ask me where this app runs. Inside Nimiq Pay the wallet signs by itself. Anywhere else, such as a web app in a desktop browser, users sign with their Nimiq wallet through the Nimiq Hub: add this as well (npm install @nimiq/hub-api), with 'Your app' as this app's name; inside Nimiq Pay the check skips it. Without a signer or an app login, the board can only be read outside Nimiq Pay.\n\n${npmSignerOnly()}\n\n${APP_LOGIN}`,
    '- If it runs inside Nimiq Pay: Pay draws its own bar at the top. If this app already measures how much of the page it covers, pass that on: please-no-bugs { --pnb-inset-top: ...; --pnb-inset-bottom: ...; }',
    `- Keep the version as written: @${SERIES} brings the ${SERIES} fixes by itself, never a newer version that could change how the board looks.`,
    '',
    '3. Check it',
    'Start the app, open the widget and make sure the board loads. With the app login wired, a signed-in user posts and votes without signing again. Without it, the first vote or post asks the wallet to sign once: inside Nimiq Pay a short confirmation, in a browser the Nimiq Hub, which the board also offers on top as "Sign in with Nimiq". To answer posts, I sign in with the owner wallet.',
  ].join('\n');
}

// ---- Copying, the prompt under the frame, the toast ---------------------------------------

const COPIES = {
  html: () => [htmlRoute(), 'Code copied'],
  npm: () => [npmSteps(), 'npm steps copied'],
  ai: () => [`${prompt()}\n`, "Prompt copied. Paste it into your agent's chat."],
};

const peek = $('peek');

function writeCode() {
  for (const el of peek.querySelectorAll('[data-code]')) {
    const text = COPIES[el.dataset.code]()[0];
    if (el.dataset.code === 'ai') el.textContent = text;
    else el.innerHTML = highlight(text);
  }
}

/** The prompt or the code, opened under the frame and brought into view, or closed (`''`). */
function showPeek(part) {
  const was = peek.dataset.open;
  peek.dataset.open = part;
  peek.hidden = !part;
  for (const el of peek.querySelectorAll('[data-part]')) el.hidden = el.dataset.part !== part;
  for (const b of peek.querySelectorAll('[role="tab"]')) b.setAttribute('aria-selected', String(b.dataset.peek === part));
  for (const b of document.querySelectorAll('.ms-actions [data-peek]')) b.setAttribute('aria-expanded', String(Boolean(part)));
  if (part && !was) peek.scrollIntoView({ behavior: reduce.matches ? 'auto' : 'smooth', block: 'start' });
}

document.addEventListener('click', async (e) => {
  const tab = e.target.closest('#peek [role="tab"][data-peek]');
  if (tab) return showPeek(tab.dataset.peek);
  // See the prompt toggles: open on the prompt, or closed again.
  if (e.target.closest('.ms-actions [data-peek]')) {
    writeCode();
    return showPeek(peek.dataset.open ? '' : 'prompt');
  }
  const btn = e.target.closest('[data-copy]');
  if (!btn) return;
  const [text, saidIt] = COPIES[btn.dataset.copy]();
  try {
    await navigator.clipboard.writeText(text);
    toast(saidIt);
  } catch {
    writeCode();
    showPeek(btn.dataset.copy === 'ai' ? 'prompt' : 'code');
    toast('Copying was blocked: select it below instead');
  }
});

let toastTimer;
function toast(text) {
  const el = $('toast');
  el.textContent = text;
  el.classList.add('toast--on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('toast--on'), 2400);
}

// ---- Off it goes ------------------------------------------------------------------------

stack.push('brands');
show('brands', 1);
