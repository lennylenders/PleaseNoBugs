import { randomUUID } from 'node:crypto';
import express from 'express';
import { rateLimit } from './limit.js';
import type { ProjectStats, Store, TelemetryRow } from './store.js';

/**
 * Which apps run PleaseNoBugs, how many bugs and ideas they carry, and how
 * many they fixed or built. That is the whole of what leaves a server, once a
 * day.
 *
 * **What is sent**, per project: its name, how many bugs and ideas it has, how
 * many of each an owner marked done, how many reviews it has and their average
 * stars, and the app's address when its maker set `PNB_PROJECT_URL`. Plus a
 * random id for the installation, so a server is not counted twice, and the
 * version. **Never** a post's text, a wallet address, a display name, a vote
 * or an origin.
 *
 * **Public**: the collector lists every app it heard from in the last 30 days,
 * by name and with these numbers, and pleasenobugs.com shows that list on its
 * Apps page (`GET /telemetry/apps`). Before 0.6 only totals were shown.
 *
 * **On unless switched off** (`PNB_TELEMETRY=off`), and said out loud at start
 * so nobody has to read the source to find out. Hidden posts are not counted:
 * those are spam an owner took down, not feedback.
 *
 * The counts are cumulative, so the collector keeps only the latest report per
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

export interface TelemetryReport {
  instance: string;
  version: string;
  /** `reviews`, `stars` and `url` are absent in reports from servers before 0.6. */
  projects: (Omit<ProjectStats, 'reviews' | 'stars'> & Partial<Pick<ProjectStats, 'reviews' | 'stars'>> & { name: string; url?: string })[];
}

const APP_URL_MAX = 200;

/**
 * The app's address as `PNB_PROJECT_URL` gives it, or null: https only, so a
 * link on the Apps page never opens anything but a web page.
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
 * `appUrl` is the cleaned `PNB_PROJECT_URL`; it goes with the project only on
 * a server with exactly one, where it cannot mean another.
 */
export async function buildReport(store: Store, version: string, appUrl: string | null = null): Promise<TelemetryReport> {
  const projects = await store.projects();
  return {
    instance: await instanceId(store),
    version,
    projects: await Promise.all(
      projects.map(async (p) => ({
        name: p.name,
        ...(await store.projectStats(p.id)),
        ...(appUrl && projects.length === 1 ? { url: appUrl } : {}),
      })),
    ),
  };
}

/** The line a server prints at start, saying exactly what it sends, where it is shown and how to stop it. */
export function telemetryNotice(url: string, appUrl: string | null = null): string {
  return (
    `[pleasenobugs] telemetry: once a day this server sends ${url} each project's name, how many ` +
    'bugs and ideas it has, how many of each are done, and its reviews’ average stars' +
    (appUrl ? `, with the link ${appUrl}` : '') +
    `. They are shown publicly at ${APPS_PAGE}. Never post text, wallets or names of people. ` +
    'Set PNB_TELEMETRY=off to stop.'
  );
}

/** Send one report. Answers whether it arrived; never throws. */
export async function sendReport(url: string, report: TelemetryReport, doFetch: typeof fetch = fetch): Promise<boolean> {
  try {
    const res = await doFetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(report),
      signal: AbortSignal.timeout(10_000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Report now-ish and then once a day, for as long as the process runs.
 * Answers a function that stops it. The timers are `unref`'d so they never
 * keep a process alive that is otherwise done.
 */
export function startTelemetry(options: { store: Store; url: string; version: string; appUrl?: string | null }): () => void {
  const tick = async () => {
    const report = await buildReport(options.store, options.version, options.appUrl ?? null);
    await sendReport(options.url, report);
  };
  const first = setTimeout(() => void tick(), FIRST_AFTER_MS);
  const every = setInterval(() => void tick(), TELEMETRY_EVERY_MS);
  first.unref();
  every.unref();
  return () => {
    clearTimeout(first);
    clearInterval(every);
  };
}

// ---- The collecting side ----

const MAX_PROJECTS = 20;
const MAX_COUNT = 10_000_000;

/**
 * A report as received, or null. Strict, because anybody can post one: these
 * are vanity numbers, and the most a liar can do is inflate them, but nothing
 * odd gets stored. Since the list is public, a link must be an https address
 * as `cleanAppUrl` leaves it. Reviews, stars and the link are optional: a
 * server older than 0.6 does not send them.
 */
export function readReport(body: unknown): TelemetryReport | null {
  if (!body || typeof body !== 'object') return null;
  const b = body as Record<string, unknown>;
  if (typeof b.instance !== 'string' || !/^[A-Za-z0-9-]{8,64}$/.test(b.instance)) return null;
  if (typeof b.version !== 'string' || b.version.length > 20) return null;
  if (!Array.isArray(b.projects) || b.projects.length > MAX_PROJECTS) return null;
  const count = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= MAX_COUNT ? v : null);
  const projects: TelemetryReport['projects'] = [];
  for (const raw of b.projects) {
    if (!raw || typeof raw !== 'object') return null;
    const p = raw as Record<string, unknown>;
    const name = typeof p.name === 'string' ? p.name.trim() : '';
    const bugs = count(p.bugs);
    const ideas = count(p.ideas);
    const bugsDone = count(p.bugsDone);
    const ideasDone = count(p.ideasDone);
    if (!name || name.length > 60 || bugs === null || ideas === null || bugsDone === null || ideasDone === null) {
      return null;
    }
    if (bugsDone > bugs || ideasDone > ideas) return null;
    const out: TelemetryReport['projects'][number] = { name, bugs, ideas, bugsDone, ideasDone };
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
    projects.push(out);
  }
  return { instance: b.instance, version: b.version, projects };
}

export interface TelemetrySummary {
  /** Installations heard from in the last 30 days. */
  installations: number;
  /** Projects ever reported, across every installation. */
  projects: number;
  bugs: number;
  ideas: number;
  bugsDone: number;
  ideasDone: number;
}

const ACTIVE_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * The totals across everything ever reported. A server that went quiet keeps
 * its numbers in the totals, because what it carried was still carried; it
 * only stops counting as an installation.
 */
export function summarize(rows: TelemetryRow[], now: number): TelemetrySummary {
  const active = new Set(rows.filter((r) => now - r.receivedAt <= ACTIVE_MS).map((r) => r.instance));
  const sum = (k: 'bugs' | 'ideas' | 'bugsDone' | 'ideasDone') => rows.reduce((n, r) => n + r[k], 0);
  return {
    installations: active.size,
    projects: rows.length,
    bugs: sum('bugs'),
    ideas: sum('ideas'),
    bugsDone: sum('bugsDone'),
    ideasDone: sum('ideasDone'),
  };
}

/** One app on the public list. */
export interface AppListing {
  name: string;
  bugs: number;
  bugsDone: number;
  /** Bugs not done: open, planned or not doing. */
  open: number;
  /** `bugsDone / bugs`, 0 to 1; null for an app without bugs. */
  share: number | null;
  /** Null when the app's server is older than 0.6 and did not say. */
  reviews: number | null;
  stars: number | null;
  url: string | null;
  version: string;
  /** When its server last reported. */
  seen: number;
}

/**
 * The public list: every app heard from in the last 30 days, best first.
 *
 * Ranked by the share of its bugs fixed; on a tie the app that fixed more
 * goes first, then by name. An app without bugs has no share and stands at
 * the end. A server that went quiet drops off the list (its numbers stay in
 * the totals of `summarize`).
 */
export function listApps(rows: TelemetryRow[], now: number): AppListing[] {
  return rows
    .filter((r) => now - r.receivedAt <= ACTIVE_MS)
    .map((r) => ({
      name: r.project,
      bugs: r.bugs,
      bugsDone: r.bugsDone,
      open: r.bugs - r.bugsDone,
      share: r.bugs ? r.bugsDone / r.bugs : null,
      reviews: r.reviews,
      stars: r.stars,
      url: r.url,
      version: r.version,
      seen: r.receivedAt,
    }))
    .sort(
      (a, b) =>
        (b.share ?? -1) - (a.share ?? -1) || b.bugsDone - a.bugsDone || a.name.localeCompare(b.name, 'en'),
    );
}

/**
 * The routes of a collecting server (`PNB_COLLECT=on`).
 *
 * `POST /telemetry` takes a report. `GET /telemetry/summary` answers the
 * totals. `GET /telemetry/apps` answers the list of apps by name, which the
 * Apps page on pleasenobugs.com reads from the visitor's browser: so any
 * origin may read it, and a browser may keep it five minutes.
 */
export function telemetryRouter(store: Store, now: () => number = Date.now): express.Router {
  const router = express.Router();
  router.use(express.json({ limit: '16kb' }));

  router.post(
    '/telemetry',
    rateLimit({ windowMs: 60 * 60_000, max: 30, name: 'telemetry' }),
    (req, res, next) => {
      const report = readReport(req.body);
      if (!report) {
        res.status(400).json({ error: 'bad_request' });
        return;
      }
      const at = now();
      Promise.all(
        report.projects.map((p) =>
          store.putTelemetry({
            instance: report.instance,
            project: p.name,
            version: report.version,
            receivedAt: at,
            bugs: p.bugs,
            ideas: p.ideas,
            bugsDone: p.bugsDone,
            ideasDone: p.ideasDone,
            reviews: p.reviews ?? null,
            stars: p.stars ?? null,
            url: p.url ?? null,
          }),
        ),
      )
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

  return router;
}
