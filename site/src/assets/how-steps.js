/**
 * How it works, on the home page: three steps beside one picture of "your
 * app" (index.html, .hw-steps; the looks in site.css). The picture follows
 * the steps: in step 1 the widget in its two places, a round button in a
 * corner and then a page of its own; in step 2 the tiles; in step 3 the board
 * with your answer. Like the billboard it moves on by itself, but only while
 * it is in sight and the tab is shown; keyboard focus in it, or a pointer on
 * the picture, holds it. The step that is up has a timer that fills until the
 * next picture, in two parts for step 1. A click on a step shows it, and from
 * there it goes on; a click on step 1 while it is up shows its other place.
 * With reduced motion nothing moves on by itself.
 */
const root = document.getElementById('hw-steps');
const stage = root?.querySelector('.hw-stage');
const steps = [...(root?.querySelectorAll('.hw-step') ?? [])];

/** What the picture shows, in order: its scene, the step it belongs to, and how long it stays, in ms. */
const SCENES = [
  { scene: 'corner', step: 0, stay: 3500 },
  { scene: 'page', step: 0, stay: 3500 },
  { scene: 'choose', step: 1, stay: 4000 },
  { scene: 'answer', step: 2, stay: 5000 },
];
const still = matchMedia('(prefers-reduced-motion: reduce)');

let at = 0;
let left = SCENES[0].stay;
let inView = false;
let held = false;

/** The first scene of step `k`. */
const firstOf = (k) => SCENES.findIndex((s) => s.step === k);

/** Scene `i` up, its step open, the clock starting over. */
function show(i) {
  at = i;
  left = SCENES[i].stay;
  root.dataset.scene = SCENES[i].scene;
  steps.forEach((b, k) => {
    const on = k === SCENES[i].step;
    b.classList.toggle('is-on', on);
    if (on) b.setAttribute('aria-current', 'step');
    else b.removeAttribute('aria-current');
  });
  setTime(0);
}

/** The timers: parts of scenes already shown full, the one that is up at `p`, the rest empty. */
function setTime(p) {
  steps.forEach((b, k) => {
    const first = firstOf(k);
    b.querySelectorAll('.hw-step__time i').forEach((part, j) => {
      const i = first + j;
      part.style.setProperty('--p', (i < at ? 1 : i === at ? p : 0).toFixed(3));
    });
  });
}

/** The clock: it only runs while the steps can be watched. */
async function run() {
  const tick = 100;
  for (;;) {
    await new Promise((r) => setTimeout(r, tick));
    if (!inView || held || document.hidden) continue;
    left -= tick;
    setTime(1 - Math.max(0, left) / SCENES[at].stay);
    if (left <= 0) show((at + 1) % SCENES.length);
  }
}

if (root && stage && steps.length === 3) {
  steps.forEach((b, k) =>
    b.addEventListener('click', () => {
      const first = firstOf(k);
      // The step that is up, with a second place: show the other one.
      if (SCENES[at].step === k && SCENES[first + 1]?.step === k) show(at === first ? first + 1 : first);
      else show(first);
    }),
  );
  show(0);
  if (still.matches) {
    root.classList.add('hw-steps--still');
  } else {
    new IntersectionObserver(([e]) => (inView = e.isIntersecting), { threshold: 0.4 }).observe(root);
    // Held while the keyboard is in it (a click is not), or a pointer rests on the picture.
    const keyIn = () => root.contains(document.activeElement) && document.activeElement.matches(':focus-visible');
    root.addEventListener('focusin', () => (held = keyIn() || stage.matches(':hover')));
    root.addEventListener('focusout', (e) => (held = (root.contains(e.relatedTarget) && keyIn()) || stage.matches(':hover')));
    stage.addEventListener('pointerenter', () => (held = true));
    stage.addEventListener('pointerleave', () => (held = keyIn()));
    void run();
  }
}
