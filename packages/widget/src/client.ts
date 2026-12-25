import {
  encodeProof,
  loginMessage,
  normalizeAddress,
  normalizeOrigin,
  proofIsFresh,
  type Answer,
  type AppLogin,
  type BoardRead,
  type ErrorCode,
  type LoginProof,
  type Me,
  type Message,
  type PostContext,
  type PostFix,
  type PostKind,
  type PostStatus,
  type ShotType,
  type Update,
} from '@pleasenobugs/core';
import { insideNimiqPay, nimiqPayAccount, nimiqPaySigner, SignerError, type Signer } from './signer.js';

export { insideNimiqPay, nimiqPaySigner, SignerError, type Signer, type SignedMessage } from './signer.js';
export { createMatcher, sortPosts } from '@pleasenobugs/core';
export type * from '@pleasenobugs/core';

export interface ClientOptions {
  /** The API, e.g. `https://feedback.example.com` (no `/v1`). */
  server: string;
  /** The project id from the dashboard or `create-project`. */
  project: string;
  /**
   * How to get a signature. Defaults to Nimiq Pay's own wallet when running
   * inside it; outside Nimiq Pay, without one, the board is read-only.
   *
   * `null` means never ask, even inside Nimiq Pay: for a background read (a
   * badge, a bell) that must not put a wallet prompt in front of somebody who
   * did not tap anything.
   */
  signer?: Signer | null;
  /**
   * Your app's own wallet login, reused so nobody signs twice. Only works on a
   * project whose owner listed that exact message (`loginMessages`). A
   * function is read on every request, so a login or logout in your app is
   * picked up without recreating the client.
   *
   * Tried before the signer. If the server refuses it, the client stops using
   * it for this session and falls back to the signer.
   */
  appLogin?: AppLogin | null | (() => AppLogin | null | undefined);
  /** The origin written into the signed message. Defaults to this page's. */
  origin?: string;
  /**
   * Where the proof is remembered. Inside Nimiq Pay, `localStorage`: the
   * phone and the wallet are the user's own, so they sign once a month.
   * Anywhere else, `sessionStorage`: a browser may be shared, so signing in
   * lasts until the tab closes. `null` keeps it in memory only.
   */
  storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null;
  /**
   * Which address the wallet is on right now, without a prompt. A stored proof
   * for another address is dropped, so a user who switched accounts is not
   * spoken for by the old one. Defaults to Nimiq Pay's current account inside
   * it, with its own signer; that one may prompt, so it waits for the first
   * vote or post.
   */
  account?: () => Promise<string | null>;
  /** For tests and unusual runtimes. */
  fetch?: typeof fetch;
}

/**
 * Every call answers one of these rather than throwing, so a caller handles a
 * refusal with an `if` instead of a try. `network` is the server not
 * answering at all or not in time (15 seconds, a minute with a picture): what
 * was sent may have arrived, so send it again with the same id, `no_signer` is "there is no wallet to ask", `declined` is
 * the user saying no to the signature.
 */
export type Result<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; error: ErrorCode | 'network' | 'no_signer' | 'declined'; body?: unknown };

/** How long the server has to answer, and how long when a picture goes along. */
const WAIT_MS = 15_000;
const PICTURE_WAIT_MS = 60_000;

/**
 * A talking-to-the-server object for one project. Everything the widget does
 * goes through this, so anything the widget can do, a developer building their
 * own UI can do too.
 *
 * **It signs as late as possible.** Reading never asks the wallet: a stored
 * proof is sent if there is one and the board comes back as a stranger's if
 * there is not. The first *write* is what asks, because that is the moment the
 * user has a reason to tap "sign". After that the proof is remembered for its
 * lifetime (30 days).
 *
 * **A refused proof is retried once, freshly signed.** A proof can stop working
 * without the client knowing (the owner changed the project's origins, the
 * server restarted with a different clock), and the honest response to that is
 * to ask the wallet again, not to fail a vote.
 *
 * @example
 * const client = createClient({ server: 'https://feedback.example.com', project: 'k7q2m9xw4p' });
 * const board = await client.board();
 * if (board.ok) render(sortPosts(board.data.posts, 'top'));
 * await client.post({ id: crypto.randomUUID(), kind: 'idea', text: 'Dark mode' });
 */
export function createClient(options: ClientOptions) {
  const base = options.server.replace(/\/+$/, '');
  const project = options.project;
  const origin = normalizeOrigin(options.origin ?? (typeof location !== 'undefined' ? location.origin : ''));
  const signer =
    options.signer === null ? undefined : (options.signer ?? (insideNimiqPay() ? nimiqPaySigner() : undefined));
  const doFetch = options.fetch ?? globalThis.fetch.bind(globalThis);
  const inPay = insideNimiqPay();
  const key = `pleasenobugs.proof.${project}.${origin}`;
  const storage = options.storage === undefined ? (inPay ? safeLocalStorage() : forTheTab(key)) : options.storage;
  const account = options.account ?? (options.signer === undefined && inPay ? nimiqPayAccount : undefined);
  /** When the wallet's account was last compared with the stored proof. */
  let accountCheckedAt = 0;
  /**
   * Whether the wallet says its account without asking the user. Nimiq Pay
   * does once it has said it on this page, so not before.
   */
  let accountIsQuiet = options.account !== undefined;

  let proof: LoginProof | null = read();
  /** One signature at a time: two taps must not open two wallet prompts. */
  let signing: Promise<Result<string>> | null = null;
  /** Set once the server turned the app login down; it is not offered again. */
  let appLoginRefused = false;
  /** Set while the server says this page's origin is not on the project's list. */
  let originRefused = false;
  let originExplained = false;

  /** The app's own login as a proof, if there is one worth offering. */
  function fromApp(): LoginProof | null {
    if (appLoginRefused || !options.appLogin) return null;
    const a = typeof options.appLogin === 'function' ? options.appLogin() : options.appLogin;
    return a ? { ...a, origin, issued: 0 } : null;
  }

  function read(): LoginProof | null {
    try {
      const raw = storage?.getItem(key);
      if (!raw) return null;
      const p = JSON.parse(raw) as LoginProof;
      return proofIsFresh(p.issued) ? p : null;
    } catch {
      return null;
    }
  }

  function remember(p: LoginProof | null) {
    proof = p;
    try {
      if (p) storage?.setItem(key, JSON.stringify(p));
      else storage?.removeItem(key);
    } catch {
      // Private mode or a full quota: the proof lives in memory for this visit.
    }
  }

  /**
   * Drop the stored proof when the wallet has moved to another account. At
   * most every half minute: the account rarely changes.
   *
   * Only looking never puts a question from the wallet in front of anybody,
   * nor waits for the answer: a read skips this until the wallet can say it
   * without asking, and the first vote or post is what asks.
   */
  async function sameAccount(reading: boolean): Promise<void> {
    if (!account || !proof || Date.now() - accountCheckedAt < 30_000) return;
    if (reading && !accountIsQuiet) return;
    accountCheckedAt = Date.now();
    const now = await account();
    if (now) accountIsQuiet = true;
    if (now && proof && normalizeAddress(now) !== normalizeAddress(proof.address)) remember(null);
  }

  /** The app's login, else the stored proof if it is still good. Never asks the wallet. */
  function current(): LoginProof | null {
    const app = fromApp();
    if (app) return app;
    if (proof && !proofIsFresh(proof.issued)) remember(null);
    return proof;
  }

  /**
   * Ask the wallet for a fresh proof. Answers the signing address.
   * Concurrent callers share one prompt.
   */
  function signIn(): Promise<Result<string>> {
    const app = fromApp();
    if (app) return Promise.resolve({ ok: true, data: normalizeAddress(app.address) });
    if (!signer) return Promise.resolve({ ok: false, status: 0, error: 'no_signer' });
    if (signing) return signing;
    signing = (async (): Promise<Result<string>> => {
      try {
        const issued = Date.now();
        const signed = await signer(loginMessage({ project, origin, issued }));
        remember({ ...signed, origin, issued });
        // Nimiq Pay's signer listed the accounts on the way.
        if (account) accountIsQuiet = true;
        return { ok: true, data: normalizeAddress(signed.address) };
      } catch (e) {
        if (e instanceof SignerError && e.reason === 'no_wallet') {
          return { ok: false, status: 0, error: 'no_signer' };
        }
        return { ok: false, status: 0, error: 'declined' };
      } finally {
        signing = null;
      }
    })();
    return signing;
  }

  /**
   * The mistake everybody makes once: the app runs somewhere the board does
   * not list, a new domain or localhost. Said in the console in full, once,
   * because "that did not go through" sends a developer looking everywhere
   * but there.
   */
  function explainOrigin() {
    if (originExplained) return;
    originExplained = true;
    console.warn(
      `[pleasenobugs] The board "${project}" does not take sign-ins, votes or posts from ${origin}, because that address is not on its list. ` +
        `Add it to PNB_PROJECT_ORIGINS on your server, separated from the others by a comma, and restart the server (0.8.0 or newer).`,
    );
  }

  async function request<T>(
    method: string,
    path: string,
    opts: { body?: unknown; auth: 'none' | 'optional' | 'required'; blob?: boolean; picture?: boolean },
  ): Promise<Result<T>> {
    if (opts.auth !== 'none') await sameAccount(method === 'GET');
    const attempt = async (p: LoginProof | null): Promise<Result<T>> => {
      const headers: Record<string, string> = {};
      if (opts.body !== undefined) headers['content-type'] = 'application/json';
      if (p) headers.authorization = encodeProof(p);
      // A connection that hangs is no answer either, and nobody should be left
      // looking at a spinner. The wallet's own question is not on this clock.
      const late = new AbortController();
      const clock = setTimeout(() => late.abort(), opts.picture ? PICTURE_WAIT_MS : WAIT_MS);
      try {
        const res = await doFetch(`${base}${path}`, {
          method,
          headers,
          signal: late.signal,
          ...(opts.body !== undefined ? { body: JSON.stringify(opts.body) } : {}),
        });
        if (res.ok && opts.blob) return { ok: true, data: (await res.blob()) as T };
        const body = await res.json().catch(() => null);
        if (late.signal.aborted) return { ok: false, status: 0, error: 'network' };
        if (res.ok) return { ok: true, data: body as T };
        const error = (body && typeof body.error === 'string' ? body.error : 'internal') as ErrorCode;
        return { ok: false, status: res.status, error, body };
      } catch {
        return { ok: false, status: 0, error: 'network' };
      } finally {
        clearTimeout(clock);
      }
    };

    if (opts.auth === 'none') return attempt(null);

    let p = current();
    if (!p && opts.auth === 'required') {
      const signed = await signIn();
      if (!signed.ok) return signed;
      p = current();
    }
    const first = await attempt(p);
    if (p) originRefused = !first.ok && first.error === 'origin_not_allowed';
    if (originRefused) {
      explainOrigin();
      // Anybody may read the board, from anywhere: as a stranger, then. The
      // proof stays, and works as soon as the address is on the list.
      return opts.auth === 'optional' ? attempt(null) : first;
    }
    if (first.ok || first.status !== 401 || !p) return first;

    // The proof we had stopped working. Forget it, then: a read goes on as a
    // stranger, a write asks the wallet once more.
    if (p.message !== undefined) appLoginRefused = true;
    else remember(null);
    if (opts.auth === 'optional') return attempt(null);
    const again = await signIn();
    if (!again.ok) return again;
    return attempt(current());
  }

  const at = (path = '') => `/v1/projects/${encodeURIComponent(project)}${path}`;
  const post = (id: string) => at(`/posts/${encodeURIComponent(id)}`);

  return {
    /** The project this client talks to. */
    project,
    /** Whether the user can be signed in at all: a signer, or an app login. */
    get canSign() {
      return !!signer || fromApp() !== null;
    },
    /** The signed-in address, if a proof is stored. */
    address(): string | null {
      const p = current();
      return p ? normalizeAddress(p.address) : null;
    },
    /**
     * Whether the server last turned the user away because this page's origin
     * is not on the project's list. The board still reads, as a stranger's.
     */
    get originRefused() {
      return originRefused;
    },
    signIn,
    /** Forget the stored proof. The next write asks the wallet again. */
    signOut() {
      remember(null);
    },

    /** The whole board, plus `me` when signed in. Never prompts. */
    board: () => request<BoardRead>('GET', at('/posts'), { auth: 'optional' }),
    me: () => request<Me>('GET', at('/me'), { auth: 'required' }),
    answers: () => request<{ answers: Answer[] }>('GET', at('/answers'), { auth: 'required' }),

    /**
     * Write one. A review needs `rating` (1 to 5); a bug or an idea may carry
     * `shot`, a screenshot as base64. It goes on the board for everyone only
     * with `board: true`, which says the user agreed; without it only the
     * project's owners see it.
     */
    post: (p: {
      id: string;
      kind: PostKind;
      text: string;
      anon?: boolean;
      context?: PostContext;
      rating?: number;
      /** For the owners alone, never on the board. Bugs and ideas only. */
      private?: boolean;
      shot?: { type: ShotType; data: string; board?: boolean };
    }) => request<{ ok: true; left: number; pending?: boolean }>('POST', at('/posts'), { body: p, auth: 'required', picture: !!p.shot }),
    /** A post's screenshot: anybody's for one on the board, owners' for any. */
    shot: (id: string) => request<Blob>('GET', `${post(id)}/shot`, { auth: 'optional', blob: true, picture: true }),
    /**
     * Where a screenshot on the board can be read without a proof, for an
     * `<img>` to load by itself.
     */
    shotUrl: (id: string) => `${base}${post(id)}/shot`,
    /** Where the server draws an identicon, by the code a post carries in `face`. */
    faceUrl: (code: string) => `${base}/v1/identicons/${encodeURIComponent(code)}.svg`,
    vote: (id: string, up: boolean) =>
      request<{ ok: true; votes: number; voted: boolean }>('POST', `${post(id)}/vote`, {
        body: { up },
        auth: 'required',
      }),
    remove: (id: string) => request<{ ok: true }>('DELETE', post(id), { auth: 'required' }),
    setName: (name: string) =>
      request<{ ok: true; name?: string }>('PUT', at('/me'), { body: { name }, auth: 'required' }),
    /**
     * An owner answering a post. `fix` says where the fix is, on a bug or an
     * idea set to done: `{ version?, link? }`, the link on github.com or
     * gitlab.com. Moving a post away from done takes its fix away by itself.
     */
    manage: (
      id: string,
      change: {
        status?: PostStatus;
        reply?: string;
        hidden?: boolean;
        shotOff?: boolean;
        approved?: boolean;
        fix?: PostFix | null;
      },
    ) =>
      request<{ ok: true }>('POST', `${post(id)}/manage`, { body: change, auth: 'required' }),

    /**
     * Write under a post: an owner for the app, whenever they like; its
     * author only right after the app, on a bug or an idea that is not done
     * (`not_your_turn`, `closed` otherwise). `message.id` is yours to mint.
     */
    say: (id: string, message: { id: string; text: string }) =>
      request<{ ok: true; message: Message }>('POST', `${post(id)}/messages`, { body: message, auth: 'required' }),
    /**
     * Change your own last message before anybody answered it (`text`), or,
     * as an owner, take an author's message off the board or put it back
     * (`hidden`).
     */
    editMessage: (id: string, messageId: string, change: { text?: string; hidden?: boolean }) =>
      request<{ ok: true; message: Message }>('PATCH', `${post(id)}/messages/${encodeURIComponent(messageId)}`, {
        body: change,
        auth: 'required',
      }),
    /** Take your own last message back, before anybody answered it. */
    unsay: (id: string, messageId: string) =>
      request<{ ok: true }>('DELETE', `${post(id)}/messages/${encodeURIComponent(messageId)}`, { auth: 'required' }),

    /** What changed in the app, newest first. Anybody's to read; never prompts. */
    updates: () => request<{ updates: Update[] }>('GET', at('/updates'), { auth: 'optional' }),
    /**
     * An owner writing one. `link` is a page on github.com or gitlab.com;
     * `posts` are the bugs and ideas it fixed, which go to done with its
     * version and link.
     */
    postUpdate: (u: { id: string; title: string; text?: string; version?: string; link: string; posts?: string[] }) =>
      request<{ ok: true; update: Update }>('POST', at('/updates'), { body: u, auth: 'required' }),
    /** An owner taking one off the page. The posts it fixed stay done. */
    removeUpdate: (id: string) =>
      request<{ ok: true }>('DELETE', at(`/updates/${encodeURIComponent(id)}`), { auth: 'required' }),
  };
}

export type Client = ReturnType<typeof createClient>;

/**
 * `sessionStorage`, for a proof that lasts until the tab closes, or null where
 * it throws. A proof an older widget kept in `localStorage` under the same key
 * is dropped on the way, so it does not outlive the change by a month.
 */
function forTheTab(key: string): Storage | null {
  try {
    globalThis.localStorage?.removeItem(key);
  } catch {
    // Nothing to drop where storage is off.
  }
  try {
    const s = globalThis.sessionStorage;
    const probe = '__pleasenobugs__';
    s.setItem(probe, '1');
    s.removeItem(probe);
    return s;
  } catch {
    return null;
  }
}

/** `localStorage`, or null where touching it throws (private mode, sandboxed frames). */
function safeLocalStorage(): Storage | null {
  try {
    const s = globalThis.localStorage;
    const probe = '__pleasenobugs__';
    s.setItem(probe, '1');
    s.removeItem(probe);
    return s;
  } catch {
    return null;
  }
}
