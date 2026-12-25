/**
 * The phone's back button (or its swipe) inside the widget: one screen back
 * at a time, and from the first screen it closes. Without this, back leaves
 * the page under the widget, and with it the whole app.
 *
 * A page only hears about back through its history, so while the widget is
 * open there is one entry per screen deep on top of the page's own. Each is a
 * copy of the page's state with a mark in it, at the same address, and all
 * of them are gone again once the widget is closed.
 *
 * **The app under it is left alone.** Going back over an entry of ours stops
 * at `hear`, which listens from the moment this file loads: ahead of a router
 * that starts later. One that was there first hears that it is where it was,
 * with its own state. When the app itself has moved on meanwhile, its history
 * is not touched.
 */
import { createContext } from 'preact';
import { useContext, useLayoutEffect, useRef } from 'preact/hooks';

interface Step {
  back: () => void;
  /** How many screens deep: `back` goes back one of them. */
  count: number;
}

export interface BackSteps {
  /** Something to go back from; returns what takes it off. */
  add: (step: Step) => () => void;
  /** A step is deeper or less deep than it was. */
  changed: () => void;
  /** The widget closes: leave the history as it was. */
  close: () => void;
}

export const BackContext = createContext<BackSteps | null>(null);

/** Go back from this with the phone's back button, `count` screens; 0 while there is nothing to go back from. */
export function useBackStep(back: () => void, count = 1) {
  const steps = useContext(BackContext);
  const step = useRef<Step>({ back, count });
  step.current.back = back;
  step.current.count = count;
  const on = count > 0;
  useLayoutEffect(() => (steps && on ? steps.add(step.current) : undefined), [steps, on]);
  useLayoutEffect(() => steps?.changed(), [steps, count]);
}

/** Whoever is open and listens to back; one at a time closes, but two may overlap for a moment. */
const listening = new Set<(e: PopStateEvent) => void>();
const hear = (e: PopStateEvent) => listening.forEach((f) => f(e));
if (typeof window !== 'undefined') window.addEventListener('popstate', hear, true);

const MARK = 'pleasenobugs';
/** A browser that never says it went back: carry on without waiting. */
const POP_WAIT_MS = 500;

const depth = (): number => {
  const state: unknown = history.state;
  const mark = state && typeof state === 'object' ? (state as Record<string, unknown>)[MARK] : 0;
  return typeof mark === 'number' ? mark : 0;
};

/**
 * Follow the back button while the widget is open. Only on something with a
 * touch screen, and only after a tap: a browser skips entries a page made by
 * itself.
 */
export function phoneBack(leave: () => void): BackSteps | null {
  if (!window.matchMedia('(pointer: coarse)').matches) return null;
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return null;

  const steps: Step[] = [];
  const page = location.href;
  // Entries left behind by a reload while it was open count as the page's own.
  const ground = depth();
  let at = ground;
  let open = true;
  /** A step back asked for here, not by a person. */
  let popping: ReturnType<typeof setTimeout> | null = null;
  let walking = false;
  let due: ReturnType<typeof setTimeout> | null = null;

  const stop = () => listening.delete(onPop);
  const popped = () => {
    if (popping) clearTimeout(popping);
    popping = null;
    sync();
  };
  const go = (n: number) => {
    popping = setTimeout(popped, POP_WAIT_MS);
    history.go(n);
  };

  const sync = () => {
    if (popping || walking) return;
    const want = open ? ground + 1 + steps.reduce((n, s) => n + s.count, 0) : ground;
    // The page went somewhere of its own: what is on top is not ours to take off.
    if (depth() !== at || location.href !== page) at = open ? at : ground;
    else if (want > at) {
      try {
        while (at < want) {
          const state: unknown = history.state;
          history.pushState({ ...(state && typeof state === 'object' ? state : {}), [MARK]: at + 1 }, '');
          at++;
        }
      } catch {
        // A sandboxed frame has no history to add to: back does what it did.
        at = ground;
        open = false;
      }
    } else if (want < at) {
      const n = want - at;
      at = want;
      return go(n);
    }
    if (!open) stop();
  };
  /** Once everything that changes together has: one screen going and the next coming is no change. */
  const later = () => {
    due ??= setTimeout(() => {
      due = null;
      sync();
    }, 0);
  };

  const onPop = (e: PopStateEvent) => {
    if (location.href !== page) {
      // Further back than the widget: the page itself moved.
      at = ground;
      if (open) leave();
      return;
    }
    const now = depth();
    if (popping) {
      e.stopImmediatePropagation();
      at = now;
      return popped();
    }
    if (now === at) return;
    e.stopImmediatePropagation();
    if (now > at) return go(at - now);
    let n = at - now;
    at = now;
    walking = true;
    const walk = () => {
      if (n-- > 0 && open) {
        (steps[steps.length - 1]?.back ?? leave)();
        setTimeout(walk, 0);
      } else {
        walking = false;
        sync();
      }
    };
    walk();
  };
  listening.add(onPop);
  later();

  return {
    add: (step) => {
      steps.push(step);
      later();
      return () => {
        steps.splice(steps.indexOf(step), 1);
        later();
      };
    },
    changed: later,
    close: () => {
      open = false;
      later();
    },
  };
}
