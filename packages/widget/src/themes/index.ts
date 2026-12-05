/**
 * The widget's themes: one CSS file each, chosen with `theme="<name>"`.
 *
 * `light` is the default and declares every token; the others set only what
 * they change. To add one, see docs/themes.md.
 */
import light from './light.css?inline';
import dark from './dark.css?inline';
import pleasenobugs from './pleasenobugs.css?inline';
import nimiq from './nimiq.css?inline';
import nimiqDark from './nimiq-dark.css?inline';
import nimiqPay from './nimiq-pay.css?inline';

/** Every theme's name, in the order their CSS is applied. */
export const THEMES = ['light', 'dark', 'pleasenobugs', 'nimiq', 'nimiq-dark', 'nimiq-pay'] as const;

export type Theme = (typeof THEMES)[number];

/**
 * All themes' CSS, in the order of {@link THEMES}. The order matters only
 * where two blocks are equally specific: `nimiq-dark` builds on the block it
 * shares with `nimiq`, so it comes after it.
 */
export const themeCss: string = [light, dark, pleasenobugs, nimiq, nimiqDark, nimiqPay].join('\n');

/**
 * The layout a theme draws. Most themes only change colours and shapes;
 * `nimiq-pay` also has parts of its own (a header with the rating, flat rows,
 * a bar at the foot), so the board needs to know.
 */
export type Look = 'standard' | 'nimiq-pay';

/** The layout for a `theme` attribute. */
export function lookOf(theme: string | null | undefined): Look {
  return theme === 'nimiq-pay' ? 'nimiq-pay' : 'standard';
}
