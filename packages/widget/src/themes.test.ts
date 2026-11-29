import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { THEMES } from './themes/index.js';

const here = (p: string) => new URL(p, import.meta.url);
const read = (p: string) => readFileSync(here(p), 'utf8');
const withoutComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '');

/** The tokens a stylesheet sets, and the ones it reads. */
const setIn = (css: string) => [...withoutComments(css).matchAll(/(--pnb-[a-z0-9-]+)\s*:/g)].map((m) => m[1]);
const readIn = (css: string) => [...withoutComments(css).matchAll(/var\((--pnb-[a-z0-9-]+)/g)].map((m) => m[1]);
/** The selectors of every rule, as written. */
const selectorsIn = (css: string) => [...withoutComments(css).matchAll(/([^{}]+)\{/g)].map((m) => m[1].trim());

const layout = read('./styles.css');
const files = readdirSync(here('./themes/')).filter((f) => f.endsWith('.css'));
const sheet = (name: string) => read(`./themes/${name}.css`);
const declared = new Set([...setIn(sheet('light')), ...setIn(layout)]);

describe('themes', () => {
  it('has one file for every theme, and no file that is not one', () => {
    expect(files.map((f) => f.replace(/\.css$/, '')).sort()).toEqual([...THEMES].sort());
  });

  it('starts with light, the default, which styles the bare element', () => {
    expect(THEMES[0]).toBe('light');
    expect(selectorsIn(sheet('light'))).toEqual([':host']);
  });

  it.each(THEMES.filter((t) => t !== 'light'))('scopes %s to its own name', (name) => {
    for (const selector of selectorsIn(sheet(name))) {
      expect(selector.split(',').map((s) => s.trim())).toContain(`:host([theme='${name}'])`);
    }
  });

  it.each([...THEMES])('sets only tokens that light declares (%s)', (name) => {
    const unknown = setIn(sheet(name)).filter((t) => !declared.has(t));
    expect(unknown).toEqual([]);
  });

  it('declares every token the layout and the themes read', () => {
    const all = [layout, ...THEMES.map(sheet)].flatMap(readIn);
    expect([...new Set(all.filter((t) => !declared.has(t)))]).toEqual([]);
  });

  it('keeps colours out of the layout, so a theme is all a look needs', () => {
    // Neutral black shadows are the one exception: they suit every theme.
    const body = withoutComments(layout).replace(/rgba\(0, 0, 0, [0-9.]+\)/g, '');
    expect(body.match(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/gi) ?? []).toEqual([]);
  });

  it('is listed in the README', () => {
    const readme = read('../README.md');
    for (const name of THEMES) expect(readme).toContain(`\`${name}\``);
  });
});
