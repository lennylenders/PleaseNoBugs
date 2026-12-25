import { useLayoutEffect, useRef } from 'preact/hooks';

/** How long the button springs, and how long the count takes to slide back (ms). */
const SPRING_MS = 380;
const BACK_MS = 200;
/** A tick of the phone, on the ones that can: Android. */
const TICK_MS = 12;

/**
 * A vote you can feel: the button goes down with the finger and springs back
 * from under it, with a tick of the phone. Taking it back is quiet: the count
 * slides back down.
 *
 * **Only for a button somebody tapped**, and only once the vote is there. So
 * nothing moves when a tap opens the sign-in sheet, it springs after signing
 * in, and the votes of an earlier visit that signing in brings up stay still.
 *
 * With less motion asked for on the phone, only the colour and count change.
 *
 * @returns `button` for the button's `ref`, `tapped` to call on its click, and
 *   `press` to spread on it: `data-down` from the very touch, as a phone sets
 *   `:active` a moment late, or not at all.
 */
export function useVoteFeel(voted: boolean) {
  const button = useRef<HTMLButtonElement>(null);
  const waiting = useRef(false);
  const before = useRef(voted);

  useLayoutEffect(() => {
    if (before.current === voted) return;
    before.current = voted;
    if (!waiting.current) return;
    waiting.current = false;
    const el = button.current;
    if (typeof el?.animate !== 'function' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (!voted) {
      el.querySelector('span')?.animate(
        [{ transform: 'translateY(-8px)', opacity: 0 }, { transform: 'translateY(0)', opacity: 1 }],
        { duration: BACK_MS, easing: 'ease-out' },
      );
      return;
    }
    el.animate(
      [
        { transform: 'scale(0.86)' },
        { transform: 'scale(1.14)', offset: 0.45 },
        { transform: 'scale(0.97)', offset: 0.75 },
        { transform: 'scale(1)' },
      ],
      { duration: SPRING_MS, easing: 'ease-out' },
    );
    try {
      navigator.vibrate?.(TICK_MS);
    } catch {
      // A page that may not: the spring says enough.
    }
  }, [voted]);

  const up = () => button.current?.removeAttribute('data-down');
  return {
    button,
    tapped: () => {
      waiting.current = true;
    },
    press: {
      onPointerDown: () => button.current?.setAttribute('data-down', ''),
      onPointerUp: up,
      onPointerLeave: up,
      onPointerCancel: up,
    },
  };
}
