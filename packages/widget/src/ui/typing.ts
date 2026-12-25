import { options } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';

/**
 * Draw what `change` changes right now, within the tap that caused it.
 *
 * An iPhone opens its keyboard only for a field that takes the focus during
 * the tap itself. Preact draws a moment later, which is too late.
 */
export function drawNow(change: () => void) {
  const later = options.debounceRendering;
  options.debounceRendering = (draw) => draw();
  try {
    change();
  } finally {
    options.debounceRendering = later;
  }
}

/**
 * The field to type in, for its `ref`: with `now` it has the focus as soon as
 * it is there, so a phone opens its keyboard (see {@link drawNow}).
 */
export function useTypeNow(now: boolean) {
  const field = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    if (now) field.current?.focus({ preventScroll: true });
  }, []);
  return field;
}

/** On a button beside the field: a tap there leaves the keyboard open. */
export const keepTyping = { onMouseDown: (e: MouseEvent) => e.preventDefault() };
