#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { parseArgs } from 'node:util';
import { DEFAULT_RULES, isNimiqAddress, type Rules } from '@pleasenobugs/core';
import { createApp } from './app.js';
import { addLoginMessage, addOrigins, applyRules, bootstrapProject, describeBootstrapProblem } from './bootstrap.js';
import { importBoard, ImportError } from './importer.js';
import { cleanLoginMessages, cleanName, cleanOrigins, MAX_ORIGINS, mergeRules, newProject } from './projects.js';
import { SqliteStore } from './sqlite-store.js';
import { cleanAbout } from './app-card.js';
import { cleanAppUrl, DEFAULT_TELEMETRY_URL, startTelemetry, summarize, telemetryNotice } from './telemetry.js';

const VERSION = (createRequire(import.meta.url)('../package.json') as { version: string }).version;

/**
 * `pleasenobugs-server`: run the API, or create a project, against one SQLite
 * file.
 *
 *   pleasenobugs-server
 *   pleasenobugs-server create-project --name "My app" --origin https://my.app --owner "NQ07 ..."
 *   pleasenobugs-server import --project <id> --file board.json   (or --file - for stdin)
 *
 * Configured by environment, which is what every host (Railway, Fly, a
 * systemd unit) knows how to set:
 *
 *   PORT                    where to listen                    (8787)
 *   PNB_DB                  the SQLite file                    (./pleasenobugs.db)
 *   PNB_DASHBOARD_ORIGINS   comma-separated dashboard origins  (none: no dashboard)
 *   PNB_TRUST_PROXY         proxies in front of the server     (0)
 *   PNB_TELEMETRY           `off` stops the daily report       (on)
 *   PNB_TELEMETRY_URL       where the daily report goes        (the PleaseNoBugs collector)
 *   PNB_COLLECT             `on` receives other servers' reports (off)
 *   PNB_POSTS_PER_IP_DAY    posts one IP address may send a day, all boards (no limit)
 *   PNB_PROJECT_*           make the first project on an empty server (see bootstrap.ts)
 *   PNB_PROJECT_URL         your app's https address: puts it on pleasenobugs.com's
 *                           Apps page, with its reviews (one-project servers)
 *   PNB_PROJECT_IMAGE       a screenshot of your app there, https  (its logo instead)
 *   PNB_PROJECT_DESCRIPTION one line about your app there    (its page's description)
 *   PNB_PROJECT_LOGO        your app's logo there, https       (its page's icon)
 *
 *   pleasenobugs-server telemetry   what a collecting server has heard, per project
 *
 * `create-project` exists because a self-hoster has no dashboard by default,
 * and a server you cannot create a project on is a server you cannot use.
 */

const db = process.env.PNB_DB || './pleasenobugs.db';
const command = process.argv[2];

if (command === 'create-project') {
  const { values } = parseArgs({
    args: process.argv.slice(3),
    options: {
      name: { type: 'string' },
      origin: { type: 'string', multiple: true },
      owner: { type: 'string' },
      'login-message': { type: 'string', multiple: true },
      screenshots: { type: 'string' },
      approve: { type: 'boolean' },
    },
  });
  const name = cleanName(values.name);
  const origins = cleanOrigins(values.origin ?? []);
  const loginMessages = cleanLoginMessages(values['login-message'] ?? []);
  const rules = mergeRules(DEFAULT_RULES, {
    ...(values.screenshots !== undefined ? { screenshots: values.screenshots } : {}),
    ...(values.approve ? { approve: true } : {}),
  });
  if (!name || !origins || !loginMessages || !rules || !isNimiqAddress(values.owner)) {
    console.error(
      'Usage: pleasenobugs-server create-project --name "My app" --origin https://my.app [--origin ...] --owner "NQ.." [--login-message "Sign in to My app"] [--screenshots board|owners|off] [--approve]',
    );
    process.exit(1);
  }
  const store = new SqliteStore(db);
  const project = newProject({ name, origins, owner: values.owner, loginMessages, rules });
  await store.putProject(project);
  store.close();
  console.log(`Created "${project.name}"`);
  console.log(`Project id: ${project.id}`);
  console.log(`Origins:    ${project.origins.join(', ')}`);
  console.log(`Owner:      ${project.owners[0]}`);
  if (project.loginMessages) console.log(`App logins: ${project.loginMessages.map((m) => JSON.stringify(m)).join(', ')}`);
  console.log(`Rules:      ${describeRules(project.rules)}`);
} else if (command === 'import') {
  const { values } = parseArgs({
    args: process.argv.slice(3),
    options: { project: { type: 'string' }, file: { type: 'string' } },
  });
  if (!values.project || !values.file) {
    console.error('Usage: pleasenobugs-server import --project <id> --file board.json');
    process.exit(1);
  }
  const store = new SqliteStore(db);
  const project = await store.getProject(values.project);
  if (!project) {
    console.error(`No project "${values.project}" in ${db}.`);
    process.exit(1);
  }
  try {
    // `-` reads standard input, so an export can be piped straight in from
    // another server without the file (which names wallets) ever landing on
    // somebody's laptop.
    const raw = values.file === '-' ? readFileSync(0, 'utf8') : readFileSync(values.file, 'utf8');
    const report = await importBoard(store, project, JSON.parse(raw));
    console.log(
      `Imported ${report.imported} posts (${report.skipped} already there), ${report.votes} votes, ${report.names} names.`,
    );
  } catch (e) {
    console.error(e instanceof ImportError ? `Nothing imported. Problem at ${e.message}` : e);
    process.exit(1);
  } finally {
    store.close();
  }
} else if (command === 'telemetry') {
  // What a collecting server has heard, per installation and project: the
  // public list (`GET /telemetry/apps`) plus quiet servers and installations.
  const store = new SqliteStore(db);
  const rows = (await store.telemetry()).sort((a, b) => b.receivedAt - a.receivedAt);
  console.table(
    rows.map((r) => ({
      project: r.project,
      stars: r.stars === null ? (r.reviews === null ? '-' : 'none') : `${r.stars} (${r.reviews})`,
      link: r.url ?? '',
      card: r.url ? [r.about ? 'line' : '', r.logo ? 'logo' : '', r.image ? 'shot' : '', r.reviewList ? `${r.reviewList.length} words` : ''].filter(Boolean).join(', ') : '',
      version: r.version,
      seen: new Date(r.receivedAt).toISOString().slice(0, 10),
      installation: r.instance.slice(0, 8),
    })),
  );
  console.log(summarize(rows, Date.now()));
  store.close();
} else if (command === undefined || command === 'serve') {
  const port = Number(process.env.PORT) || 8787;
  const dashboardOrigins = (process.env.PNB_DASHBOARD_ORIGINS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const trustProxy = Number(process.env.PNB_TRUST_PROXY) || 0;
  const collect = process.env.PNB_COLLECT === 'on';
  const postsPerIpDay = Number(process.env.PNB_POSTS_PER_IP_DAY) || undefined;
  const store = new SqliteStore(db);

  const boot = await bootstrapProject(store, process.env);
  if ('invalid' in boot) {
    console.error(`[pleasenobugs] ${describeBootstrapProblem(boot)}`);
  }
  if (!('created' in boot)) {
    // An address added after the board was made (see addOrigins).
    const origins = await addOrigins(store, process.env);
    if ('added' in origins) console.info(`[pleasenobugs] "${origins.project.name}" now also takes posts from ${origins.added.join(', ')}`);
    else if ('invalid' in origins) console.error(`[pleasenobugs] addresses not added: ${describeBootstrapProblem(origins).replace(/^no project created: /, '')}`);
    else if (origins.skipped === 'full') console.error(`[pleasenobugs] addresses not added: a project lists at most ${MAX_ORIGINS}`);
    // An app login added later (see addLoginMessage).
    const login = await addLoginMessage(store, process.env);
    if ('added' in login) console.info(`[pleasenobugs] app login added to "${login.project.name}": ${JSON.stringify(login.added)}`);
    else if ('invalid' in login) console.error(`[pleasenobugs] app login not added: ${describeBootstrapProblem(login).replace(/^no project created: /, '')}`);
    else if (login.skipped === 'full') console.error('[pleasenobugs] app login not added: the project already lists 3; remove one in the dashboard');
    // Rules set in the environment, on a board that already runs (see applyRules).
    const rules = await applyRules(store, process.env);
    if ('changed' in rules) console.info(`[pleasenobugs] rules of "${rules.project.name}" changed: ${JSON.stringify(rules.changed)}`);
    else if ('invalid' in rules) console.error(`[pleasenobugs] rules not changed: ${describeBootstrapProblem(rules).replace(/^no project created: /, '')}`);
  }
  // Every start, not only the first: the log is where somebody who deployed
  // with a button looks for the id, and the first start has scrolled away by
  // the time they need it again.
  const projects = await store.projects();
  for (const p of projects) {
    const made = 'created' in boot && boot.created.id === p.id ? 'created' : 'serving';
    console.info(`[pleasenobugs] ${made} project "${p.name}". Project id: ${p.id}. ${describeRules(p.rules)}`);
  }
  // On Railway the server knows its own address, so the whole line to paste
  // can be printed and nobody has to put an id and a URL together. The
  // script loads this version's series (0.5 for 0.5.0), as the website's
  // code does: a fix release reaches the app by itself, a new minor version,
  // which may change how the board looks, only when its developer changes
  // the number. The widget shares the server's version number.
  const domain = process.env.RAILWAY_PUBLIC_DOMAIN;
  if (domain && projects.length === 1) {
    const series = VERSION.split('.').slice(0, 2).join('.');
    console.info(
      `[pleasenobugs] paste into your app:\n` +
        `  <script src="https://unpkg.com/pleasenobugs@${series}"></script>\n` +
        `  <please-no-bugs project="${projects[0].id}" server="https://${domain}" mode="floating"></please-no-bugs>`,
    );
  }

  if (postsPerIpDay) console.info(`[pleasenobugs] at most ${postsPerIpDay} posts per IP address a day`);
  const app = createApp({ store, dashboardOrigins, trustProxy, collect, postsPerIpDay });
  app.listen(port, () => {
    console.info(`[pleasenobugs] listening on :${port}, data in ${db}${collect ? ', collecting telemetry' : ''}`);
    // Only for somebody with no project and no other way to make one: after a
    // bad PNB_PROJECT_* the line above says what to fix, and this would not.
    if (!dashboardOrigins.length && !projects.length && !('invalid' in boot)) {
      console.info('[pleasenobugs] no dashboard origins: create projects with `create-project`');
    }
  });

  const telemetryUrl = process.env.PNB_TELEMETRY_URL || DEFAULT_TELEMETRY_URL;
  if (process.env.PNB_TELEMETRY !== 'off' && telemetryUrl) {
    // The app's own address, for the Apps page. Only on a server with one
    // project, where it cannot belong to another.
    const rawAppUrl = process.env.PNB_PROJECT_URL;
    let appUrl = rawAppUrl ? cleanAppUrl(rawAppUrl) : null;
    if (rawAppUrl && !appUrl) {
      console.error(`[pleasenobugs] PNB_PROJECT_URL not used: expected your app's https address, got ${JSON.stringify(rawAppUrl.slice(0, 120))}.`);
    } else if (appUrl && projects.length !== 1) {
      console.error('[pleasenobugs] PNB_PROJECT_URL not used: it only applies to a server with exactly one project.');
      appUrl = null;
    }
    // What its card there shows, where the app's own page does not say it
    // right. Each an https address, but the description.
    const address = (key: 'PNB_PROJECT_IMAGE' | 'PNB_PROJECT_LOGO') => {
      const raw = process.env[key];
      if (!raw || !appUrl) return null;
      const url = cleanAppUrl(raw);
      if (!url) console.error(`[pleasenobugs] ${key} not used: expected an https address, got ${JSON.stringify(raw.slice(0, 120))}.`);
      return url;
    };
    const app = appUrl
      ? {
          url: appUrl,
          image: address('PNB_PROJECT_IMAGE'),
          logo: address('PNB_PROJECT_LOGO'),
          description: cleanAbout(process.env.PNB_PROJECT_DESCRIPTION),
        }
      : null;
    console.info(telemetryNotice(telemetryUrl, appUrl));
    startTelemetry({ store, url: telemetryUrl, version: VERSION, app });
  }
} else {
  console.error(`Unknown command "${command}". Try: serve, create-project, import, telemetry`);
  process.exit(1);
}

/** A project's rules in one line, for the log: what is different about this board. */
function describeRules(r: Rules): string {
  const shots = { board: 'on the board', owners: 'for owners only', off: 'off' }[r.screenshots ?? 'board'];
  return `Screenshots ${shots}; ${r.approve ? 'new posts wait for approval' : 'new posts show at once'}.`;
}
