import { createHash, randomUUID } from 'node:crypto';
import express from 'express';
import {
  ABOUT_MAX,
  type AppCard,
  type AppCardSettings,
  cleanColor,
  IMAGE_MAX_BYTES,
  IMAGE_TYPES,
  LOGO_MAX_BYTES,
  LOGO_TYPES,
  readCard,
  sniffImage,
} from './app-card.js';
import { rateLimit } from './limit.js';
import type { ListedReview, Store, StoredTelemetry, TelemetryImage, TelemetryImageKind, TelemetryRow } from './store.js';

/**
 * Which apps run PleaseNoBugs and what their users think of them, for the Apps
 * page on pleasenobugs.com. That is the whole of what leaves a server, once a
 * day.
 *
 * **What is sent**, per project: its name, how many reviews it has and their
 * average stars, plus a random id for the installation, so a server is not
 * counted twice, and the version. **When its maker sets `PNB_PROJECT_URL`**
 * (on a server with one project) the app is shown on the Apps page, and the
 * report carries what its card there shows: the link; one line about the app,
 * its colour and its logo, read from that page (`PNB_PROJECT_DESCRIPTION` and
 * `PNB_PROJECT_LOGO` say otherwise); the screenshot at `PNB_PROJECT_IMAGE`;
 * and its reviews, each person's newest, with their stars, words and date.
 * **Never** who wrote a review, a wallet address, a display name, a vote, a
 * bug, an idea or an origin. Before 0.8 a report carried how many bugs and
 * ideas a project had and how many were done, and no words at all.
 *
 * **Public**: the collector lists every app with a link it heard from in the
 * last 30 days, and the Apps page shows that list (`GET /telemetry/apps`),
 * best rated first. An app without a link is counted, not shown.
 *
 * **On unless switched off** (`PNB_TELEMETRY=off`), and said out loud at start
 * so nobody has to read the source to find out. Hidden reviews are not sent:
 * those are spam an owner took down, not what users think.
 *
 * Each report says it all again, so the collector keeps only the latest per
 * installation and project, and a report sent twice changes nothing.
 */

/** Where the list of apps is shown, for the line a server prints at start. */
export const APPS_PAGE = 'https://pleasenobugs.com/apps.html';

/**
 * Where reports go unless `PNB_TELEMETRY_URL` says otherwise: the makers'
 * server, which collects with `PNB_COLLECT=on`. Every published version keeps
 * sending here for as long as it runs, so this Railway service must keep its
 * name and its domain.
 */
export const DEFAULT_TELEMETRY_URL = 'https://pleasenobugs-production.up.railway.app/telemetry';

export const TELEMETRY_EVERY_MS = 24 * 60 * 60 * 1000;
/** The first report waits a minute, so a crash loop does not send one per restart. */
const FIRST_AFTER_MS = 60_000;

/** A picture in a report: what it is, and its bytes in base64. */
export interface ReportedImage {
  type: string;
  data: string;
}

/** One project in a report. */
export interface ReportedProject {
  name: string;
  /** `reviews`, `stars` and `url` are absent in reports from servers before 0.6. */
  reviews?: number;
  stars?: number | null;
  url?: string;
  /** Since 0.8, and only with `url`: what the app's card on the Apps page shows. */
  about?: string;
  color?: string;
  logo?: ReportedImage;
  image?: ReportedImage;
  reviewList?: ListedReview[];
}

export interface TelemetryReport {
  instance: string;
  version: string;
  projects: ReportedProject[];
}

/** The app a one-project server lists, with its card as read just before the report. */
export interface ListedApp {
  url: string;
  card: AppCard | null;
}

const APP_URL_MAX = 200;
/** As long as a post may be (`textMax` goes to 2000). */
export const REVIEW_TEXT_MAX = 2000;
const REVIEWS_MAX = 10_000;
/** The reviews' words one report carries at most: the oldest stay home past this. */
const REVIEWS_MAX_CHARS = 1_500_000;

/**
 * An https address as `PNB_PROJECT_URL`, `PNB_PROJECT_LOGO` or
 * `PNB_PROJECT_IMAGE` gives it, or null: https only, so a link on the Apps
 * page never opens anything but a web page.
 */
export function cleanAppUrl(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const raw = v.trim();
  if (!raw || raw.length > APP_URL_MAX) return null;
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:' || u.username || u.password) return null;
    return u.href.length <= APP_URL_MAX ? u.href : null;
  } catch {
    return null;
  }
}

/** This installation's id, made on first use and kept in the database. */
export async function instanceId(store: Store): Promise<string> {
  const known = await store.getMeta('instance');
  if (known) return known;
  const id = randomUUID();
  await store.setMeta('instance', id);
  return id;
}

/**
 * Everything a report would say, so it can be logged before it is sent.
 * `app` is what `PNB_PROJECT_URL` lists; it goes with the project only on a
 * server with exactly one, where it cannot mean another.
 */
export async function buildReport(store: Store, version: string, app: ListedApp | null = null): Promise<TelemetryReport> {
  const projects = await store.projects();
  return {
    instance: await instanceId(store),
    version,
    projects: await Promise.all(
      projects.map(async (p) => {
        const out: ReportedProject = { name: p.name, ...(await store.projectStats(p.id)) };
        if (!app || projects.length !== 1) return out;
        out.url = app.url;
        const card = app.card;
        if (card?.about) out.about = card.about;
        if (card?.color) out.color = card.color;
        if (card?.logo) out.logo = toReported(card.logo);
        if (card?.image) out.image = toReported(card.image);
        out.reviewList = fitReviews(await store.projectReviews(p.id));
        return out;
      }),
    ),
  };
}

function toReported(img: TelemetryImage): ReportedImage {
  return { type: img.type, data: Buffer.from(img.data).toString('base64') };
}

/** Newest first, each no longer than a post may be, and no more than one report carries. */
function fitReviews(list: ListedReview[]): ListedReview[] {
  const out: ListedReview[] = [];
  let chars = 0;
  for (const r of list.slice(0, REVIEWS_MAX)) {
    const text = r.text.slice(0, REVIEW_TEXT_MAX);
    chars += text.length + 40;
    if (chars > REVIEWS_MAX_CHARS) break;
    out.push({ rating: r.rating, text, at: r.at });
  }
  return out;
}

/** The line a server prints at start, saying exactly what it sends, where it is shown and how to stop it. */
export function telemetryNotice(url: string, appUrl: string | null = null): string {
  return (
    `[pleasenobugs] telemetry: once a day this server sends ${url} each project's name and how many ` +
    'reviews it has with their average stars' +
    (appUrl
      ? `, and for its card on ${APPS_PAGE}: the link ${appUrl}, one line, a colour and a logo read from it, ` +
        'the screenshot at PNB_PROJECT_IMAGE, and its reviews’ stars, words and dates. All of that is public there. '
      : `. Without PNB_PROJECT_URL the app is not shown on ${APPS_PAGE}. `) +
    'Never who wrote a review, wallets, names of people, bugs or ideas. Set PNB_TELEMETRY=off to stop.'
  );
}

/** Send one report. Answers whether it arrived; never throws. */
export async function sendReport(url: string, report: TelemetryReport, doFetch: typeof fetch = fetch): Promise<boolean> {
  try {
    const res = await doFetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(report),
      signal: AbortSignal.timeout(30_000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/** What the log says the Apps page will show, the first time the card is read. */
export function cardNotice(url: string, card: AppCard): string {
  return (
    `[pleasenobugs] Apps page: ${url}, ` +
    (card.about ? `“${card.about}”` : 'no line about it (its page has no description; set PNB_PROJECT_DESCRIPTION)') +
    `, ${card.logo ? 'its logo' : 'its first letter for a logo (no icon found; set PNB_PROJECT_LOGO)'}` +
    `, ${card.image ? 'a screenshot' : 'its logo where the screenshot goes (set PNB_PROJECT_IMAGE)'}.`
  );
}

/**
 * Report now-ish and then once a day, for as long as the process runs.
 * Answers a function that stops it. The timers are `unref`'d so they never
 * keep a process alive that is otherwise done.
 *
 * With `app`, the app's card is read anew before each report, and the first
 * time what it says, and what did not work, goes to the log.
 */
export function startTelemetry(options: {
  store: Store;
  url: string;
  version: string;
  app?: AppCardSettings | null;
  log?: (line: string) => void;
  doFetch?: typeof fetch;
}): () => void {
  const log = options.log ?? ((line: string) => console.info(line));
  const doFetch = options.doFetch ?? fetch;
  let first = true;
  const tick = async () => {
    try {
      let app: ListedApp | null = null;
      if (options.app) {
        const { card, problems } = await readCard(options.app, doFetch);
        app = { url: options.app.url, card };
        if (first) {
          for (const p of problems) log(`[pleasenobugs] Apps page: ${p}`);
          log(cardNotice(options.app.url, card));
        }
      }
      first = false;
      const report = await buildReport(options.store, options.version, app);
      await sendReport(options.url, report, doFetch);
    } catch (e) {
      console.error('[pleasenobugs] telemetry not sent:', e);
    }
  };
  const firstTimer = setTimeout(() => void tick(), FIRST_AFTER_MS);
  const every = setInterval(() => void tick(), TELEMETRY_EVERY_MS);
  firstTimer.unref();
  every.unref();
  return () => {
    clearTimeout(firstTimer);
    clearInterval(every);
  };
}

// ---- The collecting side ----

const MAX_PROJECTS = 20;
const MAX_COUNT = 10_000_000;
/** How big a report may be: a screenshot, a logo and many reviews, in JSON. */
const REPORT_MAX_BYTES = '4mb';
/** How many apps' pictures and reviews' words the collector keeps: those that reported last. */
const KEEP_APPS = 200;
const KINDS: readonly TelemetryImageKind[] = ['logo', 'image'];

/**
 * A report as received, or null. Strict, because anybody can post one: the
 * most a liar can do is list an app that is not real, which is removed by
 * hand, but nothing odd gets stored. Since the list is public, a link must be
 * an https address as `cleanAppUrl` leaves it, and a picture must be one by
 * its bytes. Reviews, stars and the link are optional: a server older than
 * 0.6 does not send them. A card's parts are read only with a link. The bug
 * and idea counts servers before 0.8 send are left unread.
 */
export function readReport(body: unknown): TelemetryReport | null {
  if (!body || typeof body !== 'object') return null;
  const b = body as Record<string, unknown>;
  if (typeof b.instance !== 'string' || !/^[A-Za-z0-9-]{8,64}$/.test(b.instance)) return null;
  if (typeof b.version !== 'string' || b.version.length > 20) return null;
  if (!Array.isArray(b.projects) || b.projects.length > MAX_PROJECTS) return null;
  const count = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= MAX_COUNT ? v : null);
  const projects: ReportedProject[] = [];
  for (const raw of b.projects) {
    if (!raw || typeof raw !== 'object') return null;
    const p = raw as Record<string, unknown>;
    const name = typeof p.name === 'string' ? p.name.trim() : '';
    if (!name || name.length > 60) return null;
    const out: ReportedProject = { name };
    if (p.reviews !== undefined) {
      const reviews = count(p.reviews);
      if (reviews === null) return null;
      const stars = p.stars;
      if (reviews === 0 ? stars !== null && stars !== undefined : typeof stars !== 'number' || !(stars >= 1 && stars <= 5)) return null;
      out.reviews = reviews;
      out.stars = reviews ? Math.round((stars as number) * 10) / 10 : null;
    }
    if (p.url !== undefined) {
      const url = cleanAppUrl(p.url);
      if (!url || url !== p.url) return null;
      out.url = url;
    }
    if (out.url) {
      if (p.about !== undefined) {
        if (!isAbout(p.about)) return null;
        out.about = p.about;
      }
      if (p.color !== undefined) {
        const color = cleanColor(p.color);
        if (!color || color !== p.color) return null;
        out.color = color;
      }
      for (const kind of KINDS) {
        if (p[kind] === undefined) continue;
        if (!readImage(p[kind], kind)) return null;
        const img = p[kind] as ReportedImage;
        out[kind] = { type: img.type, data: img.data };
      }
      if (p.reviewList !== undefined) {
        const list = readReviews(p.reviewList);
        if (!list) return null;
        out.reviewList = list;
      }
    }
    projects.push(out);
  }
  return { instance: b.instance, version: b.version, projects };
}

/** One line as `cleanAbout` leaves it. */
function isAbout(v: unknown): v is string {
  // eslint-disable-next-line no-control-regex
  return typeof v === 'string' && v.length > 0 && v.length <= ABOUT_MAX && !/[\u0000-\u001f\u007f]/.test(v) && v === v.replace(/\s+/g, ' ').trim();
}

/** A reported picture, decoded, if it is what it says and small enough; else null. */
export function readImage(v: unknown, kind: TelemetryImageKind): TelemetryImage | null {
  if (!v || typeof v !== 'object') return null;
  const { type, data } = v as Record<string, unknown>;
  const types: readonly string[] = kind === 'logo' ? LOGO_TYPES : IMAGE_TYPES;
  const max = kind === 'logo' ? LOGO_MAX_BYTES : IMAGE_MAX_BYTES;
  if (typeof type !== 'string' || !types.includes(type)) return null;
  if (typeof data !== 'string' || data.length > Math.ceil(max / 3) * 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) return null;
  const bytes = new Uint8Array(Buffer.from(data, 'base64'));
  if (bytes.length > max || sniffImage(bytes) !== type) return null;
  return { type, data: bytes };
}

function readReviews(v: unknown): ListedReview[] | null {
  if (!Array.isArray(v) || v.length > REVIEWS_MAX) return null;
  const out: ListedReview[] = [];
  for (const raw of v) {
    if (!raw || typeof raw !== 'object') return null;
    const { rating, text, at } = raw as Record<string, unknown>;
    if (typeof rating !== 'number' || !Number.isInteger(rating) || rating < 1 || rating > 5) return null;
    if (typeof text !== 'string' || text.length > REVIEW_TEXT_MAX) return null;
    if (typeof at !== 'number' || !Number.isInteger(at) || at < 0 || at > 1e14) return null;
    out.push({ rating, text, at });
  }
  return out;
}

export interface TelemetrySummary {
  /** Installations heard from in the last 30 days. */
  installations: number;
  /** Projects ever reported, across every installation. */
  projects: number;
  /** Apps on the Apps page now: with a link, heard from in the last 30 days. */
  listed: number;
}

const ACTIVE_MS = 30 * 24 * 60 * 60 * 1000;

/** How many installations report, how many projects they run, and how many are on the Apps page. */
export function summarize(rows: StoredTelemetry[], now: number): TelemetrySummary {
  const active = new Set(rows.filter((r) => now - r.receivedAt <= ACTIVE_MS).map((r) => r.instance));
  return { installations: active.size, projects: rows.length, listed: listApps(rows, now).length };
}

/** An app's id on the public list: the same for as long as its server keeps its database, and says nothing else. */
export function appId(instance: string, project: string): string {
  return createHash('sha256').update(`${instance}\n${project}`).digest('hex').slice(0, 16);
}

/** One app on the public list. */
export interface AppListing {
  /** Where its reviews and pictures are: `/telemetry/apps/{id}/reviews`. */
  id: string;
  name: string;
  url: string;
  about: string | null;
  /** `#rrggbb`, for its first letter when it has no logo. */
  color: string | null;
  /** The logo's and the screenshot's address on the collector, or null. */
  logo: string | null;
  image: string | null;
  /** Null when the app's server is older than 0.6 and did not say. */
  reviews: number | null;
  stars: number | null;
  /** Its newest review with words, for the card. */
  newest: ListedReview | null;
  /** Whether its reviews can be read in full (servers since 0.8). */
  words: boolean;
  version: string;
  /** When its server last reported, and first. */
  seen: number;
  firstSeen: number;
}

/** From how many reviews an app is ranked by its stars. */
export const RANKED_FROM = 3;

function isListed(r: StoredTelemetry, now: number): r is StoredTelemetry & { url: string } {
  return r.url !== null && now - r.receivedAt <= ACTIVE_MS;
}

/**
 * The public list: every app with a link heard from in the last 30 days.
 * First those with at least {@link RANKED_FROM} reviews, most stars first (on
 * a tie, more reviews first, then by name); then the others, the newest
 * first. A server that went quiet drops off the list.
 */
export function listApps(rows: StoredTelemetry[], now: number): AppListing[] {
  const ranked = (a: AppListing) => (a.reviews ?? 0) >= RANKED_FROM && a.stars !== null;
  return rows
    .filter((r) => isListed(r, now))
    .map((r) => {
      const id = appId(r.instance, r.project);
      return {
        id,
        name: r.project,
        url: r.url as string,
        about: r.about,
        color: r.color,
        logo: r.logo ? `/telemetry/apps/${id}/logo?v=${r.logo}` : null,
        image: r.image ? `/telemetry/apps/${id}/image?v=${r.image}` : null,
        reviews: r.reviews,
        stars: r.stars,
        newest: r.reviewList?.find((x) => x.text.trim()) ?? null,
        words: r.reviewList !== null,
        version: r.version,
        seen: r.receivedAt,
        firstSeen: r.firstSeen,
      };
    })
    .sort((a, b) => {
      if (ranked(a) !== ranked(b)) return ranked(a) ? -1 : 1;
      if (ranked(a)) return (b.stars ?? 0) - (a.stars ?? 0) || (b.reviews ?? 0) - (a.reviews ?? 0) || a.name.localeCompare(b.name, 'en');
      return b.firstSeen - a.firstSeen || a.name.localeCompare(b.name, 'en');
    });
}

/**
 * The routes of a collecting server (`PNB_COLLECT=on`).
 *
 * `POST /telemetry` takes a report. `GET /telemetry/summary` answers how many
 * report. `GET /telemetry/apps` answers the list of apps, and
 * `/telemetry/apps/{id}/reviews`, `/logo` and `/image` one app's reviews and
 * pictures, which the Apps page on pleasenobugs.com reads from the visitor's
 * browser: so any origin may read them, and a browser may keep them a while.
 */
export function telemetryRouter(store: Store, now: () => number = Date.now): express.Router {
  const router = express.Router();

  router.post(
    '/telemetry',
    rateLimit({ windowMs: 60 * 60_000, max: 30, name: 'telemetry' }),
    // Here only: the board's routes keep their own, smaller limits.
    express.json({ limit: REPORT_MAX_BYTES }),
    (req, res, next) => {
      const report = readReport(req.body);
      if (!report) {
        res.status(400).json({ error: 'bad_request' });
        return;
      }
      const at = now();
      (async () => {
        for (const p of report.projects) {
          const row: TelemetryRow = {
            instance: report.instance,
            project: p.name,
            version: report.version,
            receivedAt: at,
            reviews: p.reviews ?? null,
            stars: p.stars ?? null,
            url: p.url ?? null,
            about: p.about ?? null,
            color: p.color ?? null,
            reviewList: p.reviewList ?? null,
          };
          await store.putTelemetry(row);
          for (const kind of KINDS) {
            const img = p[kind];
            await store.putTelemetryImage(report.instance, p.name, kind, img ? readImage(img, kind) : null);
          }
        }
        await store.pruneTelemetry(at - ACTIVE_MS, KEEP_APPS);
      })()
        .then(() => res.json({ ok: true }))
        .catch(next);
    },
  );

  router.get('/telemetry/summary', (_req, res, next) => {
    store
      .telemetry()
      .then((rows) => res.json(summarize(rows, now())))
      .catch(next);
  });

  router.get('/telemetry/apps', rateLimit({ windowMs: 60_000, max: 300, name: 'telemetry-apps' }), (_req, res, next) => {
    store
      .telemetry()
      .then((rows) => {
        res.set('Access-Control-Allow-Origin', '*');
        res.set('Cache-Control', 'public, max-age=300');
        res.json({ apps: listApps(rows, now()) });
      })
      .catch(next);
  });

  router.get('/telemetry/apps/:id/:what', rateLimit({ windowMs: 60_000, max: 600, name: 'telemetry-app' }), (req, res, next) => {
    const { id, what } = req.params;
    if (!/^[0-9a-f]{16}$/.test(id) || !['reviews', 'logo', 'image'].includes(what)) {
      res.status(404).json({ error: 'not_found' });
      return;
    }
    (async () => {
      const rows = await store.telemetry();
      const row = rows.find((r) => isListed(r, now()) && appId(r.instance, r.project) === id);
      if (!row) return res.status(404).json({ error: 'not_found' });
      if (what === 'reviews') {
        res.set('Access-Control-Allow-Origin', '*');
        res.set('Cache-Control', 'public, max-age=300');
        return res.json({ reviews: row.reviewList ?? [] });
      }
      const img = await store.telemetryImage(row.instance, row.project, what as TelemetryImageKind);
      if (!img) return res.status(404).json({ error: 'not_found' });
      res.set({
        'content-type': img.type,
        'cache-control': 'public, max-age=86400',
        'x-content-type-options': 'nosniff',
        // A drawing is shown, never run: an SVG opened on its own does nothing.
        'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
        'cross-origin-resource-policy': 'cross-origin',
      });
      return res.send(Buffer.from(img.data));
    })().catch(next);
  });

  return router;
}
