import { afterEach, describe, expect, it } from 'vitest';
import type { AddressInfo } from 'node:net';
import { createApp } from './app.js';
import { addLoginMessage, addOrigins, applyRules, bootstrapProject, describeBootstrapProblem, type BootstrapProblem } from './bootstrap.js';
import { MemoryStore } from './memory-store.js';
import { newProject } from './projects.js';
import type { StoredTelemetry } from './store.js';
import {
  APPS_PAGE,
  appId,
  buildReport,
  cleanAppUrl,
  listApps,
  readImage,
  readReport,
  sendReport,
  summarize,
  telemetryNotice,
  type ListedApp,
} from './telemetry.js';
import { wallet } from './test-helpers.js';

const OWNER = wallet('c3');
let stop: (() => void) | null = null;
afterEach(() => {
  stop?.();
  stop = null;
});

/** Pictures by their first bytes, as the collector checks them. */
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 4, 5, 6]);
const b64 = (b: Uint8Array) => Buffer.from(b).toString('base64');

async function boardWithPosts() {
  const store = new MemoryStore();
  await store.putProject(newProject({ id: 'p', name: 'My app', origins: ['https://my.app'], owner: OWNER.address }));
  const post = (id: string, kind: 'bug' | 'idea', status: 'open' | 'done', extra = {}) =>
    store.createPost({ projectId: 'p', id, author: 'NQSECRETWALLET', anon: false, kind, text: `secret text ${id}`, at: 1, status, ...extra });
  await post('a', 'bug', 'done');
  await post('b', 'bug', 'open');
  await post('c', 'idea', 'done');
  await post('spam', 'idea', 'open', { hidden: true });
  await store.createPost({ projectId: 'p', id: 'r1', author: 'NQSECRETWALLET', anon: false, kind: 'review', text: 'Two taps and done.', at: 1, status: 'open', rating: 5 });
  await store.createPost({ projectId: 'p', id: 'r2', author: 'NQOTHERWALLET', anon: false, kind: 'review', text: 'Good, a bit slow.', at: 2, status: 'open', rating: 4 });
  await store.createPost({ projectId: 'p', id: 'r3', author: 'NQTHIRD', anon: false, kind: 'review', text: 'secret spam review', at: 3, status: 'open', rating: 1, hidden: true });
  await store.setName('p', 'NQSECRETWALLET', 'Secret Name');
  return store;
}

const listed: ListedApp = {
  url: 'https://my.app/',
  card: { about: 'Pay your friends back in NIM.', color: '#5b3a29', logo: { type: 'image/png', data: PNG }, image: { type: 'image/jpeg', data: JPEG } },
};

describe('the report a server sends', () => {
  it('is names and stars, and nothing that identifies a person: no bugs, ideas or words', async () => {
    const store = await boardWithPosts();
    const report = await buildReport(store, '0.1.0');
    expect(report.projects).toEqual([{ name: 'My app', reviews: 2, stars: 4.5 }]);
    const wire = JSON.stringify(report);
    expect(wire).not.toContain('secret');
    expect(wire).not.toContain('Two taps');
    expect(wire).not.toContain('NQSECRETWALLET');
    expect(wire).not.toContain('Secret Name');
    expect(wire).not.toContain('my.app');
    expect(wire).not.toContain(OWNER.key);
  });

  it('carries the app’s card and its reviews’ words when it has a link, still not who wrote them', async () => {
    const store = await boardWithPosts();
    const report = await buildReport(store, '0.8.0', listed);
    expect(report.projects[0]).toEqual({
      name: 'My app',
      reviews: 2,
      stars: 4.5,
      url: 'https://my.app/',
      about: 'Pay your friends back in NIM.',
      color: '#5b3a29',
      logo: { type: 'image/png', data: b64(PNG) },
      image: { type: 'image/jpeg', data: b64(JPEG) },
      reviewList: [
        { rating: 4, text: 'Good, a bit slow.', at: 2 },
        { rating: 5, text: 'Two taps and done.', at: 1 },
      ],
    });
    const wire = JSON.stringify(report);
    expect(wire).not.toContain('secret');
    expect(wire).not.toContain('NQSECRETWALLET');
    expect(wire).not.toContain('NQOTHERWALLET');
    expect(wire).not.toContain('Secret Name');
    // A card that could not be read: the link and the reviews still go.
    const bare = (await buildReport(store, 'x', { url: 'https://my.app/', card: null })).projects[0];
    expect(Object.keys(bare)).toEqual(['name', 'reviews', 'stars', 'url', 'reviewList']);
  });

  it('carries the link and the card only on a server with one project', async () => {
    const store = await boardWithPosts();
    expect((await buildReport(store, 'x')).projects[0]).not.toHaveProperty('url');
    await store.putProject(newProject({ id: 'q', name: 'Second', origins: ['https://second.app'], owner: OWNER.address }));
    const two = await buildReport(store, 'x', listed);
    expect(two.projects.map((p) => [p.url, p.reviewList, p.logo])).toEqual([
      [undefined, undefined, undefined],
      [undefined, undefined, undefined],
    ]);
  });

  it('keeps one installation id for good', async () => {
    const store = await boardWithPosts();
    expect((await buildReport(store, 'x')).instance).toBe((await buildReport(store, 'x')).instance);
  });

  it('says out loud what it sends, where it is shown and how to stop it', () => {
    const notice = telemetryNotice('https://collector.example/telemetry');
    expect(notice).toContain('https://collector.example/telemetry');
    expect(notice).toContain('PNB_TELEMETRY=off');
    expect(notice).toContain(APPS_PAGE);
    expect(notice).toContain('Without PNB_PROJECT_URL the app is not shown');
    const withLink = telemetryNotice('https://c.example/t', 'https://my.app/');
    expect(withLink).toContain('https://my.app/');
    expect(withLink).toContain('words');
    expect(withLink).toContain('public');
  });
});

describe('the collector', () => {
  async function collector(collect = true) {
    const store = new MemoryStore();
    const srv = createApp({ store, collect }).listen(0);
    await new Promise<void>((r) => srv.once('listening', () => r()));
    stop = () => srv.close();
    return { store, url: `http://127.0.0.1:${(srv.address() as AddressInfo).port}` };
  }

  it('takes a report and lists the app with its card, its reviews and its pictures, for anybody to read', async () => {
    const { url, store } = await collector();
    const report = await buildReport(await boardWithPosts(), '0.8.0', listed);
    expect(await sendReport(`${url}/telemetry`, report)).toBe(true);
    // Sent again tomorrow, the same app does not count twice.
    expect(await sendReport(`${url}/telemetry`, report)).toBe(true);
    expect(await (await fetch(`${url}/telemetry/summary`)).json()).toEqual({ installations: 1, projects: 1, listed: 1 });

    const res = await fetch(`${url}/telemetry/apps`, { headers: { origin: 'https://pleasenobugs.com' } });
    expect(res.headers.get('access-control-allow-origin')).toBe('*');
    const raw = await res.text();
    const id = appId(report.instance, 'My app');
    expect(JSON.parse(raw).apps).toEqual([
      expect.objectContaining({
        id,
        name: 'My app',
        url: 'https://my.app/',
        about: 'Pay your friends back in NIM.',
        color: '#5b3a29',
        logo: expect.stringMatching(new RegExp(`^/telemetry/apps/${id}/logo\\?v=[0-9a-f]{12}$`)),
        image: expect.stringMatching(new RegExp(`^/telemetry/apps/${id}/image\\?v=[0-9a-f]{12}$`)),
        reviews: 2,
        stars: 4.5,
        newest: { rating: 4, text: 'Good, a bit slow.', at: 2 },
        words: true,
        version: '0.8.0',
      }),
    ]);
    expect(raw).not.toContain('secret');
    expect(raw).not.toContain('NQSECRETWALLET');
    expect(raw).not.toContain(report.instance);

    const reviews = await fetch(`${url}/telemetry/apps/${id}/reviews`);
    expect(reviews.headers.get('access-control-allow-origin')).toBe('*');
    expect((await reviews.json()).reviews).toHaveLength(2);

    const logo = await fetch(`${url}${JSON.parse(raw).apps[0].logo}`);
    expect(logo.status).toBe(200);
    expect(logo.headers.get('content-type')).toBe('image/png');
    expect(logo.headers.get('x-content-type-options')).toBe('nosniff');
    expect(logo.headers.get('cross-origin-resource-policy')).toBe('cross-origin');
    expect(logo.headers.get('content-security-policy')).toContain('sandbox');
    expect(new Uint8Array(await logo.arrayBuffer())).toEqual(PNG);

    expect((await fetch(`${url}/telemetry/apps/0123456789abcdef/reviews`)).status).toBe(404);
    expect((await fetch(`${url}/telemetry/apps/${id}/secrets`)).status).toBe(404);
    expect((await store.telemetry())[0].project).toBe('My app');
  });

  it('takes a report with a screenshot far bigger than a board’s own requests', async () => {
    const { url } = await collector();
    const big = new Uint8Array(600_000);
    big.set(JPEG);
    const report = await buildReport(await boardWithPosts(), '0.8.0', { ...listed, card: { ...listed.card!, image: { type: 'image/jpeg', data: big } } });
    expect(await sendReport(`${url}/telemetry`, report)).toBe(true);
    const { apps } = await (await fetch(`${url}/telemetry/apps`)).json();
    const shot = await fetch(`${url}${apps[0].image}`);
    expect((await shot.arrayBuffer()).byteLength).toBe(600_000);
  });

  it('takes a picture away when the next report has none', async () => {
    const { url } = await collector();
    const board = await boardWithPosts();
    await sendReport(`${url}/telemetry`, await buildReport(board, '0.8.0', listed));
    await sendReport(`${url}/telemetry`, await buildReport(board, '0.8.0', { ...listed, card: { ...listed.card!, image: null } }));
    const { apps } = await (await fetch(`${url}/telemetry/apps`)).json();
    expect(apps[0]).toMatchObject({ image: null, logo: expect.any(String) });
  });

  it('counts an app without a link, and does not show it', async () => {
    const { url } = await collector();
    expect(await sendReport(`${url}/telemetry`, await buildReport(await boardWithPosts(), '0.8.0'))).toBe(true);
    expect(await (await fetch(`${url}/telemetry/apps`)).json()).toEqual({ apps: [] });
    expect(await (await fetch(`${url}/telemetry/summary`)).json()).toEqual({ installations: 1, projects: 1, listed: 0 });
  });

  it('lists an app with a link from a server before 0.8 without its words, and leaves its bug counts unread', async () => {
    const { url, store } = await collector();
    const old = {
      instance: '0f3c9a2e-1111-4222-8333-944455556666',
      version: '0.7.0',
      projects: [{ name: 'Old', bugs: 4, ideas: 0, bugsDone: 3, ideasDone: 0, reviews: 5, stars: 4.2, url: 'https://old.app/' }],
    };
    expect(await sendReport(`${url}/telemetry`, old)).toBe(true);
    const { apps } = await (await fetch(`${url}/telemetry/apps`)).json();
    expect(apps[0]).toMatchObject({ name: 'Old', reviews: 5, stars: 4.2, url: 'https://old.app/', about: null, logo: null, newest: null, words: false });
    expect(apps[0]).not.toHaveProperty('bugs');
    expect(JSON.stringify(await store.telemetry())).not.toContain('bugs');
    expect((await (await fetch(`${url}/telemetry/apps/${apps[0].id}/reviews`)).json()).reviews).toEqual([]);
  });

  it('refuses nonsense', async () => {
    const { url } = await collector();
    const bad = await fetch(`${url}/telemetry`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ instance: 'x', version: '1', projects: [] }),
    });
    expect(bad.status).toBe(400);
  });

  it('does not exist on a server that does not collect', async () => {
    const { url } = await collector(false);
    expect((await fetch(`${url}/telemetry/summary`)).status).toBe(404);
    expect((await fetch(`${url}/telemetry/apps`)).status).toBe(404);
  });
});

describe('readReport', () => {
  const instance = '0f3c9a2e-1111-4222-8333-944455556666';
  const ok = { instance, version: '0.8.0', projects: [{ name: 'A', reviews: 3, stars: 4.33, url: 'https://a.app/' }] };
  const card = {
    about: 'Pay in NIM.',
    color: '#aabbcc',
    logo: { type: 'image/png', data: b64(PNG) },
    image: { type: 'image/jpeg', data: b64(JPEG) },
    reviewList: [{ rating: 5, text: 'Yes', at: 10 }],
  };

  it('takes reports from before 0.6, from 0.6 and from 0.8, and leaves bug counts out', () => {
    const five = { instance, version: '0.5.0', projects: [{ name: 'A', bugs: 3, ideas: 2, bugsDone: 1, ideasDone: 2 }] };
    expect(readReport(five)).toEqual({ instance, version: '0.5.0', projects: [{ name: 'A' }] });
    expect(readReport(ok)?.projects[0]).toEqual({ name: 'A', reviews: 3, stars: 4.3, url: 'https://a.app/' });
    const eight = { ...ok, projects: [{ ...ok.projects[0], ...card }] };
    expect(readReport(eight)?.projects[0]).toEqual({ name: 'A', reviews: 3, stars: 4.3, url: 'https://a.app/', ...card });
    const none = { ...ok, projects: [{ name: 'A', reviews: 0, stars: null }] };
    expect(readReport(none)?.projects[0]).toEqual({ name: 'A', reviews: 0, stars: null });
  });

  it('reads a card only with a link', () => {
    expect(readReport({ ...ok, projects: [{ name: 'A', ...card }] })?.projects[0]).toEqual({ name: 'A' });
  });

  it('refuses stars that do not add up and links that are not a plain https address', () => {
    const p = ok.projects[0];
    for (const bad of [
      { ...p, reviews: 2, stars: 6 },
      { ...p, reviews: 2, stars: null },
      { ...p, reviews: 0, stars: 3 },
      { ...p, reviews: -1, stars: null },
      { ...p, url: 'http://a.app/' },
      { ...p, url: 'javascript:alert(1)' },
      { ...p, url: 'https://a.app' },
      { ...p, url: 'https://user:pw@a.app/' },
      { ...p, url: 'https://a.app/' + 'x'.repeat(300) },
    ]) {
      expect(readReport({ ...ok, projects: [bad] })).toBeNull();
    }
  });

  it('refuses a card that does not hold up', () => {
    const p = ok.projects[0];
    const html = new TextEncoder().encode('<html><script>alert(1)</script></html>');
    for (const bad of [
      { about: 'x'.repeat(141) },
      { about: 'two\nlines' },
      { about: '  spaced ' },
      { about: '' },
      { color: 'red' },
      { color: '#ABCDEF' },
      // A picture is what its bytes say, not what the report says.
      { logo: { type: 'image/png', data: b64(JPEG) } },
      { logo: { type: 'text/html', data: b64(html) } },
      { image: { type: 'image/svg+xml', data: b64(html) } },
      { image: { type: 'image/x-icon', data: b64(new Uint8Array([0, 0, 1, 0, 1, 2, 3, 4])) } },
      { logo: { type: 'image/png', data: 'not base64!' } },
      { logo: { type: 'image/png', data: b64(new Uint8Array(100_001).fill(0x89)) } },
      { reviewList: [{ rating: 6, text: 'x', at: 1 }] },
      { reviewList: [{ rating: 5, text: 'x'.repeat(2001), at: 1 }] },
      { reviewList: [{ rating: 5, text: 'x', at: -1 }] },
      { reviewList: 'all of them' },
    ]) {
      expect(readReport({ ...ok, projects: [{ ...p, ...bad }] })).toBeNull();
    }
  });

  it('refuses negative numbers, too many projects and an odd installation', () => {
    expect(readReport({ ...ok, projects: [{ name: 'A', reviews: -1 }] })).toBeNull();
    expect(readReport({ ...ok, projects: Array(21).fill(ok.projects[0]) })).toBeNull();
    expect(readReport({ ...ok, instance: 'not ok!' })).toBeNull();
    expect(readReport({ ...ok, projects: [{ name: '' }] })).toBeNull();
  });
});

describe('readImage', () => {
  it('takes a drawing for a logo or a screenshot, an icon file only for a logo', () => {
    const svg = new TextEncoder().encode('<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg"></svg>');
    expect(readImage({ type: 'image/svg+xml', data: b64(svg) }, 'logo')?.type).toBe('image/svg+xml');
    expect(readImage({ type: 'image/svg+xml', data: b64(svg) }, 'image')?.type).toBe('image/svg+xml');
    const ico = new Uint8Array([0, 0, 1, 0, 1, 0, 16, 16]);
    expect(readImage({ type: 'image/x-icon', data: b64(ico) }, 'logo')?.type).toBe('image/x-icon');
    expect(readImage({ type: 'image/x-icon', data: b64(ico) }, 'image')).toBeNull();
  });
});

describe('cleanAppUrl', () => {
  it('keeps an https address and nothing else', () => {
    expect(cleanAppUrl(' https://My.App/pay ')).toBe('https://my.app/pay');
    expect(cleanAppUrl('https://my.app')).toBe('https://my.app/');
    expect(cleanAppUrl('http://my.app')).toBeNull();
    expect(cleanAppUrl('my.app')).toBeNull();
    expect(cleanAppUrl('')).toBeNull();
    expect(cleanAppUrl(undefined)).toBeNull();
  });
});

describe('listApps', () => {
  const day = 86_400_000;
  const row = (project: string, reviews: number | null, stars: number | null, over: Partial<StoredTelemetry> = {}): StoredTelemetry => ({
    instance: 'i-' + project,
    project,
    version: '0.8.0',
    reviews,
    stars,
    url: `https://${project.replace(/\W/g, '').toLowerCase()}.app/`,
    about: null,
    color: null,
    reviewList: null,
    receivedAt: 100 * day,
    firstSeen: 50 * day,
    logo: null,
    image: null,
    ...over,
  });

  it('ranks apps from 3 reviews by stars, then the others newest first, and leaves out quiet ones and those without a link', () => {
    const list = listApps(
      [
        row('Good', 10, 4.5),
        row('Best', 3, 4.9),
        row('Good, more', 30, 4.5),
        row('Two', 2, 5),
        row('Brand new', 0, null, { firstSeen: 99 * day }),
        row('Old', null, null),
        row('Gone', 40, 5, { receivedAt: 10 * day }),
        row('Hidden', 40, 5, { url: null }),
      ],
      100 * day,
    );
    expect(list.map((a) => a.name)).toEqual(['Best', 'Good, more', 'Good', 'Brand new', 'Old', 'Two']);
  });

  it('shows the newest review that has words', () => {
    const [app] = listApps(
      [row('A', 2, 4, { reviewList: [{ rating: 3, text: ' ', at: 9 }, { rating: 5, text: 'Love it', at: 5 }] })],
      100 * day,
    );
    expect(app).toMatchObject({ newest: { rating: 5, text: 'Love it', at: 5 }, words: true });
  });
});

describe('summarize', () => {
  it('counts installations heard from lately, every project, and the apps on the page', () => {
    const day = 86_400_000;
    const row = { project: 'A', version: '1', reviews: null, stars: null, url: null, about: null, color: null, reviewList: null, firstSeen: 0, logo: null, image: null };
    const s = summarize(
      [
        { ...row, instance: 'live', receivedAt: 100 * day, url: 'https://a.app/' },
        { ...row, instance: 'gone', receivedAt: 10 * day },
      ],
      100 * day,
    );
    expect(s).toEqual({ installations: 1, projects: 2, listed: 1 });
  });
});

describe('bootstrapProject', () => {
  const env = {
    PNB_PROJECT_NAME: 'My app',
    PNB_PROJECT_ORIGINS: 'https://my.app, http://localhost:5173',
    PNB_PROJECT_OWNER: OWNER.address,
  };

  it('makes the first project on an empty server', async () => {
    const store = new MemoryStore();
    const result = await bootstrapProject(store, env);
    expect('created' in result && result.created).toMatchObject({
      name: 'My app',
      origins: ['https://my.app', 'http://localhost:5173'],
      owners: [OWNER.key],
    });
  });

  it('takes a board for a public page: no screenshots, posts waiting for approval', async () => {
    const store = new MemoryStore();
    const result = await bootstrapProject(store, { ...env, PNB_PROJECT_SCREENSHOTS: 'off', PNB_PROJECT_APPROVE: 'on' });
    expect('created' in result && result.created.rules).toMatchObject({ screenshots: 'off', approve: true });
    const plain = await bootstrapProject(new MemoryStore(), env);
    expect('created' in plain && plain.created.rules).toMatchObject({ screenshots: 'board', approve: false });
    expect(await bootstrapProject(new MemoryStore(), { ...env, PNB_PROJECT_SCREENSHOTS: 'none' })).toEqual({
      invalid: 'PNB_PROJECT_SCREENSHOTS',
      got: 'none',
    });
    expect(await bootstrapProject(new MemoryStore(), { ...env, PNB_PROJECT_APPROVE: 'yes' })).toMatchObject({
      invalid: 'PNB_PROJECT_APPROVE',
    });
  });

  it('never makes a second one', async () => {
    const store = new MemoryStore();
    await bootstrapProject(store, env);
    expect(await bootstrapProject(store, { ...env, PNB_PROJECT_NAME: 'Again' })).toEqual({ skipped: 'has_projects' });
    expect(await store.projects()).toHaveLength(1);
  });

  it('does nothing when not configured, and names the variable that is wrong', async () => {
    const store = new MemoryStore();
    expect(await bootstrapProject(store, {})).toEqual({ skipped: 'not_configured' });
    expect(await bootstrapProject(store, { ...env, PNB_PROJECT_OWNER: 'nope' })).toEqual({
      invalid: 'PNB_PROJECT_OWNER',
      got: 'nope',
    });
    expect(await store.projects()).toHaveLength(0);
  });

  it('says what it got, and points at a name with a stray space', async () => {
    const store = new MemoryStore();
    const { PNB_PROJECT_ORIGINS: origins, ...rest } = env;
    const spaced = await bootstrapProject(store, { ...rest, 'PNB_PROJECT_ORIGINS ': origins });
    expect(spaced).toEqual({ invalid: 'PNB_PROJECT_ORIGINS', lookalike: 'PNB_PROJECT_ORIGINS ' });
    expect(describeBootstrapProblem(spaced as BootstrapProblem)).toContain(
      'PNB_PROJECT_ORIGINS is not set, but "PNB_PROJECT_ORIGINS " is',
    );

    const missing = await bootstrapProject(store, rest);
    expect(describeBootstrapProblem(missing as BootstrapProblem)).toMatch(/^no project created: PNB_PROJECT_ORIGINS is not set\. Expected/);

    const bad = await bootstrapProject(store, { ...env, PNB_PROJECT_ORIGINS: 'my.app' });
    expect(describeBootstrapProblem(bad as BootstrapProblem)).toContain('PNB_PROJECT_ORIGINS does not hold up: got "my.app".');
    expect(await store.projects()).toHaveLength(0);
  });

  it('does not mistake three misspelled names for a server nobody configured', async () => {
    const store = new MemoryStore();
    const spaced = Object.fromEntries(Object.entries(env).map(([k, v]) => [`${k} `, v]));
    expect(await bootstrapProject(store, spaced)).toEqual({ invalid: 'PNB_PROJECT_NAME', lookalike: 'PNB_PROJECT_NAME ' });
  });

  it('takes an app login', async () => {
    const store = new MemoryStore();
    const result = await bootstrapProject(store, { ...env, PNB_PROJECT_LOGIN_MESSAGE: 'Sign in to My app' });
    expect('created' in result && result.created.loginMessages).toEqual(['Sign in to My app']);
  });
  it('adds an app login later, once, to the one project there is', async () => {
    const store = new MemoryStore();
    await bootstrapProject(store, env);
    const later = { ...env, PNB_PROJECT_LOGIN_MESSAGE: 'Sign in to My app*' };
    const first = await addLoginMessage(store, later);
    expect('added' in first && first.project.loginMessages).toEqual(['Sign in to My app*']);
    expect(await addLoginMessage(store, later)).toEqual({ skipped: 'already' });
    expect(await addLoginMessage(store, env)).toEqual({ skipped: 'not_set' });
    expect(await addLoginMessage(store, { ...env, PNB_PROJECT_LOGIN_MESSAGE: 'Sign in*' })).toMatchObject({
      invalid: 'PNB_PROJECT_LOGIN_MESSAGE',
    });
  });

  it('adds an address to a board that already runs, and never takes one off', async () => {
    const store = new MemoryStore();
    await store.putProject(newProject({ name: 'My app', origins: ['https://my.app'], owner: OWNER.address }));
    const more = await addOrigins(store, { PNB_PROJECT_ORIGINS: 'https://my.app, http://localhost:5173' });
    expect('added' in more && more.added).toEqual(['http://localhost:5173']);
    expect((await store.projects())[0].origins).toEqual(['https://my.app', 'http://localhost:5173']);
    expect(await addOrigins(store, { PNB_PROJECT_ORIGINS: 'https://my.app' })).toEqual({ skipped: 'already' });
    expect((await store.projects())[0].origins).toEqual(['https://my.app', 'http://localhost:5173']);
    expect(await addOrigins(store, {})).toEqual({ skipped: 'not_set' });
    expect(await addOrigins(store, { PNB_PROJECT_ORIGINS: 'my app' })).toMatchObject({ invalid: 'PNB_PROJECT_ORIGINS' });
    const many = Array.from({ length: 9 }, (_, i) => `https://a${i}.app`).join(',');
    expect(await addOrigins(store, { PNB_PROJECT_ORIGINS: many })).toEqual({ skipped: 'full' });
    expect((await store.projects())[0].origins).toHaveLength(2);
  });

  it('changes the rules of a board that already runs, when the environment says so', async () => {
    const store = new MemoryStore();
    await bootstrapProject(store, { ...env, PNB_PROJECT_APPROVE: 'on', PNB_PROJECT_SCREENSHOTS: 'off' });
    const off = await applyRules(store, { PNB_PROJECT_APPROVE: 'off', PNB_PROJECT_SCREENSHOTS: 'off' });
    expect('changed' in off && off.changed).toEqual({ approve: false });
    expect((await store.projects())[0].rules).toMatchObject({ approve: false, screenshots: 'off' });
    expect(await applyRules(store, { PNB_PROJECT_APPROVE: 'off' })).toEqual({ skipped: 'same' });
    expect(await applyRules(store, {})).toEqual({ skipped: 'not_set' });
    expect(await applyRules(store, { PNB_PROJECT_APPROVE: 'maybe' })).toMatchObject({ invalid: 'PNB_PROJECT_APPROVE' });
  });

  it('leaves a server with several projects alone', async () => {
    const store = new MemoryStore();
    await store.putProject(newProject({ name: 'One', origins: ['https://one.app'], owner: OWNER.address }));
    await store.putProject(newProject({ name: 'Two', origins: ['https://two.app'], owner: OWNER.address }));
    expect(await addLoginMessage(store, { PNB_PROJECT_LOGIN_MESSAGE: 'Sign in to My app' })).toEqual({ skipped: 'not_one_project' });
    expect(await addOrigins(store, { PNB_PROJECT_ORIGINS: 'https://three.app' })).toEqual({ skipped: 'not_one_project' });
    expect(await applyRules(store, { PNB_PROJECT_APPROVE: 'off' })).toEqual({ skipped: 'not_one_project' });
  });
});
