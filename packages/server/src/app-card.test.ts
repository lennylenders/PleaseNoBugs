import { describe, expect, it } from 'vitest';
import { ABOUT_MAX, cleanAbout, cleanColor, manifestIcons, readCard, readPage, sniffImage } from './app-card.js';

const bytes = (...b: number[]) => new Uint8Array([...b, 0, 0, 0, 0, 0, 0, 0, 0]);
const text = (s: string) => new TextEncoder().encode(s);
const PNG = bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
const JPEG = bytes(0xff, 0xd8, 0xff, 0xe0);

describe('sniffImage', () => {
  it('knows a picture by its first bytes', () => {
    expect(sniffImage(PNG)).toBe('image/png');
    expect(sniffImage(JPEG)).toBe('image/jpeg');
    expect(sniffImage(text('GIF89a........'))).toBe('image/gif');
    expect(sniffImage(text('RIFF\0\0\0\0WEBPVP8 '))).toBe('image/webp');
    expect(sniffImage(bytes(0, 0, 1, 0))).toBe('image/x-icon');
    expect(sniffImage(text('<svg xmlns="http://www.w3.org/2000/svg"></svg>'))).toBe('image/svg+xml');
    expect(sniffImage(text('\uFEFF<?xml version="1.0"?>\n<!-- made by hand -->\n<svg width="1"></svg>'))).toBe('image/svg+xml');
  });
  it('knows a page is not one', () => {
    expect(sniffImage(text('<!doctype html><html><svg></svg></html>'))).toBeNull();
    expect(sniffImage(text('{"icons": []}'))).toBeNull();
    expect(sniffImage(new Uint8Array([0x89, 0x50]))).toBeNull();
  });
});

describe('cleanAbout', () => {
  it('decodes, folds spaces and keeps a short line as it is', () => {
    expect(cleanAbout('  Split the bill &amp; settle up\n in NIM.&#x20;')).toBe('Split the bill & settle up in NIM.');
    expect(cleanAbout('&lt;3 &quot;ok&quot; &#128578;')).toBe('<3 "ok" 🙂');
    expect(cleanAbout('   ')).toBeNull();
    expect(cleanAbout(undefined)).toBeNull();
  });
  it('cuts a long one at a word, and never past the limit', () => {
    const long = 'Every Nimiq address you care about, in one list, with alerts. '.repeat(5);
    const cut = cleanAbout(long) as string;
    expect(cut.length).toBeLessThanOrEqual(ABOUT_MAX);
    expect(cut.endsWith('…')).toBe(true);
    expect(cut).not.toMatch(/[\s,]…$/);
    const word = cleanAbout('x'.repeat(400)) as string;
    expect(word.length).toBe(ABOUT_MAX);
    // What it gives back, it gives back the same.
    expect(cleanAbout(cut)).toBe(cut);
  });
});

describe('cleanColor', () => {
  it('takes #rgb and #rrggbb, nothing else', () => {
    expect(cleanColor(' #ABC ')).toBe('#aabbcc');
    expect(cleanColor('#5B3A29')).toBe('#5b3a29');
    expect(cleanColor('red')).toBeNull();
    expect(cleanColor('#abcd')).toBeNull();
    expect(cleanColor('rgb(1,2,3)')).toBeNull();
  });
});

describe('readPage', () => {
  const base = new URL('https://coffee.app/start');
  const html = `<!doctype html><html><head>
    <meta charset="utf-8">
    <meta name="description" content="Plain description">
    <meta property="og:description" content='Split the bill &amp; pay in NIM.'>
    <meta name="theme-color" media="(prefers-color-scheme: dark)" content="#000000">
    <meta name="theme-color" content="#5B3A29">
    <link rel="icon" href="/favicon-16.png" sizes="16x16">
    <link rel="icon" href="/icon-192.png" sizes="192x192">
    <link rel="icon" type="image/svg+xml" href="icon.svg">
    <link rel="icon" href="http://coffee.app/insecure.png" sizes="512x512">
    <link rel="apple-touch-icon" href="https://cdn.coffee.app/touch.png">
    <link rel="manifest" href="/site.webmanifest">
  </head><body><p>Hi</p></body></html>`;

  it('reads the line, the colour (not the dark one) and the manifest', () => {
    const facts = readPage(html, base);
    expect(facts.about).toBe('Split the bill & pay in NIM.');
    expect(facts.color).toBe('#5b3a29');
    expect(facts.manifest?.href).toBe('https://coffee.app/site.webmanifest');
  });
  it('lists the icons an iPhone’s first, then a drawing, big ones, small ones last; https only', () => {
    expect(readPage(html, base).icons.map((i) => i.href.href)).toEqual([
      'https://cdn.coffee.app/touch.png',
      'https://coffee.app/icon.svg',
      'https://coffee.app/icon-192.png',
      'https://coffee.app/favicon-16.png',
    ]);
  });
  it('makes do with a plain description, and with nothing', () => {
    expect(readPage('<meta content="Only this" name="description">', base).about).toBe('Only this');
    expect(readPage('<p>nothing</p>', base)).toEqual({ about: null, color: null, icons: [], manifest: null });
  });
});

describe('manifestIcons', () => {
  it('lists the biggest first, and leaves out monochrome ones', () => {
    const base = new URL('https://coffee.app/m/site.webmanifest');
    const json = {
      icons: [
        { src: 'a-192.png', sizes: '192x192' },
        { src: '/mono.png', sizes: '1024x1024', purpose: 'monochrome' },
        { src: 'a-512.png', sizes: '512x512' },
        { src: 'http://coffee.app/old.png', sizes: '256x256' },
        { nope: true },
      ],
    };
    expect(manifestIcons(json, base).map((u) => u.href)).toEqual(['https://coffee.app/m/a-512.png', 'https://coffee.app/m/a-192.png']);
    expect(manifestIcons(null, base)).toEqual([]);
  });
});

describe('readCard', () => {
  /** A pretend internet: each address answers what the map says, anything else a 404. */
  function web(pages: Record<string, Uint8Array | string>): typeof fetch {
    return (async (input: string | URL | Request) => {
      const body = pages[String(input)];
      if (body === undefined) return new Response('nope', { status: 404 });
      return new Response(typeof body === 'string' ? body : body, { status: 200 });
    }) as typeof fetch;
  }
  const page = `<meta name="description" content="Coffee, split."><meta name="theme-color" content="#5b3a29">
    <link rel="manifest" href="/m.json"><link rel="icon" href="/small.png" sizes="16x16">`;

  it('reads the line, the colour and the best logo, and fetches the screenshot', async () => {
    const { card, problems } = await readCard(
      { url: 'https://coffee.app/', image: 'https://coffee.app/shot.jpg' },
      web({
        'https://coffee.app/': page,
        'https://coffee.app/m.json': JSON.stringify({ icons: [{ src: '/big.png', sizes: '512x512' }] }),
        'https://coffee.app/big.png': PNG,
        'https://coffee.app/small.png': JPEG,
        'https://coffee.app/shot.jpg': JPEG,
      }),
    );
    expect(problems).toEqual([]);
    expect(card).toEqual({ about: 'Coffee, split.', color: '#5b3a29', logo: { type: 'image/png', data: PNG }, image: { type: 'image/jpeg', data: JPEG } });
  });

  it('tries the next icon when one does not load, and takes the maker’s line', async () => {
    const { card } = await readCard(
      { url: 'https://coffee.app/', description: 'Our own words' },
      web({ 'https://coffee.app/': page, 'https://coffee.app/small.png': JPEG }),
    );
    expect(card).toMatchObject({ about: 'Our own words', logo: { type: 'image/jpeg' } });
  });

  it('says which setting did not work, and uses the page instead', async () => {
    const { card, problems } = await readCard(
      { url: 'https://coffee.app/', logo: 'https://coffee.app/logo.html', image: 'https://coffee.app/huge.png' },
      web({
        'https://coffee.app/': page,
        'https://coffee.app/logo.html': '<html>not a picture</html>',
        'https://coffee.app/small.png': PNG,
        'https://coffee.app/huge.png': new Uint8Array(1_000_001).fill(0x89),
      }),
    );
    expect(card.logo).toEqual({ type: 'image/png', data: PNG });
    expect(card.image).toBeNull();
    expect(problems).toEqual([
      'PNB_PROJECT_LOGO not used: it is not a PNG, JPEG, WebP, GIF or SVG picture',
      'PNB_PROJECT_IMAGE not used: it is bigger than 1 MB',
    ]);
  });

  it('says when the page cannot be read, and still sends what the maker set', async () => {
    const { card, problems } = await readCard(
      { url: 'https://down.app/', description: 'Still here', logo: 'https://cdn.example/logo.png' },
      web({ 'https://cdn.example/logo.png': PNG }),
    );
    expect(problems).toEqual(['https://down.app/ not read: it answered 404']);
    expect(card).toEqual({ about: 'Still here', color: null, logo: { type: 'image/png', data: PNG }, image: null });
  });
});
