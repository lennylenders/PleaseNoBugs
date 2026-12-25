import type { TelemetryImage } from './store.js';

/**
 * What the Apps page on pleasenobugs.com shows of an app beside its stars and
 * reviews: one line about it, its colour, its logo and a screenshot.
 *
 * The app's own server reads these once a day, before its report: the line,
 * the colour and the logo from the page at `PNB_PROJECT_URL`, as a browser
 * tab or a shared link would show them; the screenshot from
 * `PNB_PROJECT_IMAGE`, which only its maker can choose. `PNB_PROJECT_DESCRIPTION`
 * and `PNB_PROJECT_LOGO` say otherwise where the page says it wrong. The
 * pictures go along as bytes, so a visitor of the Apps page loads them from
 * the collector and never from the app's own site.
 */
export interface AppCard {
  about: string | null;
  color: string | null;
  logo: TelemetryImage | null;
  image: TelemetryImage | null;
}

/** The maker's settings, as `main.ts` cleaned them. */
export interface AppCardSettings {
  /** `PNB_PROJECT_URL`. */
  url: string;
  /** `PNB_PROJECT_DESCRIPTION`: instead of the page's own. */
  description?: string | null;
  /** `PNB_PROJECT_LOGO`: an https address, instead of the page's icon. */
  logo?: string | null;
  /** `PNB_PROJECT_IMAGE`: an https address. */
  image?: string | null;
}

/** One line: what fits under the name on a card. */
export const ABOUT_MAX = 140;
/** An app icon is small; a few dozen kilobytes is plenty. */
export const LOGO_MAX_BYTES = 100_000;
/** A screenshot as a phone or a laptop makes it, not a poster. */
export const IMAGE_MAX_BYTES = 1_000_000;
const PAGE_MAX_BYTES = 1_000_000;
const MANIFEST_MAX_BYTES = 100_000;

export const LOGO_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/svg+xml', 'image/x-icon'] as const;
export const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/svg+xml'] as const;

/**
 * What a picture is, by its first bytes: never by what a server says it is.
 * Null for anything that is not one of the pictures the Apps page shows.
 */
export function sniffImage(data: Uint8Array): string | null {
  const b = data;
  if (b.length < 8) return null;
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38) return 'image/gif';
  if (b.length >= 12 && ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 12) === 'WEBP') return 'image/webp';
  if (b[0] === 0 && b[1] === 0 && b[2] === 1 && b[3] === 0) return 'image/x-icon';
  const head = new TextDecoder().decode(b.subarray(0, 2048)).replace(/^\uFEFF/, '').trimStart();
  if (/^(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*(<!DOCTYPE svg[^>]*>\s*)?<svg[\s>]/i.test(head)) return 'image/svg+xml';
  return null;
}

function ascii(b: Uint8Array, from: number, to: number): string {
  return String.fromCharCode(...b.subarray(from, to));
}

/**
 * One line about the app, as the card shows it: entities decoded, spaces
 * folded, and cut at a word when it is longer than {@link ABOUT_MAX}.
 */
export function cleanAbout(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const text = decodeEntities(v).replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!text) return null;
  if (text.length <= ABOUT_MAX) return text;
  const cut = text.slice(0, ABOUT_MAX - 1);
  const space = cut.lastIndexOf(' ');
  return `${(space > ABOUT_MAX / 2 ? cut.slice(0, space) : cut).replace(/[\s,.;:–—-]+$/, '')}…`;
}

/** `#rrggbb` from a page's `theme-color`, or null. */
export function cleanColor(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const m = v.trim().toLowerCase().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/);
  if (!m) return null;
  const hex = m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1];
  return `#${hex}`;
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, e: string) => {
    if (e[0] === '#') {
      const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : all;
    }
    return ENTITIES[e.toLowerCase()] ?? all;
  });
}

/** What a page says about itself in its head. */
export interface PageFacts {
  about: string | null;
  color: string | null;
  /** Where its icons are, the best first: an iPhone's, then a drawing, then big ones, small ones last. */
  icons: { href: URL; score: number }[];
  manifest: URL | null;
}

/**
 * Read a page's description, `theme-color` and icons from its HTML. Regular
 * expressions, not a parser: only `<meta>` and `<link>` tags matter, and a
 * page that hides them in script is read as having none.
 */
export function readPage(html: string, base: URL): PageFacts {
  const tags = [...html.matchAll(/<(meta|link)\b([^>]*)>/gi)].map((m) => ({ tag: m[1].toLowerCase(), a: attributes(m[2]) }));
  const meta = (key: string) =>
    tags.find((t) => t.tag === 'meta' && (t.a.name ?? t.a.property ?? '').toLowerCase() === key && !t.a.media?.includes('dark'))?.a
      .content ?? null;
  const about = cleanAbout(meta('og:description') ?? meta('description') ?? meta('twitter:description'));
  const color = cleanColor(meta('theme-color'));

  const icons: { href: URL; score: number }[] = [];
  let manifest: URL | null = null;
  for (const t of tags) {
    if (t.tag !== 'link' || !t.a.href) continue;
    const rel = (t.a.rel ?? '').toLowerCase().split(/\s+/);
    const href = absolute(t.a.href, base);
    if (!href) continue;
    if (rel.includes('manifest')) manifest ??= href;
    const size = Math.max(0, ...String(t.a.sizes ?? '').split(/\s+/).map((s) => parseInt(s, 10) || 0));
    const svg = /\.svg(\?|$)/i.test(href.pathname) || t.a.type === 'image/svg+xml';
    if (rel.includes('apple-touch-icon') || rel.includes('apple-touch-icon-precomposed')) {
      icons.push({ href, score: 300 + Math.min(size, 512) / 10 });
    } else if (rel.includes('icon')) {
      // A small favicon is a blur at the size of a card's logo: last resort.
      icons.push({ href, score: svg ? 200 : size >= 64 ? 150 + Math.min(size, 512) / 10 : 20 + size });
    }
  }
  icons.sort((a, b) => b.score - a.score);
  return { about, color, icons, manifest };
}

function attributes(s: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of s.matchAll(/([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*("([^"]*)"|'([^']*)'|([^\s"'>]+))/g)) {
    out[m[1].toLowerCase()] = decodeEntities(m[3] ?? m[4] ?? m[5] ?? '');
  }
  return out;
}

function absolute(href: string, base: URL): URL | null {
  try {
    const u = new URL(href, base);
    return u.protocol === 'https:' ? u : null;
  } catch {
    return null;
  }
}

/** The icons a web app manifest lists, the biggest first; monochrome ones left out. */
export function manifestIcons(json: unknown, base: URL): URL[] {
  const icons = (json as { icons?: unknown } | null)?.icons;
  if (!Array.isArray(icons)) return [];
  return icons
    .filter((i): i is { src: string; sizes?: string; purpose?: string } => !!i && typeof i.src === 'string')
    .filter((i) => !String(i.purpose ?? '').includes('monochrome'))
    .map((i) => ({ href: absolute(i.src, base), size: Math.max(0, ...String(i.sizes ?? '').split(/\s+/).map((s) => parseInt(s, 10) || 0)) }))
    .filter((i): i is { href: URL; size: number } => !!i.href)
    .sort((a, b) => b.size - a.size)
    .map((i) => i.href);
}

const HEADERS = { 'user-agent': 'PleaseNoBugs (+https://pleasenobugs.com/apps.html)' };

/** At most `max` bytes from an https address, or why not. Never throws. */
async function fetchBytes(url: string, max: number, doFetch: typeof fetch): Promise<Uint8Array | string> {
  try {
    const res = await doFetch(url, { headers: HEADERS, redirect: 'follow', signal: AbortSignal.timeout(10_000) });
    if (res.url && !res.url.startsWith('https:')) return 'it moved to an address that is not https';
    if (!res.ok) return `it answered ${res.status}`;
    if (Number(res.headers.get('content-length')) > max) return `it is bigger than ${kb(max)}`;
    if (!res.body) return new Uint8Array(await res.arrayBuffer());
    const chunks: Uint8Array[] = [];
    let size = 0;
    const reader = res.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > max) {
        await reader.cancel();
        return `it is bigger than ${kb(max)}`;
      }
      chunks.push(value);
    }
    const out = new Uint8Array(size);
    let at = 0;
    for (const c of chunks) {
      out.set(c, at);
      at += c.length;
    }
    return out;
  } catch {
    return 'it could not be loaded';
  }
}

function kb(n: number): string {
  return n >= 1_000_000 ? `${n / 1_000_000} MB` : `${n / 1000} kB`;
}

/** A picture from an address, if it is one of `types` and no bigger than `max`; else why not. */
async function fetchImage(url: string, max: number, types: readonly string[], doFetch: typeof fetch): Promise<TelemetryImage | string> {
  const data = await fetchBytes(url, max, doFetch);
  if (typeof data === 'string') return data;
  const type = sniffImage(data);
  if (!type || !types.includes(type)) return 'it is not a PNG, JPEG, WebP, GIF or SVG picture';
  return { type, data };
}

/**
 * Read what the card shows. Answers it with what went wrong along the way,
 * for the log: a setting that did not work is said, and the page's own
 * value used instead where there is one.
 */
export async function readCard(settings: AppCardSettings, doFetch: typeof fetch = fetch): Promise<{ card: AppCard; problems: string[] }> {
  const problems: string[] = [];
  const base = new URL(settings.url);
  let facts: PageFacts = { about: null, color: null, icons: [], manifest: null };
  const page = await fetchBytes(settings.url, PAGE_MAX_BYTES, doFetch);
  if (typeof page === 'string') problems.push(`${settings.url} not read: ${page}`);
  else facts = readPage(new TextDecoder().decode(page), base);

  let logo: TelemetryImage | null = null;
  if (settings.logo) {
    const got = await fetchImage(settings.logo, LOGO_MAX_BYTES, LOGO_TYPES, doFetch);
    if (typeof got === 'string') problems.push(`PNB_PROJECT_LOGO not used: ${got}`);
    else logo = got;
  }
  if (!logo && typeof page !== 'string') {
    const icons = [...facts.icons];
    if (facts.manifest) {
      const json = await fetchBytes(facts.manifest.href, MANIFEST_MAX_BYTES, doFetch);
      if (typeof json !== 'string') {
        try {
          // An app's own icons: after an iPhone's, before a drawing.
          const listed = manifestIcons(JSON.parse(new TextDecoder().decode(json)), facts.manifest);
          icons.push(...listed.map((href) => ({ href, score: 250 })));
        } catch {
          // A manifest that is not JSON has no icons.
        }
      }
    }
    // Where iPhones look when a page names no icon.
    icons.push({ href: new URL('/apple-touch-icon.png', base), score: 100 });
    icons.sort((a, b) => b.score - a.score);
    const tried = new Set<string>();
    for (const { href } of icons) {
      if (tried.has(href.href) || tried.size >= 4) continue;
      tried.add(href.href);
      const got = await fetchImage(href.href, LOGO_MAX_BYTES, LOGO_TYPES, doFetch);
      if (typeof got !== 'string') {
        logo = got;
        break;
      }
    }
  }

  let image: TelemetryImage | null = null;
  if (settings.image) {
    const got = await fetchImage(settings.image, IMAGE_MAX_BYTES, IMAGE_TYPES, doFetch);
    if (typeof got === 'string') problems.push(`PNB_PROJECT_IMAGE not used: ${got}`);
    else image = got;
  }

  return {
    card: { about: settings.description ? cleanAbout(settings.description) : facts.about, color: facts.color, logo, image },
    problems,
  };
}
