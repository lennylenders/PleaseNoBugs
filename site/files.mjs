/**
 * Where every published path of the site comes from, shared by `serve.mjs`
 * (while working on it) and `build.mjs` (for GitHub Pages).
 *
 * The widget is this repo's own build, not npm's: the site shows the widget as
 * it is on this commit. The code it hands out points at npm instead, at the
 * version in the widget's package.json (see {@link fill}).
 */
import { readFileSync } from 'node:fs';
import { extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderReleases } from './changelog.mjs';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));

export const ROUTES = [
  // [published prefix, folder on disk]
  ['widget/', here('../packages/widget/dist/')],
  ['', here('./src/')],
];

/** The files under a prefix that the published site needs; everything for `src`. */
export const ONLY = {
  'widget/': ['pleasenobugs.iife.js'],
};

/** The widget version released with the site; `npm install` names it. */
export const VERSION = JSON.parse(readFileSync(here('../packages/widget/package.json'), 'utf8')).version;

/**
 * The series the copied script tag loads from unpkg: 0.5 for 0.5.0. A fix
 * release (0.5.1) reaches the apps by itself; a new minor version (0.6),
 * which may change how the board looks, only when the app's developer
 * changes the number. The server's "paste into your app" line does the same.
 */
export const SERIES = VERSION.split('.').slice(0, 2).join('.');

/**
 * The board on the home page: PleaseNoBugs' own, where visitors say what they
 * think of it.
 *
 * Published, it is the one in `board.json`, which is filled in once its
 * server exists. On this machine it is the local board from `board.mjs`
 * (`npm run site:board`), so trying the site never posts on the real one;
 * `PNB_SITE_SERVER` and `PNB_SITE_PROJECT` point it elsewhere.
 */
export function board(published) {
  if (!published) {
    return {
      server: process.env.PNB_SITE_SERVER || 'http://localhost:8790',
      project: process.env.PNB_SITE_PROJECT || 'site',
    };
  }
  return JSON.parse(readFileSync(here('./board.json'), 'utf8'));
}

/**
 * The server that collects every installation's daily counts, whose public
 * list of apps the Apps page reads (`GET /telemetry/apps`). Published, it is
 * the makers' collector, the one every server reports to
 * (`DEFAULT_TELEMETRY_URL` in packages/server/src/telemetry.ts). On this
 * machine it is the local board from `board.mjs`, which collects too and
 * carries sample apps; `PNB_SITE_COLLECTOR` points it elsewhere.
 */
export function collector(published) {
  if (!published) return process.env.PNB_SITE_COLLECTOR || 'http://localhost:8790';
  return 'https://pleasenobugs-production.up.railway.app';
}

/**
 * `%VERSION%`, `%SERIES%`, `%BOARD_SERVER%`, `%BOARD_PROJECT%` and
 * `%COLLECTOR%` in the site's own pages and scripts, filled in as they are
 * served or built. So the code on the site always names the version that is
 * released with it, never one somebody forgot to change. The Releases page
 * gets its versions from CHANGELOG.md the same way (see changelog.mjs).
 */
export function fill(path, body, where) {
  if (!['.html', '.js'].includes(extname(path)) || path.includes('pleasenobugs.iife')) return body;
  let text = body
    .toString('utf8')
    .replaceAll('%VERSION%', VERSION)
    .replaceAll('%SERIES%', SERIES)
    .replaceAll('%BOARD_SERVER%', where.server)
    .replaceAll('%BOARD_PROJECT%', where.project)
    .replaceAll('%COLLECTOR%', where.collector);
  if (text.includes('<!--RELEASES-->')) {
    text = text.replace('<!--RELEASES-->', renderReleases(readFileSync(here('../CHANGELOG.md'), 'utf8')));
  }
  return Buffer.from(text);
}
