import { afterEach, describe, expect, it } from 'vitest';
import type { AddressInfo } from 'node:net';
import { createApp } from './app.js';
import { addLoginMessage, applyRules, bootstrapProject, describeBootstrapProblem, type BootstrapProblem } from './bootstrap.js';
import { MemoryStore } from './memory-store.js';
import { newProject } from './projects.js';
import { APPS_PAGE, buildReport, cleanAppUrl, listApps, readReport, sendReport, summarize, telemetryNotice } from './telemetry.js';
import { wallet } from './test-helpers.js';

const OWNER = wallet('c3');
let stop: (() => void) | null = null;
afterEach(() => {
  stop?.();
  stop = null;
});

async function boardWithPosts() {
  const store = new MemoryStore();
  await store.putProject(newProject({ id: 'p', name: 'My app', origins: ['https://my.app'], owner: OWNER.address }));
  const post = (id: string, kind: 'bug' | 'idea', status: 'open' | 'done', extra = {}) =>
    store.createPost({ projectId: 'p', id, author: 'NQSECRETWALLET', anon: false, kind, text: `secret text ${id}`, at: 1, status, ...extra });
  await post('a', 'bug', 'done');
  await post('b', 'bug', 'open');
  await post('c', 'idea', 'done');
  await post('spam', 'idea', 'open', { hidden: true });
  await store.createPost({ projectId: 'p', id: 'r1', author: 'NQSECRETWALLET', anon: false, kind: 'review', text: 'secret review', at: 1, status: 'open', rating: 5 });
  await store.createPost({ projectId: 'p', id: 'r2', author: 'NQOTHERWALLET', anon: false, kind: 'review', text: 'secret review', at: 1, status: 'open', rating: 4 });
  await store.setName('p', 'NQSECRETWALLET', 'Secret Name');
  return store;
}

describe('the report a server sends', () => {
  it('is names and numbers, and nothing that identifies a person', async () => {
    const store = await boardWithPosts();
    const report = await buildReport(store, '0.1.0');
    expect(report.projects).toEqual([{ name: 'My app', bugs: 2, ideas: 1, bugsDone: 1, ideasDone: 1, reviews: 2, stars: 4.5 }]);
    const wire = JSON.stringify(report);
    expect(wire).not.toContain('secret');
    expect(wire).not.toContain('NQSECRETWALLET');
    expect(wire).not.toContain('Secret Name');
    expect(wire).not.toContain('my.app');
    expect(wire).not.toContain(OWNER.key);
  });

  it('carries the app\u2019s link only on a server with one project', async () => {
    const store = await boardWithPosts();
    expect((await buildReport(store, 'x', 'https://my.app/')).projects[0].url).toBe('https://my.app/');
    expect((await buildReport(store, 'x')).projects[0]).not.toHaveProperty('url');
    await store.putProject(newProject({ id: 'q', name: 'Second', origins: ['https://second.app'], owner: OWNER.address }));
    const two = await buildReport(store, 'x', 'https://my.app/');
    expect(two.projects.map((p) => p.url)).toEqual([undefined, undefined]);
  });

  it('keeps one installation id for good', async () => {
    const store = await boardWithPosts();
    expect((await buildReport(store, 'x')).instance).toBe((await buildReport(store, 'x')).instance);
  });

  it('says out loud what it sends and how to stop it', () => {
    const notice = telemetryNotice('https://collector.example/telemetry');
    expect(notice).toContain('https://collector.example/telemetry');
    expect(notice).toContain('PNB_TELEMETRY=off');
    expect(notice).toContain(APPS_PAGE);
    expect(telemetryNotice('https://c.example/t', 'https://my.app/')).toContain('https://my.app/');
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

  it('takes a report and answers totals, and the apps by name for anybody to read', async () => {
    const { url, store } = await collector();
    const report = await buildReport(await boardWithPosts(), '0.6.0', 'https://my.app/');
    expect(await sendReport(`${url}/telemetry`, report)).toBe(true);
    // Sent again tomorrow, the same numbers do not count twice.
    expect(await sendReport(`${url}/telemetry`, report)).toBe(true);
    const res = await fetch(`${url}/telemetry/summary`);
    expect(await res.json()).toEqual({ installations: 1, projects: 1, bugs: 2, ideas: 1, bugsDone: 1, ideasDone: 1 });
    const apps = await fetch(`${url}/telemetry/apps`, { headers: { origin: 'https://pleasenobugs.com' } });
    expect(apps.headers.get('access-control-allow-origin')).toBe('*');
    const raw = await apps.text();
    expect(JSON.parse(raw).apps).toEqual([
      expect.objectContaining({ name: 'My app', bugs: 2, bugsDone: 1, open: 1, share: 0.5, reviews: 2, stars: 4.5, url: 'https://my.app/', version: '0.6.0' }),
    ]);
    expect(raw).not.toContain('secret');
    expect(raw).not.toContain('NQSECRETWALLET');
    expect(raw).not.toContain(report.instance);
    expect((await store.telemetry())[0].project).toBe('My app');
  });

  it('lists a server older than 0.6 without stars or link', async () => {
    const { url } = await collector();
    const old = { instance: '0f3c9a2e-1111-4222-8333-944455556666', version: '0.5.0', projects: [{ name: 'Old', bugs: 4, ideas: 0, bugsDone: 3, ideasDone: 0 }] };
    expect(await sendReport(`${url}/telemetry`, old)).toBe(true);
    const { apps } = await (await fetch(`${url}/telemetry/apps`)).json();
    expect(apps[0]).toMatchObject({ name: 'Old', open: 1, share: 0.75, reviews: null, stars: null, url: null });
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
  });
});

describe('readReport', () => {
  const ok = { instance: '0f3c9a2e-1111-4222-8333-944455556666', version: '0.1.0', projects: [{ name: 'A', bugs: 3, ideas: 2, bugsDone: 1, ideasDone: 2 }] };
  it('takes a well-formed report, from before 0.6 and from 0.6 on', () => {
    expect(readReport(ok)).toEqual(ok);
    const six = { ...ok, projects: [{ ...ok.projects[0], reviews: 3, stars: 4.33, url: 'https://a.app/' }] };
    expect(readReport(six)?.projects[0]).toEqual({ ...six.projects[0], stars: 4.3 });
    const none = { ...ok, projects: [{ ...ok.projects[0], reviews: 0, stars: null }] };
    expect(readReport(none)?.projects[0]).toMatchObject({ reviews: 0, stars: null });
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
  it('refuses more done than there is, negative numbers and too many projects', () => {
    expect(readReport({ ...ok, projects: [{ ...ok.projects[0], bugsDone: 4 }] })).toBeNull();
    expect(readReport({ ...ok, projects: [{ ...ok.projects[0], bugs: -1 }] })).toBeNull();
    expect(readReport({ ...ok, projects: Array(21).fill(ok.projects[0]) })).toBeNull();
    expect(readReport({ ...ok, instance: 'not ok!' })).toBeNull();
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
  const row = (project: string, bugs: number, bugsDone: number, receivedAt = 100 * day) => ({
    instance: 'i-' + project, project, version: '0.6.0', bugs, ideas: 0, bugsDone, ideasDone: 0, reviews: null, stars: null, url: null, receivedAt,
  });
  it('ranks by share fixed, then by how many, puts apps without bugs last and drops quiet servers', () => {
    const list = listApps(
      [row('Half', 4, 2), row('None', 0, 0), row('All, few', 1, 1), row('All, many', 14, 14), row('Gone', 5, 5, 10 * day), row('Also half', 2, 1)],
      100 * day,
    );
    expect(list.map((a) => a.name)).toEqual(['All, many', 'All, few', 'Half', 'Also half', 'None']);
    expect(list.at(-1)).toMatchObject({ share: null, open: 0 });
  });
});

describe('summarize', () => {
  it('keeps a quiet server’s numbers in the totals but stops counting it as an installation', () => {
    const day = 86_400_000;
    const row = { project: 'A', version: '1', bugs: 1, ideas: 1, bugsDone: 1, ideasDone: 0, reviews: null, stars: null, url: null };
    const s = summarize(
      [
        { ...row, instance: 'live', receivedAt: 100 * day },
        { ...row, instance: 'gone', receivedAt: 10 * day },
      ],
      100 * day,
    );
    expect(s).toEqual({ installations: 1, projects: 2, bugs: 2, ideas: 2, bugsDone: 2, ideasDone: 0 });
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
    expect(await applyRules(store, { PNB_PROJECT_APPROVE: 'off' })).toEqual({ skipped: 'not_one_project' });
  });
});
