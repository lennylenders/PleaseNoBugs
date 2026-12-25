/**
 * The sheet on a phone: how it fits what a keyboard leaves of the screen, and
 * how it gets from one screen to the next.
 *
 * A keyboard is what makes that hard. It comes a tenth of a second after the
 * tap that asks for it, everything has to fit above it, and what a browser
 * tells about it on the way is not always true. So two rules:
 *
 * - **The sheet never changes size for it.** It stays as high as the page was
 *   without a keyboard, which covers its foot. The page getting shorter then
 *   changes nothing in it: nothing to lay out again, nothing to draw again,
 *   no blank frame.
 * - **It moves once,** from the tap on. The tiles and writing are the same
 *   sheet, as high and with the same title line, and writing looks the same
 *   with a keyboard as without: only its foot goes up and down with it.
 */
import { insideNimiqPay } from '../signer.js';
import { copyOf, inOneTurn, layerFor, sink } from './leave.js';

/** What a tap does to the keyboard: opens it, shuts it, or nothing. */
export type Keyboard = 'open' | 'shut' | null;
/** Which way a screen goes: further in, or back to where somebody came from. */
export type Way = 1 | -1;
/** Draw another screen in the sheet, as one movement. `draw` has drawn it when it returns. */
export type Turn = (keyboard: Keyboard, draw: () => void, way?: Way) => void;

/** What lies above a page that starts under Nimiq Pay's own bar: more than a phone's bar at the foot, which is 48 px. */
const ABOVE_PAGE_PX = 64;
/** What a keyboard takes at least; a browser's own bars that come and go take less. */
const KEYBOARD_PX = 120;
/** With this little of the page left there is a keyboard on it: the writing screen draws itself smaller. */
const LOW_PX = 472;
/** Of the whole screen, what a keyboard takes with its row of suggestions: only until the first one has been seen. */
const KEYBOARD_SHARE = 0.43;
/** A keyboard that is not there by now is not coming: one of keys, or one that floats. */
const KEYBOARD_WAIT_MS = 900;
/**
 * How long a keyboard that just came or went is taken for that, whatever the
 * page says. Android's web view first covers the page with it, then for a
 * moment does not, and only then makes the page shorter.
 */
const HOLD_MS = 400;

/** Between the title and the field, once that is brought up under it. */
const FIELD_GAP_PX = 4;
/** What the button above the keyboard takes of the form: `scroll-padding-bottom` in the styles. */
const FOOT_PX = 72;
/** How long after its keyboard is there a phone may still scroll to the field by itself. */
const PIN_MS = 600;

/** About as long as a phone's keyboard takes, and like it quick to start and slow to land. */
const GLIDE: KeyframeAnimationOptions = { duration: 280, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' };
/**
 * From screen to screen: the old one is gone at once, a little to the side it
 * leaves on, and the new one comes a little way in from the other. Going back
 * is the same the other way round. Short, so it never stands in the way, and
 * never two screens to be read through each other.
 */
const LEAVE_MS = 90;
const LEAVE_PX = 10;
const ENTER_PX = 24;
const ENTER: KeyframeAnimationOptions = { duration: 240, easing: 'cubic-bezier(0.2, 0, 0, 1)', id: 'enter' };


/** What stands on the writing screen and moves when it gets more or less room. */
const PARTS =
  '.scrim > .sheet, .scroll, .pay-field, .pay-small, .pay-shot-row, .pay-write__foot, .compose > *, ' +
  // What stands at the foot of a screen, or of a list, and goes above the keyboard too.
  '.app > .pay-foot, .app > .pay-bar, .app > .foot > *';
/** What carries parts of its own along, which then only move within it. */
const CARRIERS = '.scrim > .sheet, .scroll';

/** What the keyboard took the last time: 0 when none came, null when none was asked for yet. */
let usual: number | null = null;
/** Where that waits for the next visit, for this screen: a first tap then moves everything to the right place at once. */
const KEPT = 'pleasenobugs.keyboard';
const screenSize = () => `${window.screen.width}x${window.screen.height}`;
const recall = (): number | null => {
  try {
    const [size, px] = (globalThis.localStorage?.getItem(KEPT) ?? '').split(':');
    return size === screenSize() && Number(px) >= KEYBOARD_PX && Number(px) < window.screen.height ? Number(px) : null;
  } catch {
    return null;
  }
};
const keep = (px: number) => {
  try {
    if (recall() !== px) globalThis.localStorage?.setItem(KEPT, `${screenSize()}:${px}`);
  } catch {
    // Storage off: known for this visit only.
  }
};

interface Box {
  y: number;
  w: number;
  h: number;
}

/** How the sheet is laid out: everything its place and shape depend on. */
interface Fit {
  /** The page's height without a keyboard, which the sheet keeps. */
  page: number;
  /** How much shorter the page is now (Android): only for the sheet's own end, out of sight. */
  below: number;
  /** What the keyboard covers of the sheet's foot. */
  under: number;
  /** How far an iPhone moved the page for it. */
  pan: number;
  low: boolean;
  lifts: boolean;
}

/**
 * Keep the sheet inside a phone's screen, and what counts above its keyboard.
 *
 * - **The top.** On Android `env(safe-area-inset-top)` is the height of the
 *   status bar, also inside Nimiq Pay, whose own bar already keeps the page
 *   clear of it: that room would count twice. When there is a bar above the
 *   page, the inset is nothing. Numbers the app hands in itself still win.
 * - **The keyboard.** Android makes the page shorter; an iPhone lays the
 *   keyboard over it and only tells `visualViewport`. Either way the sheet
 *   keeps its height (`--_page`) and hears what is covered (`--_under`).
 * - **Little height left** puts `overlay--low` on the panel, and a screen that
 *   lifts its own foot above the keyboard `overlay--lifts`, for the styles.
 * - **A tap on the field** brings its top up under the title: what somebody
 *   types is what counts then, not the picture under it. From the tap on, in
 *   one movement with the keyboard, and it stays there: a phone that scrolls
 *   to the field by itself is put back before anybody sees it.
 * - **The height the field has above the keyboard** stays in `--_field`, for
 *   when the keyboard goes.
 *
 * `stop` undoes it.
 */
export function fitPhone(panel: HTMLElement): { turn: Turn; stop: () => void } {
  const root = panel.getRootNode();
  const host = root instanceof ShadowRoot ? (root.host as HTMLElement) : null;
  if (host && insideNimiqPay() && window.screen.height - window.innerHeight >= ABOVE_PAGE_PX) {
    host.style.setProperty('--_safe-top', '0px');
  } else {
    host?.style.removeProperty('--_safe-top');
  }

  const phone = window.matchMedia('(max-width: 639px)');
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  const touch = window.matchMedia('(pointer: coarse)');
  const view = window.visualViewport;
  const animates = () => !calm.matches && typeof panel.animate === 'function';
  const moves = () => phone.matches && animates();

  /** The page's height without a keyboard, and the width that goes with it. */
  let whole = window.innerHeight;
  let width = window.innerWidth;
  /** Laid out for a keyboard: one that is there, or that a tap here asked for. */
  let up = false;
  /** Asked for (or sent away) by a tap, and the page has not said so yet. */
  let asked = false;
  /** Until then the page may say otherwise. */
  let sure = 0;
  let again: ReturnType<typeof setTimeout> | undefined;
  /** How the sheet is laid out now, and what that was decided on. */
  let laid: Fit | null = null;
  let seen = '';
  let glides: Animation[] = [];
  /** The field being written in, and the most it had above the keyboard. */
  let held: { field: HTMLElement; height: number } | null = null;
  /** Tapped, and its keyboard is still to come. */
  let tapped: HTMLElement | null = null;
  /** Where the form stays while the keyboard comes. */
  let pinned: { scroll: HTMLElement; at: number } | null = null;
  let unpin: ReturnType<typeof setTimeout> | undefined;

  /** How much of the page the keyboard takes, by the page's word, and how much shorter that made the page. */
  const keyboard = () => {
    // Pinched in, the visual viewport is smaller for another reason.
    const covered = view && view.scale < 1.05 ? window.innerHeight - view.height : 0;
    if (window.innerWidth !== width) {
      width = window.innerWidth;
      whole = window.innerHeight;
    }
    const shorter = whole - window.innerHeight;
    if (shorter < KEYBOARD_PX) whole = window.innerHeight;
    const below = phone.matches && shorter >= KEYBOARD_PX ? shorter : 0;
    return { below, taken: below || (phone.matches && covered >= KEYBOARD_PX ? covered : 0) };
  };

  const decide = (next: boolean, tapped: boolean) => {
    up = next;
    asked = tapped;
    const ms = tapped ? KEYBOARD_WAIT_MS : HOLD_MS;
    sure = performance.now() + ms;
    clearTimeout(again);
    again = setTimeout(fit, ms + 10);
  };
  /** A tap here opens the keyboard. Nothing to reckon with where none comes, or where it is there already. */
  const opens = () => {
    usual ??= recall() ?? Math.round(window.screen.height * KEYBOARD_SHARE);
    if (touch.matches && usual && !keyboard().taken) decide(true, true);
  };

  /** What the page says about the keyboard, and how the sheet has to be laid out for it. */
  const reckon = (): Fit => {
    const { taken, below } = keyboard();
    if (!!taken === up) {
      // It did what the tap asked for.
      if (asked) decide(up, false);
    } else if (performance.now() >= sure) {
      if (asked && up) usual = 0;
      decide(!!taken, false);
    }
    if (taken && up) usual = taken;
    const under = up ? taken || usual || 0 : 0;
    return {
      page: whole,
      below,
      under,
      pan: up && taken && !below && view ? view.offsetTop : 0,
      low: phone.matches && whole - under < LOW_PX,
      lifts: !![...panel.querySelectorAll('.compose, .pay-write')].find((x) => !x.closest('.turned')),
    };
  };
  const apply = (fit: Fit) => {
    panel.style.setProperty('--_page', `${fit.page}px`);
    panel.style.setProperty('--_below', `${fit.below}px`);
    panel.style.setProperty('--_under', `${fit.under}px`);
    panel.style.setProperty('--_pan', `${fit.pan}px`);
    panel.classList.toggle('overlay--low', fit.low);
    panel.classList.toggle('overlay--lifts', fit.lifts);
    laid = fit;
  };
  /** The same to look at: `below` does not show. */
  const same = (a: Fit, b: Fit) =>
    a.page === b.page && a.under === b.under && a.pan === b.pan && a.low === b.low && a.lifts === b.lifts;
  const signs = () =>
    [phone.matches, window.innerWidth, window.innerHeight, view?.height, view?.offsetTop, view?.scale, up, asked, performance.now() < sure, panel.offsetHeight].join(' ');
  const remember = () => {
    seen = signs();
  };

  /** The field of a writing screen, and what it scrolls in. */
  const writing = () => {
    const field = [...panel.querySelectorAll<HTMLElement>('.compose > .field, .pay-write .pay-field')].find((f) => !f.closest('.turned'));
    const scroll = field?.closest<HTMLElement>('.scroll');
    return field && scroll ? { field, scroll } : null;
  };
  /** The keyboard is there, not only asked for. */
  const typing = () => up && !!keyboard().taken;
  /** What the form can show: the keyboard covers the rest. */
  const room = (scroll: HTMLElement) => scroll.clientHeight - (laid?.under ?? 0);

  /** Remember how high the field is above the keyboard, as long as the form has room to give it. */
  const hold = () => {
    const at = writing();
    if (held && held.field !== at?.field) {
      held = null;
      panel.style.removeProperty('--_field');
    }
    if (!at || !typing() || at.scroll.scrollHeight > at.scroll.clientHeight + 1) return;
    // On its way to that height: once it is there.
    if (typeof at.field.getAnimations === 'function' && at.field.getAnimations().length) {
      setTimeout(hold, GLIDE.duration as number);
      return;
    }
    held = { field: at.field, height: Math.max(held?.height ?? 0, at.field.offsetHeight) };
    panel.style.setProperty('--_field', `${held.height}px`);
  };

  /** Whether all of the field can be seen at once. If not, the line being typed counts, and the phone finds that. */
  const fits = (at: { field: HTMLElement; scroll: HTMLElement }) => at.field.offsetHeight <= room(at.scroll) - FOOT_PX;
  /** Scroll the field's top up under the title. */
  const bring = (behavior: ScrollBehavior) => {
    const at = writing();
    if (!at || !fits(at)) return;
    const up = at.field.getBoundingClientRect().top - at.scroll.getBoundingClientRect().top - FIELD_GAP_PX;
    if (Math.abs(up) >= 1) at.scroll.scrollBy({ top: up, behavior });
  };
  const onTap = (e: Event) => {
    const field = writing()?.field;
    if (!phone.matches || !field || e.target !== field) return;
    if (typing()) return bring(calm.matches ? 'auto' : 'smooth');
    tapped = field;
    // Lay it out for the keyboard now, like a tile does, and not once it is there.
    if (!e.isTrusted) return;
    opens();
    fit();
  };

  const letGo = () => {
    clearTimeout(unpin);
    pinned = null;
  };
  const putBack = () => {
    if (pinned && pinned.scroll.scrollTop !== pinned.at) pinned.scroll.scrollTop = pinned.at;
  };
  const onScroll = (e: Event) => {
    if (e.target === pinned?.scroll) putBack();
  };
  /**
   * Laid out for a keyboard that comes or has just come: the field keeps its
   * height, comes up if it was tapped, and the form stays where it is then.
   */
  const settle = () => {
    hold();
    const at = writing();
    const there = typing();
    if (!at || !up) return letGo();
    if (tapped === at.field) bring('auto');
    if (there) {
      tapped = null;
      if (usual) keep(usual);
    }
    if (asked || pinned) {
      clearTimeout(unpin);
      // Only where all of it is in view: if not, the phone may find the line itself.
      const whole = fits(at) && at.field.getBoundingClientRect().bottom <= at.scroll.getBoundingClientRect().top + room(at.scroll) - FOOT_PX + FIELD_GAP_PX;
      pinned = whole ? { scroll: at.scroll, at: at.scroll.scrollTop } : null;
      unpin = setTimeout(letGo, there ? PIN_MS : KEYBOARD_WAIT_MS + PIN_MS);
    }
  };

  /** Where every part is, within what carries it. */
  const parts = () => {
    const found = new Map<HTMLElement, Box>();
    for (const el of panel.querySelectorAll<HTMLElement>(PARTS)) {
      if (el.closest('.turned')) continue;
      const box = el.getBoundingClientRect();
      const by = (el.parentElement?.closest(CARRIERS) ?? panel).getBoundingClientRect();
      found.set(el, { y: box.top - by.top, w: box.width, h: box.height });
    }
    return found;
  };

  /** From `by` away to its place. A sheet coming down has its own colour under it until it is there. */
  const shift = (el: HTMLElement, by: number) => {
    const run = el.animate([{ transform: `translateY(${by}px)` }, { transform: 'translateY(0)' }], GLIDE);
    if (by < 0 && el.matches('.overlay, .sheet')) {
      el.classList.add('sliding');
      const done = () => el.classList.remove('sliding');
      run.finished.then(done, done);
    }
    return run;
  };

  /** Let every part glide from where it was to where it is now. */
  const glide = (from: Map<HTMLElement, Box>) => {
    for (const [el, now] of parts()) {
      const was = from.get(el);
      if (!was || !now.w) continue;
      if (!was.w) {
        glides.push(el.animate([{ opacity: 0 }, { opacity: 1 }], GLIDE));
        continue;
      }
      const down = was.y - now.y;
      const taller = was.h - now.h;
      if (el instanceof HTMLTextAreaElement) {
        // It really gets that high, so its line stays a line; what is under it is held where it ends up.
        if (Math.abs(down) < 1 && Math.abs(taller) < 1) continue;
        glides.push(
          el.animate(
            [
              { transform: `translateY(${down}px)`, flex: `0 0 ${was.h}px`, height: `${was.h}px`, minHeight: 0, marginBottom: `${-taller}px` },
              { transform: 'translateY(0)', flex: `0 0 ${now.h}px`, height: `${now.h}px`, minHeight: 0, marginBottom: '0px' },
            ],
            GLIDE,
          ),
        );
      } else if (el.matches(CARRIERS)) {
        if (Math.abs(down) >= 1) glides.push(shift(el, down));
      } else {
        // From middle to middle, so words in a box that changes height stay on their spot.
        const drop = down + taller / 2;
        if (Math.abs(drop) < 1) continue;
        glides.push(el.animate([{ transform: `translateY(${drop}px)` }, { transform: 'translateY(0)' }], GLIDE));
      }
    }
  };
  const halt = () => {
    for (const g of glides) g.cancel();
    glides = [];
  };

  /** Move a sheet to where it is from where it was. */
  const slide = (sheet: HTMLElement, from: number) => {
    const by = Math.round(from - sheet.getBoundingClientRect().top);
    if (Math.abs(by) >= 1) shift(sheet, by).id = 'slide';
  };

  const fit = () => {
    if (!panel.isConnected) return;
    // Nothing to do for a redraw, or for a glide that is under way.
    if (seen === signs()) return;
    putBack();
    const next = reckon();
    if (!laid || !moves()) {
      apply(next);
      settle();
      return remember();
    }
    if (same(laid, next)) {
      // What the page did was reckoned with: a movement under way goes on, undisturbed.
      apply(next);
      settle();
    } else {
      const from = parts();
      apply(next);
      halt();
      settle();
      glide(from);
    }
    remember();
  };

  /** The sheet a screen is drawn in: one over the board, or the panel itself. */
  const sheetNow = () => [...panel.querySelectorAll<HTMLElement>('.scrim > .sheet')].filter((s) => !s.closest('.turned')).pop() ?? panel;

  const turn: Turn = (next, draw, way = 1) => {
    const old = sheetNow();
    const from = old.getBoundingClientRect();
    // The screen it leaves: the panel's own, or a sheet with the dimming round it.
    const leaves = old === panel ? panel.querySelector<HTMLElement>(':scope > .app') : old;
    const gone = animates() && leaves ? copyOf(leaves, panel.getBoundingClientRect()) : null;
    const down = old === panel ? null : sink(old.closest<HTMLElement>('.scrim')!);
    const low = panel.classList.contains('overlay--low');
    const lifts = panel.classList.contains('overlay--lifts');
    const was = ['--_under', '--_field'].map((name) => [name, panel.style.getPropertyValue(name)]);

    if (phone.matches) {
      if (next === 'open') opens();
      else if (next === 'shut' && (keyboard().taken || up)) decide(false, true);
      halt();
      if (next === 'open') apply({ ...reckon(), lifts: true });
    }
    inOneTurn(draw);
    if (phone.matches) {
      apply(reckon());
      settle();
      remember();
    }
    if (!gone) return;

    const now = sheetNow();
    // A sheet that comes up over the board does so by itself.
    if (old === panel && now !== panel) return;
    panel.querySelectorAll('.turned').forEach((older) => older.remove());
    // A sheet that goes: down the way it came, off the board that was under it all along.
    if (down && now === panel) return down(panel.querySelector(':scope > .app'));
    if (phone.matches || now !== panel) {
      // The same sheet to whoever looks at it, so it goes on from where it was instead of rising anew.
      for (const el of now === panel ? [panel] : [now, now.parentElement!]) {
        for (const run of el.getAnimations()) if ('animationName' in run || run.id === 'slide') run.cancel();
      }
      slide(now, from.top);
    }
    const turned = layerFor(gone.copy, `${low ? ' overlay--low' : ''}${lifts ? ' overlay--lifts' : ''}`);
    turned.style.height = `${from.height}px`;
    for (const [name, value] of was) if (value) turned.style.setProperty(name, value);
    now.append(turned);
    gone.place();
    const done = () => turned.remove();
    turned
      .animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: `translateX(${-way * LEAVE_PX}px)` }], {
        duration: LEAVE_MS,
        easing: 'ease-in',
        fill: 'forwards',
      })
      .finished.then(done, done);
    // The panel, or the sheet, stays where it is: what is in it comes in.
    for (const el of now.children) {
      if (el === turned) continue;
      for (const run of el.getAnimations()) if (run.id === 'enter') run.cancel();
      el.animate(
        [{ opacity: 0, transform: `translateX(${way * ENTER_PX}px)` }, { opacity: 0, offset: 0.25 }, { opacity: 1, transform: 'none' }],
        ENTER,
      );
    }
    // A computer's panel is as tall as what is in it: it grows or shrinks along.
    const { height } = now.getBoundingClientRect();
    if (now === panel && !phone.matches && Math.abs(height - from.height) >= 1) {
      panel.animate([{ height: `${from.height}px` }, { height: `${height}px` }], { ...ENTER, id: 'size' });
    }
  };

  fit();
  view?.addEventListener('resize', fit);
  view?.addEventListener('scroll', fit);
  window.addEventListener('resize', fit);
  const sized = typeof ResizeObserver === 'function' ? new ResizeObserver(fit) : null;
  sized?.observe(panel);
  panel.addEventListener('click', onTap);
  // Whoever scrolls or types decides where the form is.
  panel.addEventListener('pointerdown', letGo);
  panel.addEventListener('beforeinput', letGo);
  panel.addEventListener('scroll', onScroll, true);
  return {
    turn,
    stop: () => {
      clearTimeout(again);
      letGo();
      panel.removeEventListener('click', onTap);
      panel.removeEventListener('pointerdown', letGo);
      panel.removeEventListener('beforeinput', letGo);
      panel.removeEventListener('scroll', onScroll, true);
      view?.removeEventListener('resize', fit);
      view?.removeEventListener('scroll', fit);
      window.removeEventListener('resize', fit);
      sized?.disconnect();
    },
  };
}
