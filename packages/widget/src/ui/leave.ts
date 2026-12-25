/**
 * What is on its way out. The screen or sheet itself is gone at once, so what
 * is under it can be used right away; a copy of it, which nothing can tap,
 * finishes the movement.
 */

/** Rows of a list: those out of view are left out of the copy. */
const ROWS = '.list > li, .pay-list > li';
/** Down again, as the whole widget goes when it closes. */
const DOWN: KeyframeAnimationOptions = { duration: 220, easing: 'cubic-bezier(0.4, 0, 1, 1)', fill: 'forwards' };
/** A computer's panel, back to the height of what is in it. */
const SHRINK: KeyframeAnimationOptions = { duration: 200, easing: 'cubic-bezier(0.2, 0, 0, 1)' };

export const mayMove = (el: Element) =>
  typeof el.animate === 'function' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * A copy of a screen that is about to go, as it looks now. Rows out of view
 * stay empty in it, so a long board costs little. `place` puts its scrollers
 * where they were, once it is on the page.
 */
export function copyOf(screen: HTMLElement, { top, bottom }: { top: number; bottom: number }) {
  const typed = screen.querySelectorAll('textarea');
  const rows = [...screen.querySelectorAll<HTMLElement>(ROWS)].map((row) => row.getBoundingClientRect());
  const scrolls = [...screen.querySelectorAll('.scroll, .sheet')].map((el) => el.scrollTop);
  const copy = screen.cloneNode(true) as HTMLElement;
  copy.querySelectorAll('textarea').forEach((field, i) => (field.value = typed[i].value));
  copy.querySelectorAll<HTMLElement>(ROWS).forEach((row, i) => {
    if (rows[i] && (rows[i].bottom < top || rows[i].top > bottom)) {
      row.replaceChildren();
      row.style.height = `${rows[i].height}px`;
    }
  });
  const inside = copy.querySelectorAll('.scroll, .sheet');
  const place = () => inside.forEach((el, i) => (el.scrollTop = scrolls[i] ?? 0));
  copy.querySelectorAll('.turned').forEach((old) => old.remove());
  return { copy, place };
}

/** The layer a copy is in: over everything, and nothing to a tap, the keyboard or a screen reader. */
export function layerFor(copy: HTMLElement, more = '') {
  const layer = document.createElement('div');
  layer.className = `turned${more}`;
  layer.setAttribute('aria-hidden', 'true');
  layer.inert = true;
  layer.append(copy);
  return layer;
}

/**
 * Let a sheet go down again, the way it came, and the dimming with it. Call it
 * while the sheet is still there; what it answers puts the copy in `home`,
 * once the sheet is gone.
 */
export function sink(scrim: HTMLElement): (home: Element | null) => void {
  const sheet = scrim.querySelector<HTMLElement>(':scope > .sheet');
  const box = sheet?.getBoundingClientRect();
  if (!sheet || !box?.height || !mayMove(scrim)) return () => {};
  const { copy, place } = copyOf(scrim, scrim.getBoundingClientRect());
  const goes = copy.querySelector<HTMLElement>(':scope > .sheet')!;
  // As it stands now, whatever a keyboard that goes with it changes.
  const { paddingBottom, backgroundColor } = getComputedStyle(scrim);
  copy.style.paddingBottom = paddingBottom;
  const looks = getComputedStyle(sheet);
  Object.assign(goes.style, {
    height: `${box.height}px`,
    maxHeight: 'none',
    marginBottom: looks.marginBottom,
    paddingBottom: looks.paddingBottom,
  });
  const panel = scrim.closest<HTMLElement>('.overlay');
  const low = panel?.classList.contains('overlay--low') ? ' overlay--low' : '';
  const kept = ['--_under', '--_field'].map((name) => [name, panel?.style.getPropertyValue(name)] as const);
  const { height } = scrim.getBoundingClientRect();
  return (home) => {
    if (!home?.isConnected) return;
    const layer = layerFor(copy, ` turned--over${low}`);
    // A board in a page hangs from its top: one that gets longer or shorter
    // with what was picked leaves the sheet where it stood.
    if (!panel) Object.assign(layer.style, { bottom: 'auto', height: `${height}px` });
    for (const [name, value] of kept) if (value) layer.style.setProperty(name, value);
    home.append(layer);
    place();
    const done = () => {
      // The panel had grown for a sheet taller than the screen under it.
      const before = panel?.offsetHeight ?? 0;
      layer.remove();
      const after = panel?.offsetHeight ?? 0;
      if (panel?.isConnected && before - after >= 1) panel.animate([{ height: `${before}px` }, { height: `${after}px` }], SHRINK);
    };
    copy.animate([{ backgroundColor }, { backgroundColor: 'transparent' }], DOWN);
    goes.animate([{ transform: 'none' }, { transform: `translateY(calc(100% + ${paddingBottom}))` }], DOWN).finished.then(done, done);
  };
}

let turning = false;
/** Draw one screen in the place of another: a sheet that goes with it does not go down by itself. */
export function inOneTurn(draw: () => void) {
  turning = true;
  try {
    draw();
  } finally {
    turning = false;
  }
}

/** For a sheet on its way out: down, unless its screen takes care of that, or another sheet takes its place. */
export function sinkAway(scrim: HTMLElement | null) {
  const home = scrim?.parentElement;
  if (turning || !scrim || !home) return;
  const down = sink(scrim);
  queueMicrotask(() => {
    if (![...home.children].some((el) => el.matches('.scrim'))) down(home);
  });
}
