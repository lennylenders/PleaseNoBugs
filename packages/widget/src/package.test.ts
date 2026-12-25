import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('the package in somebody’s app', () => {
  it('loads where there is no page yet, as Nuxt and Next do', async () => {
    expect(typeof HTMLElement).toBe('undefined');
    const pkg = await import('./index.js');
    expect(pkg.insideNimiqPay()).toBe(false);
    expect(pkg.PleaseNoBugsElement).toBeTypeOf('function');
  });

  // `import 'pleasenobugs'` uses nothing from it, so a bundler keeps only what
  // package.json says does something by being loaded. The element is registered
  // in this chunk: left out, it works in development and is gone from the
  // finished app.
  it('keeps the element when an app is built', () => {
    const { sideEffects } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
    expect(sideEffects).toContain('./dist/index.js');
    expect(sideEffects).toContain('./dist/chunks/index-*.js');
  });
});
