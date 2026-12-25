import cors from 'cors';
import express from 'express';
import {
  DASHBOARD_PROJECT,
  DAY_MS,
  NAME_MAX,
  POST_ID_MAX,
  SHOT_MAX_BYTES,
  UPDATE_POSTS_MAX,
  UPDATE_TEXT_MAX,
  UPDATE_TITLE_MAX,
  cleanContext,
  cleanFix,
  cleanCodeLink,
  cleanVersion,
  decodeProof,
  identiconCode,
  shortAddress,
  isClosed,
  isPostKind,
  isPostStatus,
  isRating,
  lastWord,
  latestReply,
  takesAnswers,
  takesPrivate,
  takesShot,
  normalizeAddress,
  normalizeOrigin,
  type ErrorCode,
  type Me,
  type Message,
  type MessageFrom,
  type PostFix,
  type Project,
  type Update,
} from '@pleasenobugs/core';
import { checkProof } from './auth.js';
import { mayRead, olderReviews, publicProject, toVisible } from './board.js';
import { identiconSvg } from './identicon.js';
import { rateLimit } from './limit.js';
import {
  cleanLoginMessages,
  cleanName,
  cleanOrigins,
  cleanOwners,
  mergeRules,
  newProject,
  newProjectId,
} from './projects.js';
import type { PostPatch, PostRow, Shot, Store } from './store.js';

export interface RouterOptions {
  store: Store;
  /**
   * Where the dashboard runs. A proof signed for `Project: dashboard` is only
   * accepted from these origins, and only on the project routes. Empty means
   * no dashboard at all, which is the right default for a self-hoster, who
   * creates projects with the CLI.
   */
  dashboardOrigins?: string[];
  /** The clock, so tests can move it. */
  now?: () => number;
  /**
   * How many posts one IP address may send in a day, over every board here.
   * Off unless set: behind a phone network many people share one address, so
   * it suits a board on a public page more than one inside an app.
   */
  postsPerIpDay?: number;
}

/** How many answers `GET /answers` hands back. More than anybody will have. */
const ANSWERS_MAX = 10;

/**
 * Everything under `/v1`, as one Express router a developer can mount wherever
 * they like:
 *
 * ```ts
 * app.use('/feedback', createRouter({ store }));   // → /feedback/v1/...
 * ```
 *
 * It brings its own CORS and body parsing, so it works mounted into an app
 * that has neither. The routes and what they answer are `docs/api-v1.md`; the
 * comments here are about *why* each one is the way it is.
 */
export function createRouter(options: RouterOptions): express.Router {
  const { store } = options;
  const now = options.now ?? Date.now;
  const dashboardOrigins = (options.dashboardOrigins ?? []).map(normalizeOrigin);
  const router = express.Router();

  // Any origin may call, and that is safe for one reason: nothing here uses
  // cookies. Who you are is the proof in the Authorization header, and a page
  // cannot borrow somebody else's. The origin rules that *do* matter (which
  // sites may post on which board) are enforced on the proof itself.
  router.use(cors({ origin: true, allowedHeaders: ['content-type', 'authorization'], maxAge: 600 }));
  // A new post may carry a screenshot, base64 inside the JSON, so that one
  // route reads more. Everything else stays small; the parser below skips a
  // body that is already read.
  router.post('/v1/projects/:pid/posts', express.json({ limit: SHOT_B64_MAX + 32_768 }));
  router.use(express.json({ limit: '32kb' }));

  /** Express 4 does not catch a rejected promise; this hands it to the error handler. */
  const h =
    (fn: (req: express.Request, res: express.Response) => Promise<unknown>): express.RequestHandler =>
    (req, res, next) => {
      fn(req, res).catch(next);
    };

  const fail = (res: express.Response, status: number, error: ErrorCode, extra?: object) =>
    res.status(status).json({ error, ...extra });

  /** The project in the URL, or a 404 already sent. */
  async function project(req: express.Request, res: express.Response): Promise<Project | null> {
    const p = await store.getProject(String(req.params.pid));
    if (!p) fail(res, 404, 'no_project');
    return p;
  }

  type Reader =
    | { kind: 'stranger' }
    | { kind: 'wallet'; address: string; owner: boolean }
    | { kind: 'refused'; status: number; error: ErrorCode };

  /**
   * Who is reading this project's board.
   *
   * No header is a stranger. A header that does not hold up is a refusal, even
   * on a route a stranger could use: the client sent it believing it worked,
   * and silently treating them as a stranger would show them a board where
   * their own posts are not theirs.
   */
  async function reader(req: express.Request, p: Project): Promise<Reader> {
    const check = await checkProof(
      req.header('authorization'),
      p.id,
      req.header('origin'),
      now(),
      p.loginMessages ?? [],
    );
    if (!check.ok) {
      return check.reason === 'missing'
        ? { kind: 'stranger' }
        : { kind: 'refused', status: 401, error: 'unauthorized' };
    }
    if (!p.origins.includes(check.origin)) {
      return { kind: 'refused', status: 403, error: 'origin_not_allowed' };
    }
    return { kind: 'wallet', address: check.address, owner: p.owners.includes(check.address) };
  }

  /** A signed-in reader, or an error already sent. */
  async function wallet(req: express.Request, res: express.Response, p: Project) {
    const r = await reader(req, p);
    if (r.kind === 'wallet') return r;
    if (r.kind === 'stranger') fail(res, 401, 'unauthorized');
    else fail(res, r.status, r.error);
    return null;
  }

  /** The dashboard's wallet, or an error already sent. */
  async function dashboard(req: express.Request, res: express.Response): Promise<string | null> {
    if (!dashboardOrigins.length) {
      fail(res, 401, 'unauthorized');
      return null;
    }
    const check = await checkProof(req.header('authorization'), DASHBOARD_PROJECT, req.header('origin'), now());
    if (!check.ok) {
      fail(res, 401, 'unauthorized');
      return null;
    }
    if (!dashboardOrigins.includes(check.origin)) {
      fail(res, 403, 'origin_not_allowed');
      return null;
    }
    return check.address;
  }

  /** What one wallet needs to know about itself on one board. */
  async function me(p: Project, address: string, owner: boolean): Promise<Me> {
    const used = await store.countByAuthorSince(p.id, address, now() - DAY_MS);
    const out: Me = {
      owner,
      left: Math.max(0, p.rules.perDay - used),
      face: identiconCode(address),
      short: shortAddress(address),
    };
    const name = (await store.names(p.id, [address])).get(address);
    if (name) out.name = name;
    return out;
  }

  // ---- Reading ----

  router.get(
    '/v1/projects/:pid',
    h(async (req, res) => {
      const p = await project(req, res);
      if (p) res.json(publicProject(p));
    }),
  );

  router.get(
    '/v1/projects/:pid/posts',
    h(async (req, res) => {
      const p = await project(req, res);
      if (!p) return;
      const r = await reader(req, p);
      if (r.kind === 'refused') return fail(res, r.status, r.error);
      const address = r.kind === 'wallet' ? r.address : null;
      const owner = r.kind === 'wallet' && r.owner;

      const rows = await store.posts(p.id, address);
      // Only each person's newest review counts and stands on the board; the
      // ones before it are marked, for their own page.
      const older = olderReviews(rows);
      // Hidden posts reach owners, marked, so hiding can be undone. Everybody
      // else gets a board without them, their authors included. A post waiting
      // for approval reaches owners and its own author, who would otherwise
      // think it had been lost; a private one reaches the same two, always. An
      // anonymous review that was replaced has no page to stay on: it reaches
      // the same two, so nobody can line it up with the one after it.
      const shown = owner
        ? rows
        : rows.filter(
            (row) => mayRead(row, address) && !(older.has(row.id) && row.anon && row.author !== address),
          );
      // One lookup for every author who let their name show, rather than one
      // per post: a board is mostly a handful of people saying several things.
      const named = [...new Set(shown.filter((row) => !row.anon).map((row) => row.author))];
      const names = await store.names(p.id, named);
      const updates = (await store.updates(p.id)).length;

      res.json({
        project: publicProject(p),
        posts: shown.map((row) => toVisible(row, address, names.get(row.author), owner, older.has(row.id))),
        ...(r.kind === 'wallet' ? { me: await me(p, r.address, r.owner) } : {}),
        ...(updates ? { updates } : {}),
      });
    }),
  );

  router.get(
    '/v1/projects/:pid/updates',
    h(async (req, res) => {
      const p = await project(req, res);
      if (!p) return;
      const r = await reader(req, p);
      if (r.kind === 'refused') return fail(res, r.status, r.error);
      // Public like the board, so the posts an update names are only those
      // anybody can see there: never a hidden one, one still waiting, or a
      // private one.
      const visible = new Set(
        (await store.posts(p.id, null)).filter((row) => mayRead(row, null)).map((row) => row.id),
      );
      const updates = await store.updates(p.id);
      res.json({ updates: updates.map((u) => ({ ...u, posts: u.posts.filter((id) => visible.has(id)) })) });
    }),
  );

  router.get(
    '/v1/projects/:pid/me',
    h(async (req, res) => {
      const p = await project(req, res);
      if (!p) return;
      const w = await wallet(req, res, p);
      if (w) res.json(await me(p, w.address, w.owner));
    }),
  );

  router.get(
    '/v1/projects/:pid/answers',
    h(async (req, res) => {
      const p = await project(req, res);
      if (!p) return;
      const w = await wallet(req, res, p);
      if (w) res.json({ answers: await store.answersFor(p.id, w.address, ANSWERS_MAX) });
    }),
  );

  router.get(
    '/v1/projects/:pid/posts/:id/shot',
    h(async (req, res) => {
      const p = await project(req, res);
      if (!p) return;
      const r = await reader(req, p);
      if (r.kind === 'refused') return fail(res, r.status, r.error);
      const id = String(req.params.id);
      const [post, shot] = await Promise.all([store.getPost(p.id, id), store.getShot(p.id, id)]);
      // On the board it is anybody's, like the post it belongs to, and needs
      // no proof, so the widget can show it as a plain image. Anything else,
      // a screenshot its author kept for the owners, one an owner took off,
      // or one under a hidden, waiting or private post, is the owners' alone.
      // Everybody else hears there is nothing here, rather than that there is
      // something they may not see.
      const owner = r.kind === 'wallet' && r.owner;
      if (!post || !shot || (!owner && (shot.for !== 'board' || !mayRead(post, null)))) {
        return fail(res, 404, 'no_post');
      }
      res.set({
        'content-type': shot.type,
        // Never kept, by a browser or anything in between, so taking one off
        // the board takes it off for the next person who looks.
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
        'x-robots-tag': 'noindex',
        'content-security-policy': "default-src 'none'",
      });
      res.send(Buffer.from(shot.data));
    }),
  );

  // A wallet's identicon, by the code a post carries in `face`. Belongs to no
  // project and says nothing about anybody: the same twelve digits draw the
  // same picture for everyone, forever, so the browser may keep it for good.
  router.get(
    '/v1/identicons/:code.svg',
    h(async (req, res) => {
      const svg = await identiconSvg(String(req.params.code));
      if (!svg) return fail(res, 404, 'not_found');
      res.set({
        'content-type': 'image/svg+xml',
        'cache-control': 'public, max-age=31536000, immutable',
        'x-content-type-options': 'nosniff',
        'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'",
      });
      res.send(svg);
    }),
  );

  // ---- Writing ----

  router.put(
    '/v1/projects/:pid/me',
    h(async (req, res) => {
      const p = await project(req, res);
      if (!p) return;
      const w = await wallet(req, res, p);
      if (!w) return;
      const raw = (req.body ?? {}).name;
      if (typeof raw !== 'string' || raw.trim().length > NAME_MAX) return fail(res, 400, 'bad_request');
      const name = raw.trim() || undefined;
      await store.setName(p.id, w.address, name);
      res.json({ ok: true, ...(name ? { name } : {}) });
    }),
  );

  if (options.postsPerIpDay) {
    router.post('/v1/projects/:pid/posts', rateLimit({ windowMs: DAY_MS, max: options.postsPerIpDay, name: 'post-day' }));
  }
  router.post(
    '/v1/projects/:pid/posts',
    rateLimit({
      windowMs: 15 * 60_000,
      max: 10,
      name: 'post',
      // Per wallet on top of the per-IP window. The daily allowance is the
      // real rule; this is the brake on somebody hammering the route.
      by: (req) => decodeProof(req.header('authorization'))?.address,
    }),
    h(async (req, res) => {
      const p = await project(req, res);
      if (!p) return;
      const w = await wallet(req, res, p);
      if (!w) return;

      const body = (req.body ?? {}) as Record<string, unknown>;
      const text = typeof body.text === 'string' ? body.text.trim() : '';
      const context = body.context === undefined ? {} : cleanContext(body.context);
      const shotRule = p.rules.screenshots ?? 'board';
      const sent = body.shot === undefined ? undefined : readShot(body.shot);
      // Sent to the owners alone, or on the board like everything else. Only
      // a bug or an idea can be private: a review is a public word on the app.
      const priv = body.private === true;
      // What the board allows beats what the widget asked: none at all, or
      // the owners' alone whatever the author ticked. A private post's
      // screenshot is the owners' too, like the post.
      const shot = sent && (shotRule === 'owners' || priv) ? { ...sent, board: false } : sent;
      if (
        typeof body.id !== 'string' ||
        !body.id ||
        body.id.length > POST_ID_MAX ||
        !isPostKind(body.kind) ||
        !p.rules.kinds.includes(body.kind) ||
        !text ||
        text.length > p.rules.textMax ||
        context === null ||
        // Stars on a review and on nothing else.
        (body.kind === 'review' ? !isRating(body.rating) : body.rating !== undefined) ||
        shot === null ||
        (shot && (!takesShot(body.kind) || shotRule === 'off')) ||
        (body.private !== undefined && typeof body.private !== 'boolean') ||
        (priv && !takesPrivate(body.kind))
      ) {
        return fail(res, 400, 'bad_request');
      }

      // A review may be written again whenever the app changed your mind:
      // the newest is the one that counts (see `olderReviews`), so the
      // average still counts people, not keystrokes. None is ever edited.

      // Sent before, and only the answer got lost. Said before the daily
      // allowance is counted: that very post may have been the last one.
      if (await store.getPost(p.id, body.id)) return fail(res, 409, 'duplicate');

      const at = now();
      // An owner's own post needs nobody's approval, and neither does a
      // private one: approving is about what goes on the board.
      const pending = !!p.rules.approve && !w.owner && !priv;
      const used = await store.countByAuthorSince(p.id, w.address, at - DAY_MS);
      if (used >= p.rules.perDay) {
        console.warn(`[post] ${p.id} too_many ${tag(w.address)} today=${used}`);
        return fail(res, 429, 'too_many', { perDay: p.rules.perDay });
      }

      const created = await store.createPost(
        {
          projectId: p.id,
        id: body.id,
        author: w.address,
        // Anonymous unless the author explicitly asked to be named. Getting
        // this wrong in the private direction costs a name on a card; getting
        // it wrong the other way puts somebody's name where they did not want it.
        anon: body.anon !== false,
        kind: body.kind,
        text,
        at,
          status: 'open',
          ...(Object.keys(context).length ? { context } : {}),
          ...(body.kind === 'review' ? { rating: body.rating as number } : {}),
          ...(pending ? { pending: true } : {}),
          ...(priv ? { private: true } : {}),
        },
        shot,
      );
      if (!created) return fail(res, 409, 'duplicate');
      const with_ = shot ? ` with a ${shot.data.length} byte screenshot` : '';
      console.info(`[post] ${p.id} ${tag(w.address)} posted ${body.kind} ${body.id}${with_}${pending ? ', waiting' : ''}${priv ? ', private' : ''}`);
      res.json({ ok: true, left: Math.max(0, p.rules.perDay - used - 1), ...(pending ? { pending: true } : {}) });
    }),
  );

  router.post(
    '/v1/projects/:pid/posts/:id/vote',
    h(async (req, res) => {
      const p = await project(req, res);
      if (!p) return;
      const w = await wallet(req, res, p);
      if (!w) return;
      const post = await store.getPost(p.id, String(req.params.id));
      if (!post || (!w.owner && !mayRead(post, w.address))) {
        return fail(res, 404, 'no_post');
      }
      // Stated rather than toggled, so a retry lands where the tap meant it to.
      const up = (req.body ?? {}).up !== false;
      const votes = await store.vote(p.id, post.id, w.address, up);
      res.json({ ok: true, votes, voted: up });
    }),
  );

  router.delete(
    '/v1/projects/:pid/posts/:id',
    h(async (req, res) => {
      const p = await project(req, res);
      if (!p) return;
      const w = await wallet(req, res, p);
      if (!w) return;
      const post = await store.getPost(p.id, String(req.params.id));
      if (!post) return fail(res, 404, 'no_post');
      if (post.author !== w.address && !w.owner) return fail(res, 403, 'not_yours');
      await store.deletePost(p.id, post.id);
      console.info(`[post] ${p.id} ${tag(w.address)} deleted ${post.id}`);
      res.json({ ok: true });
    }),
  );

  // ---- The conversation under a post ----
  //
  // Two sides, decided by who signed: an owner speaks for the app, the
  // post's author for themselves, and nobody else speaks at all. The app may
  // write whenever it likes; the author only right after the app, and only
  // on a bug or an idea that is not closed (see `authorMayAnswer` in core).
  // Each change is written only if the conversation is still what this
  // request read, so two answers sent at once never both land.

  /** The post in the URL if this wallet may see it, or a 404 already sent. */
  async function readablePost(res: express.Response, p: Project, w: { address: string; owner: boolean }, id: string) {
    const post = await store.getPost(p.id, id);
    if (!post || (!w.owner && !mayRead(post, w.address))) {
      fail(res, 404, 'no_post');
      return null;
    }
    return post;
  }

  /** Which side of the conversation this wallet is on, if any. An owner's own post is still the app's. */
  const side = (post: PostRow, w: { address: string; owner: boolean }): MessageFrom | null =>
    w.owner ? 'app' : post.author === w.address ? 'author' : null;

  /** A message's text from a request body, or null when it is not one. */
  const messageText = (v: unknown, max: number): string | null => {
    const text = typeof v === 'string' ? v.trim() : '';
    return text && text.length <= max ? text : null;
  };

  router.post(
    '/v1/projects/:pid/posts/:id/messages',
    rateLimit({
      windowMs: 15 * 60_000,
      max: 30,
      name: 'message',
      by: (req) => decodeProof(req.header('authorization'))?.address,
    }),
    h(async (req, res) => {
      const p = await project(req, res);
      if (!p) return;
      const w = await wallet(req, res, p);
      if (!w) return;
      const post = await readablePost(res, p, w, String(req.params.id));
      if (!post) return;

      const body = (req.body ?? {}) as Record<string, unknown>;
      const text = messageText(body.text, p.rules.replyMax);
      if (typeof body.id !== 'string' || !body.id || body.id.length > POST_ID_MAX || text === null) {
        return fail(res, 400, 'bad_request');
      }
      const from = side(post, w);
      if (!from) return fail(res, 403, 'not_yours');
      const prev = post.thread ?? [];
      if (prev.some((m) => m.id === body.id)) return fail(res, 409, 'duplicate');
      if (from === 'author') {
        if (!takesAnswers(post.kind) || isClosed(post.status)) return fail(res, 409, 'closed');
        if (lastWord(prev)?.from !== 'app') return fail(res, 409, 'not_your_turn');
      } else if (post.kind === 'review' && prev.some((m) => m.from === 'app' && !m.hidden)) {
        // A review gets one answer from the app, which can be changed.
        return fail(res, 409, 'not_your_turn');
      }

      const message: Message = { id: body.id, from, text, at: now() };
      if (!(await store.setThread(p.id, post.id, [...prev, message], prev))) return fail(res, 409, 'not_your_turn');
      // The app writing is an answer its author hears about; the author
      // writing is not news to the author.
      if (from === 'app') await store.updatePost(p.id, post.id, { answeredAt: message.at });
      console.info(`[message] ${p.id} ${from === 'app' ? 'owner' : tag(w.address)} wrote under ${post.id}`);
      res.json({ ok: true, message });
    }),
  );

  router.patch(
    '/v1/projects/:pid/posts/:id/messages/:mid',
    h(async (req, res) => {
      const p = await project(req, res);
      if (!p) return;
      const w = await wallet(req, res, p);
      if (!w) return;
      const post = await readablePost(res, p, w, String(req.params.id));
      if (!post) return;
      const prev = post.thread ?? [];
      const message = prev.find((m) => m.id === String(req.params.mid));
      if (!message) return fail(res, 404, 'not_found');

      const { text: rawText, hidden } = (req.body ?? {}) as Record<string, unknown>;
      if (rawText === undefined && hidden === undefined) return fail(res, 400, 'bad_request');
      let next = { ...message };
      const at = now();
      if (hidden !== undefined) {
        // Owners take an author's words off the board, like a post. The
        // app's own words they change or take back instead.
        if (!w.owner) return fail(res, 403, 'not_owner');
        if (typeof hidden !== 'boolean' || message.from !== 'author') return fail(res, 400, 'bad_request');
        if (hidden) next.hidden = true;
        else delete next.hidden;
      }
      if (rawText !== undefined) {
        const text = messageText(rawText, p.rules.replyMax);
        if (text === null) return fail(res, 400, 'bad_request');
        if (side(post, w) !== message.from) return fail(res, 403, 'not_yours');
        if (message.from === 'author' && isClosed(post.status)) return fail(res, 409, 'closed');
        // Only while nobody answered it: changing what somebody already
        // replied to would change what they replied to.
        if (lastWord(prev)?.id !== message.id) return fail(res, 409, 'not_your_turn');
        if (text !== message.text) next = { ...next, text, edited: at };
      }

      const thread = prev.map((m) => (m.id === message.id ? next : m));
      if (!(await store.setThread(p.id, post.id, thread, prev))) return fail(res, 409, 'not_your_turn');
      if (message.from === 'app' && next.text !== message.text) {
        await store.updatePost(p.id, post.id, { answeredAt: at });
      }
      res.json({ ok: true, message: next });
    }),
  );

  router.delete(
    '/v1/projects/:pid/posts/:id/messages/:mid',
    h(async (req, res) => {
      const p = await project(req, res);
      if (!p) return;
      const w = await wallet(req, res, p);
      if (!w) return;
      const post = await readablePost(res, p, w, String(req.params.id));
      if (!post) return;
      const prev = post.thread ?? [];
      const message = prev.find((m) => m.id === String(req.params.mid));
      if (!message) return fail(res, 404, 'not_found');
      // Your own last word, taken back before anybody answered it. An owner
      // hides an author's message instead, so it can come back.
      if (side(post, w) !== message.from) return fail(res, 403, 'not_yours');
      if (message.from === 'author' && isClosed(post.status)) return fail(res, 409, 'closed');
      if (lastWord(prev)?.id !== message.id) return fail(res, 409, 'not_your_turn');
      const thread = prev.filter((m) => m.id !== message.id);
      if (!(await store.setThread(p.id, post.id, thread, prev))) return fail(res, 409, 'not_your_turn');
      res.json({ ok: true });
    }),
  );

  // ---- Owners ----

  router.post(
    '/v1/projects/:pid/posts/:id/manage',
    h(async (req, res) => {
      const p = await project(req, res);
      if (!p) return;
      const w = await wallet(req, res, p);
      if (!w) return;
      if (!w.owner) return fail(res, 403, 'not_owner');
      const post = await store.getPost(p.id, String(req.params.id));
      if (!post) return fail(res, 404, 'no_post');

      const { status, reply, hidden, shotOff, approved, fix } = (req.body ?? {}) as Record<string, unknown>;
      const patch: PostPatch = {};
      // Whether this call was an *answer*, which is what the author is told
      // about. Hiding is not: telling somebody their post was taken down is
      // the start of an argument the board has nowhere to hold. Nor is saving
      // the same words twice.
      let answered = false;

      if (status !== undefined) {
        // A review is not a request, so it never stands anywhere but open.
        if (!isPostStatus(status) || (post.kind === 'review' && status !== 'open')) {
          return fail(res, 400, 'bad_request');
        }
        if (status !== post.status) answered = true;
        patch.status = status;
      }
      // `reply` is how widgets from before conversations answer: one text,
      // the app's latest word. Saving the same words again changes nothing,
      // which matters because such a widget sends them with every save.
      // Different words change the app's last message while nobody has
      // answered it, or add one after the author's answer; empty takes the
      // last one back. The messages routes below do the same, one at a time.
      let thread: { next: Message[]; prev: Message[] } | null = null;
      if (reply !== undefined) {
        if (typeof reply !== 'string' || reply.trim().length > p.rules.replyMax) {
          return fail(res, 400, 'bad_request');
        }
        const said = reply.trim();
        const prev = post.thread ?? [];
        const last = lastWord(prev);
        if (said !== (latestReply(prev)?.text ?? '')) {
          const at = now();
          let next = prev;
          if (last?.from === 'app') {
            next = said
              ? prev.map((m) => (m.id === last.id ? { ...m, text: said, edited: at } : m))
              : prev.filter((m) => m.id !== last.id);
          } else if (said) {
            next = [...prev, { id: `reply-${at}`, from: 'app', text: said, at }];
          }
          if (next !== prev) {
            answered = true;
            thread = { next, prev };
          }
        }
      }
      // Where the fix is: a version and a GitHub or GitLab link, on a bug or an
      // idea that is done once this call is through, and on nothing else.
      // Telling somebody "fixed in 1.4.2" is an answer like any other.
      const done = (patch.status ?? post.status) === 'done';
      if (fix !== undefined) {
        const cleaned = fix === null ? {} : cleanFix(fix);
        if (cleaned === null) return fail(res, 400, 'bad_request');
        const next = Object.keys(cleaned).length ? cleaned : null;
        if (next && (post.kind === 'review' || !done)) return fail(res, 400, 'bad_request');
        if (!sameFix(next, post.fix)) answered = true;
        patch.fix = next;
      }
      // Moved away from done: the fix goes with it, rather than lingering
      // under a post that says it is planned again.
      if (!done && post.fix) patch.fix = null;
      if (hidden !== undefined) {
        if (typeof hidden !== 'boolean') return fail(res, 400, 'bad_request');
        patch.hidden = hidden;
      }
      // Letting a waiting post onto the board. Not an answer either: the
      // author sees it arrive there, which says it.
      if (approved !== undefined) {
        if (typeof approved !== 'boolean') return fail(res, 400, 'bad_request');
        patch.pending = !approved;
      }
      // Taking a screenshot off the board leaves the post on it. Putting one
      // back only works for a screenshot its author agreed to show; the store
      // leaves any other with the owners.
      if (shotOff !== undefined && typeof shotOff !== 'boolean') return fail(res, 400, 'bad_request');
      if (answered) patch.answeredAt = now();

      // First, since it is the one part that can find the conversation moved on.
      if (thread && !(await store.setThread(p.id, post.id, thread.next, thread.prev))) {
        return fail(res, 409, 'not_your_turn');
      }
      await store.updatePost(p.id, post.id, patch);
      if (typeof shotOff === 'boolean') await store.setShotOff(p.id, post.id, shotOff);
      // A screenshot is there to get something fixed. Once it is, or will not
      // be, nobody needs a picture of somebody's screen any more.
      if (patch.status === 'done' || patch.status === 'declined') await store.deleteShot(p.id, post.id);
      console.info(`[post] ${p.id} owner managed ${post.id}`);
      res.json({ ok: true });
    }),
  );

  router.post(
    '/v1/projects/:pid/updates',
    h(async (req, res) => {
      const p = await project(req, res);
      if (!p) return;
      const w = await wallet(req, res, p);
      if (!w) return;
      if (!w.owner) return fail(res, 403, 'not_owner');

      const body = (req.body ?? {}) as Record<string, unknown>;
      const title = typeof body.title === 'string' ? body.title.trim() : '';
      const text = body.text === undefined ? '' : typeof body.text === 'string' ? body.text.trim() : null;
      const version = body.version === undefined ? '' : cleanVersion(body.version);
      const link = cleanCodeLink(body.link);
      const asked = body.posts === undefined ? [] : body.posts;
      if (
        typeof body.id !== 'string' ||
        !body.id ||
        body.id.length > POST_ID_MAX ||
        !title ||
        title.length > UPDATE_TITLE_MAX ||
        text === null ||
        text.length > UPDATE_TEXT_MAX ||
        version === null ||
        // Every update has somewhere to go: that is what tapping one does.
        !link ||
        !Array.isArray(asked) ||
        asked.length > UPDATE_POSTS_MAX ||
        !asked.every((id) => typeof id === 'string')
      ) {
        return fail(res, 400, 'bad_request');
      }
      // A retry of one already written: refused before any post is touched.
      if ((await store.updates(p.id)).some((u) => u.id === body.id)) return fail(res, 409, 'duplicate');

      // The bugs and ideas it fixed, of those on this board. Each goes to
      // done with this update's version and link, which is the point of
      // ticking it: one write, and every author hears their thing shipped.
      const at = now();
      const fix: PostFix = { ...(version ? { version } : {}), link };
      const fixed: string[] = [];
      for (const id of new Set(asked as string[])) {
        const post = await store.getPost(p.id, id);
        if (!post || post.kind === 'review') continue;
        fixed.push(post.id);
        if (post.status === 'done' && sameFix(fix, post.fix)) continue;
        await store.updatePost(p.id, post.id, { status: 'done', fix, answeredAt: at });
        // Done, so nobody needs the picture of somebody's screen any more.
        await store.deleteShot(p.id, post.id);
      }

      const update: Update = {
        id: body.id,
        title,
        ...(text ? { text } : {}),
        ...(version ? { version } : {}),
        link,
        at,
        posts: fixed,
      };
      if (!(await store.createUpdate(p.id, update))) return fail(res, 409, 'duplicate');
      console.info(`[update] ${p.id} owner wrote ${update.id}, fixing ${fixed.length}`);
      res.json({ ok: true, update });
    }),
  );

  router.delete(
    '/v1/projects/:pid/updates/:id',
    h(async (req, res) => {
      const p = await project(req, res);
      if (!p) return;
      const w = await wallet(req, res, p);
      if (!w) return;
      if (!w.owner) return fail(res, 403, 'not_owner');
      // The posts it fixed stay fixed: taking a page off the list does not
      // un-ship anything.
      if (!(await store.deleteUpdate(p.id, String(req.params.id)))) return fail(res, 404, 'no_update');
      console.info(`[update] ${p.id} owner deleted ${String(req.params.id)}`);
      res.json({ ok: true });
    }),
  );

  // ---- Projects (dashboard) ----

  router.post(
    '/v1/projects',
    rateLimit({ windowMs: 60 * 60_000, max: 5, name: 'create-project' }),
    h(async (req, res) => {
      const owner = await dashboard(req, res);
      if (!owner) return;
      const body = (req.body ?? {}) as Record<string, unknown>;
      const name = cleanName(body.name);
      const origins = cleanOrigins(body.origins);
      if (!name || !origins) return fail(res, 400, 'bad_request');

      let id = newProjectId();
      while (await store.getProject(id)) id = newProjectId();
      const p = newProject({ id, name, origins, owner, now: now() });
      await store.putProject(p);
      console.info(`[project] ${tag(owner)} created ${p.id}`);
      res.json(p);
    }),
  );

  router.get(
    '/v1/projects',
    h(async (req, res) => {
      const owner = await dashboard(req, res);
      if (!owner) return;
      const projects = await store.projectsOwnedBy(owner);
      res.json({
        projects: await Promise.all(
          projects.map(async (p) => ({
            ...p,
            unseen: await store.countSince(p.id, await store.getSeen(p.id, owner)),
          })),
        ),
      });
    }),
  );

  router.patch(
    '/v1/projects/:pid',
    h(async (req, res) => {
      const owner = await dashboard(req, res);
      if (!owner) return;
      const p = await project(req, res);
      if (!p) return;
      if (!p.owners.includes(owner)) return fail(res, 403, 'not_owner');

      const body = (req.body ?? {}) as Record<string, unknown>;
      const next: Project = { ...p };
      if (body.name !== undefined) {
        const name = cleanName(body.name);
        if (!name) return fail(res, 400, 'bad_request');
        next.name = name;
      }
      if (body.origins !== undefined) {
        const origins = cleanOrigins(body.origins);
        if (!origins) return fail(res, 400, 'bad_request');
        next.origins = origins;
      }
      if (body.owners !== undefined) {
        // Never empty: a project nobody owns is a project nobody can answer.
        const owners = cleanOwners(body.owners);
        if (!owners) return fail(res, 400, 'bad_request');
        next.owners = owners;
      }
      if (body.rules !== undefined) {
        const rules = mergeRules(p.rules, body.rules);
        if (!rules) return fail(res, 400, 'bad_request');
        next.rules = rules;
      }
      if (body.loginMessages !== undefined) {
        const messages = cleanLoginMessages(body.loginMessages);
        if (!messages) return fail(res, 400, 'bad_request');
        if (messages.length) next.loginMessages = messages;
        else delete next.loginMessages;
      }
      await store.putProject(next);
      console.info(`[project] ${tag(owner)} changed ${p.id}`);
      res.json(next);
    }),
  );

  router.post(
    '/v1/projects/:pid/seen',
    h(async (req, res) => {
      const owner = await dashboard(req, res);
      if (!owner) return;
      const p = await project(req, res);
      if (!p) return;
      if (!p.owners.includes(owner)) return fail(res, 403, 'not_owner');
      await store.setSeen(p.id, owner, now());
      res.json({ ok: true });
    }),
  );

  return router;
}

/** The longest base64 a screenshot of `SHOT_MAX_BYTES` can be. */
const SHOT_B64_MAX = Math.ceil(SHOT_MAX_BYTES / 3) * 4;

/**
 * A screenshot from a request body, `{ type, data, board? }` with `data` in base64, or
 * null when it is not one. The bytes have to start the way the type says, so
 * nothing but an image is ever stored or served back.
 */
function readShot(v: unknown): Shot | null {
  if (!v || typeof v !== 'object') return null;
  const { type, data, board } = v as Record<string, unknown>;
  // Only an explicit yes puts it on the board. A widget that never asked its
  // user, an older one or a script, sends nothing and gets owners only.
  if (board !== undefined && typeof board !== 'boolean') return null;
  const agreed = board === true;
  if (typeof data !== 'string' || !data || data.length > SHOT_B64_MAX) return null;
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(data)) return null;
  const bytes = new Uint8Array(Buffer.from(data, 'base64'));
  if (!bytes.length || bytes.length > SHOT_MAX_BYTES) return null;
  const starts = (...sig: number[]) => sig.every((b, i) => bytes[i] === b);
  const ascii = (at: number, s: string) => [...s].every((c, i) => bytes[at + i] === c.charCodeAt(0));
  if (type === 'image/jpeg' && starts(0xff, 0xd8, 0xff)) return { type, data: bytes, board: agreed };
  if (type === 'image/png' && starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) {
    return { type, data: bytes, board: agreed };
  }
  if (type === 'image/webp' && ascii(0, 'RIFF') && ascii(8, 'WEBP')) return { type, data: bytes, board: agreed };
  return null;
}

/** Whether two fixes say the same, absent and empty being the same nothing. */
function sameFix(a: PostFix | null | undefined, b: PostFix | null | undefined): boolean {
  return (a?.version ?? '') === (b?.version ?? '') && (a?.link ?? '') === (b?.link ?? '');
}

/** A wallet, short enough for a log line and not enough to identify anyone at a glance. */
function tag(address: string): string {
  const a = normalizeAddress(address);
  return `${a.slice(0, 4)}…${a.slice(-4)}`;
}
