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

/** Every theme's name, in the order their CSS is applied. */
export const THEMES = ['light', 'dark', 'pleasenobugs', 'nimiq', 'nimiq-dark'] as const;

export type Theme = (typeof THEMES)[number];

/**
 * All themes' CSS, in the order of {@link THEMES}. The order matters only
 * where two blocks are equally specific: `nimiq-dark` builds on the block it
 * shares with `nimiq`, so it comes after it.
 */
export const themeCss: string = [light, dark, pleasenobugs, nimiq, nimiqDark].join('\n');
