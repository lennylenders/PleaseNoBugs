import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  createMatcher,
  isClosed,
  lastWord,
  sortPosts,
  waitingOnApp,
  type BoardRead,
  type BoardSort,
  type Message,
  type Post,
  type PostContext,
  type PostKind,
} from '@pleasenobugs/core';
import type { Client } from '../client.js';
import { attemptId, draftPlace, forgetDrafts, keepDraft, landed } from '../drafts.js';
import { NO_FILTER, filtersOn, findIn, matchesFilter, type BoardFilter, type Found, type OwnFilter } from '../filter.js';
import { fixedNotes } from '../fixed.js';
import { readAnon, readAsked, readUpdatesSeen, writeAnon, writeAsked, writeUpdatesSeen } from '../prefs.js';
import { forReaders } from '../readonly.js';
import { insideNimiqPay } from '../signer.js';
import { freshCount } from '../updates.js';
import type { CopyKey, Translate } from '../i18n.js';
import { Choose, Sent } from './Choose.js';
import { Compose, type Draft, type Screenshots } from './Compose.js';
import { KIND, PostCard, Stars } from './PostCard.js';
import { FixedNote } from './FixedNote.js';
import { Manage, type ManageChange } from './Manage.js';
import { DeleteSheet, FilterSheet, LogOutSheet, NameSheet, ShotSheet, SignInSheet, filterLabel } from './Sheets.js';
import { Face } from './Face.js';
import { Settings } from './Settings.js';
import { Talk } from './Talk.js';
import { PayDeleteSheet, PayTalk } from './PayTalk.js';
import { PayChoose, PayChooseSheet, PaySentSheet, PayWriteSheet } from './PayWrite.js';
import { PayUpdates } from './PayUpdates.js';
import { PayLogOutSheet, PaySettings } from './PaySettings.js';
import { PayManage } from './PayManage.js';
import { PayPerson } from './PayPerson.js';
import { Person } from './Person.js';
import { Updates, type UpdateDraft } from './Updates.js';
import * as Icon from './icons.js';
import * as N from './nimiq-icons.js';
import {
  BoardLine,
  PayApplied,
  PayBar,
  PayEmpty,
  PayFilterSheet,
  PayFixedNote,
  PayHeader,
  PayNotice,
  PayRow,
  PaySearch,
  PayShot,
  PaySignInSheet,
} from './Pay.js';
import type { Look } from '../themes/index.js';
import { useBackStep } from './back.js';
import type { Turn, Way } from './phone.js';
import { drawNow } from './typing.js';

const PER_PAGE = 15;
/** How long to look on the board for something that got no answer. */
const LOOK_MS = 5_000;

/**
 * Whether a post's screenshot is on the board, so it can be shown as a plain
 * image. An owner hears about every screenshot, but reads one that is not on
 * the board through the page where they answer it, with their proof; nor is one under a
 * post they hid.
 */
const onBoard = (p: Post) => !!p.shot && (p.shotFor ?? 'board') === 'board' && !p.hidden;
/** How long a toast stays up, and the "Feedback sent!" screen. */
const TOAST_MS = 2600;
/** How long the list rests before Send feedback unfolds again. */
const UNFOLD_MS = 700;

export interface AppProps {
  client: Client;
  t: Translate;
  locale: string;
  /** What the board calls the app ("{app} says"). Defaults to the project's name. */
  appName?: string;
  /** A display name the host app already knows, offered when the user shows theirs. */
  suggestName?: string;
  /** Sent with every bug, to owners only: a version, a screen. */
  context?: PostContext;
  /** Words common in this app, so the lookalike matcher ignores them. */
  noise?: string[];
  /** Offer only these kinds, of the ones the project accepts. All of them when absent. */
  kinds?: PostKind[];
  /** Whether bugs and ideas may carry a screenshot, and who sees it. On the board unless set otherwise. */
  screenshots?: Screenshots;
  /**
   * The board to read and nothing else: no writing, no votes, no signing in,
   * every post anonymous and without its screenshot (see `forReaders`).
   */
  readonly?: boolean;
  /** Whether a writer may show a name. Off for a board on a public page, where nobody should leave one. */
  names?: boolean;
  /**
   * The logo before the board's title, and before the app's messages in a
   * conversation: PleaseNoBugs' own when absent, none for `null` or
   * `'none'`, or the image at a URL, an app's own.
   */
  logo?: string | null;
  /** Present when the board is an overlay: draws the X. */
  onClose?: () => void;
  /** Present when it is a sheet: draws the next screen as one movement of it (see `phone.ts`). */
  turn?: Turn;
  /**
   * What opens first: the board, or the tiles that ask what to write. The
   * element starts every way on the tiles, the board one tap under them,
   * unless it says `start="board"`.
   */
  start?: 'board' | 'choose';
  /**
   * A screen to show and keep showing, for the demo only: the website's
   * configurator puts each part it is changing in view. "Feedback sent!" then
   * stays up instead of going back to the board.
   */
  screen?: View;
  /**
   * Which layout to draw: the standard one, or Nimiq Pay's own parts for
   * `theme="nimiq-pay"` (see Pay.tsx). What the board does is the same.
   */
  look?: Look;
  onPosted?: (post: { id: string; kind: PostKind }) => void;
}

export type View = 'board' | 'choose' | 'compose' | 'sent' | 'updates' | 'talk' | 'manage' | 'settings' | 'person';

/** Whatever is over the board, as one value so two can never be up at once. */
type Over =
  | { kind: 'delete'; post: Post }
  | { kind: 'shot'; post: Post }
  | { kind: 'filter' }
  /** Somebody not signed in tapped Send feedback or a vote: sign in first, then `then`, with the board as it reads to them now. */
  | { kind: 'signin'; why: 'feedback' | 'vote'; then: (board: BoardRead | null) => void }
  | { kind: 'logout' }
  /**
   * Their first post, asking for a name before it goes up. `answer` lets the
   * post go on: a name, null for none, undefined for not now; and in the
   * Nimiq Pay style, whether to post anonymously from now on.
   */
  | { kind: 'name'; answer: (name: string | null | undefined, anon?: boolean) => void }
  | null;

/**
 * The whole board: the list, writing one, the pages under it, and the sheets over it.
 *
 * **It owns its data and fetches it when it opens**, then again after anything
 * it did. A feedback board is a page people open now and then; polling it
 * would be traffic for nobody.
 *
 * Voting is optimistic and corrected from what the server answers, because a
 * tap that waits a round trip before the number moves reads as a tap that
 * missed. Posting is the opposite and waits (see {@link Compose}).
 */
export function App({
  client,
  t,
  locale,
  appName,
  suggestName,
  context,
  noise,
  kinds: offered,
  screenshots = 'board',
  readonly = false,
  names = true,
  logo,
  onClose,
  onPosted,
  start: asked = 'board',
  screen,
  look = 'standard',
  turn = (_, draw) => draw(),
}: AppProps) {
  // The tiles are the way to writing, which a read-only board does not have.
  // Nor does somebody not signed in where signing in is a step of its own
  // (outside Nimiq Pay): they read first, and sign in when they want to write.
  const start = readonly || (asked === 'choose' && !screen && !insideNimiqPay() && !client.address()) ? 'board' : asked;
  const [read, setRead] = useState<BoardRead | null>(null);
  const [failed, setFailed] = useState(false);
  const [view, drawView] = useState<View>(screen ?? start);
  /** The screen in view now, also to something that began on another one. */
  const inView = useRef(view);
  inView.current = view;
  /** On to another screen, or back to one. A keyboard goes with its field. */
  const setView = (next: View, way: Way = 1) => {
    if (inView.current === next) drawView(next);
    else turn('shut', () => drawNow(() => drawView(next)), way);
  };
  // The tiles as the first screen, until the board has been visited: then
  // they are a step on the way to writing, with a way back.
  const [first, setFirst] = useState(start === 'choose');
  // The writing screen was opened by a tap: the keyboard comes with it.
  const [typeNow, setTypeNow] = useState(false);
  const [writing, setWriting] = useState<PostKind>('bug');
  const [sort, setSort] = useState<BoardSort>('top');
  const [filter, setFilterNow] = useState<BoardFilter>(NO_FILTER);
  const [query, setQueryNow] = useState('');
  // The post whose conversation is open, on its own page.
  const [talking, setTalking] = useState<string | null>(null);
  // The post an owner is answering, on its own page.
  const [managing, setManaging] = useState<string | null>(null);
  // Whose posts are open, by their identicon, and the post's page that was opened from.
  const [person, setPerson] = useState<{ face: string; from?: { view: 'talk' | 'manage'; id: string } } | null>(null);
  // Whether the post's page open now came from that person's page: Back goes there.
  const [fromPerson, setFromPerson] = useState(false);
  const [page, setPage] = useState(1);
  const [over, setOver] = useState<Over>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [folded, setFolded] = useState(false);
  // Whether the last post landed on a board that approves first.
  const [waiting, setWaiting] = useState(false);
  // Posting anonymously, set once in Settings rather than on every post.
  const [anon, setAnonNow] = useState(() => readAnon(client.project));
  // How many updates this browser had seen, for the megaphone's dot.
  const [updatesSeen, setUpdatesSeen] = useState(() => readUpdatesSeen(client.project));
  // How many of the newest updates were new when the page last opened, for their New.
  const [updatesFresh, setUpdatesFresh] = useState(0);
  // The posts of yours whose "it is fixed" note you closed.
  const [seen, setSeen] = useState<string[]>(() => readSeen(client.project, 'fixed'));
  // The answers from the app you read or closed the note for, as `post@at`.
  const [heard, setHeard] = useState<string[]>(() => readSeen(client.project, 'answered'));
  const scroller = useRef<HTMLDivElement>(null);

  // Keyed on the words rather than the array, which the element hands over as
  // a fresh one on every render.
  const noiseKey = (noise ?? []).join('|');
  const likeThis = useMemo(() => createMatcher(noiseKey ? noiseKey.split('|') : []), [noiseKey]);

  // Whether a board has ever arrived, as a ref so `pull` does not go stale.
  // A refresh that fails after a good read keeps the board on screen; only a
  // first read that fails says the board is unreachable.
  const loaded = useRef(false);
  const pull = useCallback(async (): Promise<BoardRead | null> => {
    const res = await client.board();
    if (res.ok) {
      loaded.current = true;
      const board = readonly ? forReaders(res.data) : res.data;
      setRead(board);
      setFailed(false);
      return board;
    }
    if (!loaded.current) setFailed(true);
    return null;
  }, [client, readonly]);

  useEffect(() => {
    void pull();
  }, [pull]);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(id);
  }, [toast]);

  useEffect(() => {
    if (screen) drawView(screen);
  }, [screen]);

  useEffect(() => {
    if (view !== 'sent' || screen === 'sent') return;
    const id = setTimeout(() => {
      setFirst(false);
      setView('board', -1);
    }, TOAST_MS);
    return () => clearTimeout(id);
  }, [view, screen]);

  /**
   * The Send feedback button folds into a round + going down, so it covers
   * less of what you are reading, and gets its words back going up or once
   * you stop. Wanting it back is deliberate, so it answers sooner (8px) than
   * it folds (24px), and it never folds near the top. The rest timer outlives
   * the listener, which a fresh read of the board renews, so a rest that began
   * before it still ends with the words back.
   */
  const still = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(still.current), []);
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    let last = el.scrollTop;
    let travel = 0;
    const onScroll = () => {
      const y = el.scrollTop;
      const d = y - last;
      last = y;
      clearTimeout(still.current);
      if (y < 48) {
        travel = 0;
        setFolded(false);
        return;
      }
      travel = Math.sign(d) === Math.sign(travel) ? travel + d : d;
      if (travel > 24) setFolded(true);
      else if (travel < -8) setFolded(false);
      still.current = setTimeout(() => {
        travel = 0;
        setFolded(false);
      }, UNFOLD_MS);
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, [view, read]);

  const name = appName ?? read?.project.name ?? '';
  const rules = read?.project.rules;
  // The stricter of what this page asks and what the board allows, so the
  // button is never offered for something the server would refuse.
  const shots = strictest(screenshots, rules?.screenshots ?? 'board');
  const owner = !!read?.me?.owner;
  const posts = read?.posts ?? [];

  // What the project accepts, narrowed to what this page offers. A kind left
  // out is left out of the list as well, not only off the tiles.
  const kinds = (rules?.kinds ?? ['bug', 'idea']).filter((k) => !offered || offered.includes(k));
  const kindsKey = kinds.join(',');

  // A held writing screen writes a kind that is on offer.
  useEffect(() => {
    if (screen && kinds.length && !kinds.includes(writing)) setWriting(kinds[0]);
  }, [screen, kindsKey]);

  // A new search or filter starts at the first page, which is where its best
  // match is.
  const setFilter = (f: BoardFilter) => {
    setFilterNow(f);
    setPage(1);
  };
  const setQuery = (q: string) => {
    setQueryNow(q);
    setPage(1);
  };
  const on = filtersOn(filter);
  const searching = !!query.trim();

  // Only each person's newest review is on the board; the ones before it
  // stay on their page, and with Only my posts on, among your own.
  const here = useMemo(
    () =>
      posts.filter(
        (p) => (owner || !p.hidden) && kindsKey.split(',').includes(p.kind) && (!p.older || (filter.mine && p.mine)),
      ),
    [posts, owner, kindsKey, filter.mine],
  );
  /** Every post that passes the filter and the search, and where the search found it. */
  const found = useMemo(() => {
    const out = new Map<string, Found>();
    for (const p of here) {
      if (!matchesFilter(p, filter)) continue;
      const where = findIn(p, query);
      if (where) out.set(p.id, where);
    }
    return out;
  }, [here, filter, query]);
  const shown = useMemo(() => sortPosts(here.filter((p) => found.has(p.id)), sort), [here, found, sort]);
  /** How many posts a filter would leave, for the panel's button. */
  const countFor = (f: BoardFilter) => here.filter((p) => matchesFilter(p, f) && findIn(p, query)).length;
  // What an owner may narrow to. Waiting for approval only where it happens.
  const ownFilters: OwnFilter[] = owner
    ? ['waiting', 'hidden', ...(rules?.approve || posts.some((p) => p.pending) ? (['pending'] as const) : [])]
    : [];
  /** For an owner: bugs and ideas whose author answered and the app has not since. */
  const waitingCount = owner ? here.filter((p) => !p.hidden && waitingOnApp(p)).length : 0;

  /**
   * The average over the reviews on the board: each person's newest, hidden
   * ones left out for owners too.
   */
  const rating = useMemo(() => {
    const stars = posts
      .filter((p) => p.kind === 'review' && !p.hidden && !p.older && p.rating)
      .map((p) => p.rating as number);
    return stars.length ? { avg: stars.reduce((a, b) => a + b, 0) / stars.length, n: stars.length } : null;
  }, [posts]);
  /** Your own bugs that are fixed and ideas that are built, which you have not seen yet: a note each. */
  const fixed = useMemo(() => fixedNotes(posts, seen), [posts, seen]);
  /** You saw these: their note goes, or the next one under it comes up. */
  const sawFixed = (ids: string[]) => {
    const fresh = ids.filter((id) => !seen.includes(id));
    if (!fresh.length) return;
    const next = [...seen, ...fresh].slice(-SEEN_MAX);
    setSeen(next);
    writeSeen(client.project, 'fixed', next);
  };

  /**
   * One of your own posts the app said something under that you have not
   * read: the newest. A done one tells you with the "fixed" note instead.
   */
  const answered = useMemo(() => {
    const unread = posts
      .map((p) => ({ p, last: lastWord(p.thread) }))
      .filter(
        ({ p, last }) =>
          p.mine &&
          last?.from === 'app' &&
          (p.kind === 'review' || !isClosed(p.status)) &&
          !heard.includes(`${p.id}@${last.at}`),
      )
      .sort((a, b) => (b.last?.at ?? 0) - (a.last?.at ?? 0));
    return unread[0]?.p;
  }, [posts, heard]);
  /** You read what the app said under one of yours, by opening it or closing the note. */
  const hear = (post: Post) => {
    const last = lastWord(post.thread);
    if (!last || last.from !== 'app') return;
    const next = [...heard.filter((h) => !h.startsWith(`${post.id}@`)), `${post.id}@${last.at}`].slice(-SEEN_MAX);
    setHeard(next);
    writeSeen(client.project, 'answered', next);
  };
  const openTalk = (post: Post, viaPerson = false) => {
    hear(post);
    // Opening your own done post is seeing that it is done, whichever way you came.
    if (post.mine && post.status === 'done') sawFixed([post.id]);
    setTalking(post.id);
    setFromPerson(viaPerson);
    setView('talk');
  };

  /** An owner's way into a post: its page for answering it. */
  const openManage = (post: Post, viaPerson = false) => {
    setManaging(post.id);
    setFromPerson(viaPerson);
    setView('manage');
  };

  /**
   * Somebody's posts on this board, from their identicon or name. Only a post
   * with an identicon leads anywhere: an anonymous one is nobody to find.
   */
  const openPerson = (post: Post) => {
    if (!post.face) return;
    const onPost = view === 'talk' || view === 'manage';
    // Their face on a post you opened from their page: back to that page.
    if (onPost && fromPerson && person?.face === post.face) return setView('person', -1);
    const id = view === 'talk' ? talking : view === 'manage' ? managing : null;
    setPerson({ face: post.face, from: onPost && id ? { view: view as 'talk' | 'manage', id } : undefined });
    setView('person');
  };
  /** Back from a person's page: to the post it was opened from, or the board. */
  const personBack = () => {
    const from = person?.from;
    setFromPerson(false);
    if (from?.view === 'talk') {
      setTalking(from.id);
      setView('talk', -1);
    } else if (from?.view === 'manage') {
      setManaging(from.id);
      setView('manage', -1);
    } else toBoard();
  };
  /** Back from a post's own page: to the person's page it was opened from, or the board. */
  const postBack = () => (fromPerson && person ? setView('person', -1) : toBoard());
  /** A post's way to its author's page, where there is one to go to. */
  const toPerson = (post: Post) => (post.face ? () => openPerson(post) : undefined);

  // An owner always, to write the first one; anybody else once there is one.
  const hasUpdates = !!rules && (owner || (read?.updates ?? 0) > 0);
  // A dot on the megaphone while there is an update this browser has not seen.
  const updatesNew = !owner && (read?.updates ?? 0) > updatesSeen;
  const openUpdates = () => {
    const n = read?.updates ?? 0;
    setUpdatesFresh(freshCount(n, updatesSeen, owner));
    setUpdatesSeen(n);
    writeUpdatesSeen(client.project, n);
    setView('updates');
  };
  const signedIn = !!read?.me;
  // Outside Nimiq Pay, signing in is a step of its own: a wallet window.
  const signInFirst = !signedIn && !client.address() && !insideNimiqPay();

  const pages = Math.max(1, Math.ceil(shown.length / PER_PAGE));
  const at = Math.min(page, pages);
  const slice = shown.slice((at - 1) * PER_PAGE, at * PER_PAGE);

  const patch = (id: string, change: Partial<Post>) =>
    setRead((r) => (r ? { ...r, posts: r.posts.map((p) => (p.id === id ? { ...p, ...change } : p)) } : r));

  /** A refusal that is not about the post itself, said the same way everywhere. */
  const sayRefusal = (error: string) => {
    if (error === 'no_signer') setToast(t('board.needWallet', { app: name }));
    else if (error === 'origin_not_allowed') setToast(t('board.wrongSite', { site: location.origin }));
    else if (error !== 'declined') setToast(t(error === 'network' ? 'board.failedNetwork' : 'board.failed'));
  };

  /**
   * Whether something that got no answer is there all the same: the answer is
   * what got lost, then. `duplicate` says so itself, after trying again.
   */
  const arrived = async (error: string, there: (board: BoardRead) => boolean) => {
    if (error === 'duplicate') return true;
    if (error !== 'network') return false;
    const board = await Promise.race([pull(), new Promise<null>((r) => setTimeout(() => r(null), LOOK_MS))]);
    return !!board && there(board);
  };

  /**
   * `now` is the board as it reads right after signing in for this very vote.
   * It is handed in because this function still sees the board from before:
   * without it, it would ask to sign in all over again.
   */
  const vote = async (id: string, up: boolean, now?: BoardRead) => {
    const board = now ?? read;
    const before = board?.posts.find((p) => p.id === id);
    if (!before) return;
    if (signInFirst && !now) {
      setOver({
        kind: 'signin',
        why: 'vote',
        then: (fresh) => (fresh ? void vote(id, up, fresh) : setToast(t('board.failed'))),
      });
      return;
    }
    // Signing in showed that they had voted for it already, on an earlier visit.
    if (now && before.voted === up) return;
    const as = client.address();
    patch(id, { votes: Math.max(0, before.votes + (up ? 1 : -1)), voted: up });
    const res = await client.vote(id, up);
    if (res.ok) {
      patch(id, { votes: res.data.votes, voted: res.data.voted });
      // The first write is often the one that signed in, or signed in as
      // another account of the same wallet: pick up `me` with it.
      if (!board?.me || client.address() !== as) void pull();
    } else {
      patch(id, { votes: before.votes, voted: before.voted });
      sayRefusal(res.error);
    }
  };

  const send = async (draft: Draft): Promise<{ key: CopyKey | null; vars?: Record<string, string | number> } | null> => {
    let postAnon = !names || anon;
    // Once, on the first post of somebody with no name who is not posting
    // anonymously: how should others see you? Inside Nimiq Pay the wallet is
    // asked first, so a name chosen on another visit is known before asking.
    let chosen: string | undefined;
    if (!postAnon && !readAsked(client.project, client.address())) {
      let me = read?.me;
      if (!me && insideNimiqPay()) {
        const signed = await client.signIn();
        if (!signed.ok) return signed.error === 'declined' ? { key: null } : { key: 'board.needWallet', vars: { app: name } };
        const board = await pull();
        if (!board) return { key: 'board.failedNetwork' };
        me = board.me;
      }
      if (!me?.name) {
        const [answer, anonNow] = await new Promise<[string | null | undefined, boolean]>((resolve) =>
          setOver({ kind: 'name', answer: (n, a = false) => resolve([n, a]) }),
        );
        setOver(null);
        // Closed without an answer: back to the post, nothing sent.
        if (answer === undefined) return { key: null };
        writeAsked(client.project, client.address());
        chosen = answer ?? undefined;
        // Posting anonymously, chosen right there: this post, and from now on, as in Settings.
        if (anonNow) {
          setAnon(true);
          postAnon = true;
        }
      } else {
        writeAsked(client.project, client.address());
      }
    }
    // The same post sent again keeps its id, so it cannot land twice.
    const what = JSON.stringify([draft.kind, draft.text, draft.rating, !!draft.private, postAnon, draft.shot?.data.length]);
    const id = attemptId(client.project, what);
    // What the owner needs to reproduce a bug, and only on a bug: an idea does
    // not get better for knowing which build it was written on.
    const sentWith: PostContext | undefined =
      draft.kind === 'bug' ? { ...context, host: insideNimiqPay() ? 'nimiq-pay' : 'browser' } : undefined;

    const res = await client.post({
      id,
      kind: draft.kind,
      text: draft.text,
      anon: postAnon,
      context: sentWith,
      rating: draft.rating,
      shot: draft.shot
        ? { type: draft.shot.type, data: draft.shot.data, ...(draft.shot.board ? { board: true } : {}) }
        : undefined,
      ...(draft.private ? { private: true } : {}),
    });
    if (!res.ok && !(await arrived(res.error, (b) => b.posts.some((p) => p.id === id)))) {
      if (res.error === 'declined') return { key: null };
      if (res.error === 'no_signer') return { key: 'board.needWallet', vars: { app: name } };
      if (res.error === 'origin_not_allowed') return { key: 'board.wrongSite', vars: { site: location.origin } };
      // A server before 0.8.0, which took one review per wallet.
      if (res.error === 'reviewed') {
        void pull();
        return { key: 'board.reviewed', vars: { app: name } };
      }
      if (res.error === 'too_many') {
        void pull();
        return { key: 'board.failedFull', vars: { max: rules?.perDay ?? 5 } };
      }
      return { key: res.error === 'network' ? 'board.failedNetwork' : 'board.failed' };
    }
    landed(client.project, what);
    keepDraft(client.project, draft.kind, null);
    // Only now: setting a name is a write, and the post may have been the one
    // that signed in. A failure here costs a name on a card, never the post.
    if (chosen) await client.setName(chosen);

    setWaiting(res.ok ? !!res.data.pending : !!rules?.approve && !owner && !draft.private);
    // A private post is not on the board for anybody to cheer: back to your
    // own board, where it sits on top, marked Private, and a word that it went.
    if (draft.private) {
      setFirst(false);
      setView('board', -1);
      setToast(t('private.sent', { app: name }));
    } else {
      setView('sent');
    }
    setSort('new');
    setFilterNow(NO_FILTER);
    setQueryNow('');
    setPage(1);
    onPosted?.({ id, kind: draft.kind });
    await pull();
    return null;
  };

  /**
   * Sign in without doing anything else. Reading never asks the wallet, so
   * without this an owner would see no way to answer until their first vote,
   * and nobody would see how many posts they have left before writing one.
   */
  const signIn = async () => {
    const res = await client.signIn();
    if (!res.ok) return sayRefusal(res.error);
    await pull();
    // The wallet signed, but the board does not know this site: say so, or it
    // looks as if signing in did nothing.
    if (client.originRefused) sayRefusal('origin_not_allowed');
  };

  const remove = async (post: Post) => {
    setOver(null);
    setRead((r) => (r ? { ...r, posts: r.posts.filter((p) => p.id !== post.id) } : r));
    const res = await client.remove(post.id);
    if (!res.ok) sayRefusal(res.error);
    void pull();
  };

  const manage = async (post: Post, change: ManageChange) => {
    // Saved: back to the board, where the card shows what changed.
    setView('board', -1);
    const { message, ...rest } = change;
    patch(post.id, {
      status: rest.status,
      hidden: rest.hidden || undefined,
      fix: rest.status === 'done' && (rest.fix?.version || rest.fix?.link) ? rest.fix : undefined,
      ...(rest.shotOff !== undefined ? { shotFor: rest.shotOff ? 'off' : 'board' } : {}),
      ...(rest.approved ? { pending: undefined } : {}),
    });
    const res = await client.manage(post.id, rest);
    if (!res.ok) sayRefusal(res.error);
    else if (message) {
      const said = message.edit
        ? await client.editMessage(post.id, message.edit, { text: message.text })
        : await say(post, message.text);
      if (!said.ok) refusedInTalk(said.error);
    }
    void pull();
  };

  /**
   * The conversation moved on, or closed, between reading it and answering:
   * say so and show it as it is now, rather than an error about turns.
   */
  const refusedInTalk = (error: string) => {
    if (error === 'not_your_turn' || error === 'closed' || error === 'not_found' || error === 'no_post') {
      setToast(t('talk.moved'));
      void pull();
    } else {
      sayRefusal(error);
    }
  };
  /** A message under a post; sent again after a lost answer it is still the same one. */
  const say = async (post: Post, text: string) => {
    const what = `${post.id} ${text}`;
    const id = attemptId(client.project, what);
    const res = await client.say(post.id, { id, text });
    const there = (b: BoardRead) => !!b.posts.find((p) => p.id === post.id)?.thread?.some((m) => m.id === id);
    if (!res.ok && !(await arrived(res.error, there))) return res;
    landed(client.project, what);
    return { ok: true as const };
  };
  /** Each answers whether it landed, so the box keeps the words when it did not. */
  const sayUnder = async (post: Post, text: string) => {
    const res = await say(post, text);
    if (!res.ok) {
      refusedInTalk(res.error);
      return false;
    }
    await pull();
    return true;
  };
  const editUnder = async (post: Post, m: Message, text: string) => {
    const res = await client.editMessage(post.id, m.id, { text });
    if (!res.ok) {
      refusedInTalk(res.error);
      return false;
    }
    await pull();
    return true;
  };
  const unsayUnder = async (post: Post, m: Message) => {
    const res = await client.unsay(post.id, m.id);
    if (!res.ok) {
      refusedInTalk(res.error);
      return false;
    }
    await pull();
    return true;
  };
  /** An owner taking an author's message off the board, or back: at once, and the page follows the board. */
  const hideMessage = async (post: Post, m: Message, hidden: boolean) => {
    const res = await client.editMessage(post.id, m.id, { hidden });
    if (!res.ok) return refusedInTalk(res.error);
    await pull();
  };

  /** Seconding a lookalike instead of writing it again: the vote, and back to the board. */
  const meToo = (id: string) => {
    const p = posts.find((x) => x.id === id);
    if (p && !p.voted) void vote(id, true);
    keepDraft(client.project, writing, null);
    setFirst(false);
    setView('board', -1);
    setToast(t('board.meTooDone'));
  };

  /** An owner's new update. The posts it fixed change too, so the board is read again. */
  const publish = async (draft: UpdateDraft) => {
    const what = JSON.stringify(draft);
    const res = await client.postUpdate({ id: attemptId(client.project, what), ...draft });
    if (!res.ok && res.error !== 'duplicate') {
      sayRefusal(res.error);
      return false;
    }
    landed(client.project, what);
    await pull();
    return true;
  };

  /**
   * Writing a review after one of yours: only the newest counts. Said only
   * after one by the same kind of author as you post now: a named review is
   * replaced by a named one, an anonymous one by an anonymous one.
   */
  const postsAnon = !names || anon;
  const reviewNote = posts.some(
    (p) => p.mine && p.kind === 'review' && !p.older && !p.hidden && !p.pending && !p.face === postsAnon,
  )
    ? t('review.newest')
    : undefined;

  /**
   * Write one of this kind. Drawn within the tap, so the keyboard opens with
   * it, also on an iPhone. Not when a page's own script picks (`byHand`): a
   * demo playing by itself opens nobody's keyboard.
   */
  const writeOne = (kind: PostKind, byHand: boolean) =>
    turn(byHand ? 'open' : null, () =>
      drawNow(() => {
        setTypeNow(byHand);
        setWriting(kind);
        drawView('compose');
      }),
    );
  /** Back from writing to the tiles; the keyboard goes with the field. */
  const pickAnother = () => setView('choose', -1);

  /**
   * Send feedback: straight to writing when there is only one kind to write.
   * Outside Nimiq Pay, somebody not signed in signs in first, in a sheet that
   * says why, so nobody writes a whole post before learning it needs a wallet.
   */
  const write = (byHand: boolean, now = !signInFirst) => {
    if (!now) {
      setOver({ kind: 'signin', why: 'feedback', then: () => write(byHand, true) });
    } else if (kinds.length === 1) {
      writeOne(kinds[0], byHand);
    } else {
      setView('choose');
    }
  };

  /** Back to the board. From the tiles as the first screen it is a step further. */
  const toBoard = () => {
    setFirst(false);
    setView('board', view === 'choose' && first ? 1 : -1);
  };

  /** From the sign-in sheet: the wallet, then on to what was tapped. A "no" closes it and says nothing. */
  const signInThen = async (then: (board: BoardRead | null) => void) => {
    setOver(null);
    const res = await client.signIn();
    if (!res.ok) return sayRefusal(res.error);
    const board = await pull();
    if (client.originRefused) return sayRefusal('origin_not_allowed');
    then(board);
  };

  /** Posting anonymously, from Settings: remembered in this browser, sent with every post. */
  const setAnon = (on: boolean) => {
    setAnonNow(on);
    writeAnon(client.project, on);
  };
  /** A name from Settings. Answers whether it was saved, so "Saved" only shows when it was. */
  const saveName = async (value: string) => {
    const res = await client.setName(value);
    if (!res.ok) {
      sayRefusal(res.error);
      return false;
    }
    void pull();
    return true;
  };
  /** Log out, after the sheet asked: the proof goes, and the board reads as a stranger's again. */
  const logOut = async () => {
    setOver(null);
    client.signOut();
    forgetDrafts(client.project);
    setRead((r) => (r ? { ...r, me: undefined } : r));
    setView('board', -1);
    await pull();
  };
  // Inside Nimiq Pay the wallet is the app's: nothing to log out of there.
  const canLogOut = !insideNimiqPay();

  /** The sheets that can rise over any screen: signing in, logging out, a name. */
  const sheets = (
    <>
      {over?.kind === 'signin' &&
        (look === 'nimiq-pay' ? (
          <PaySignInSheet
            t={t}
            why={over.why}
            canSign={client.canSign}
            appName={name}
            faceUrl={client.faceUrl}
            onSignIn={() => void signInThen(over.then)}
            onClose={() => setOver(null)}
          />
        ) : (
          <SignInSheet
            t={t}
            why={over.why}
            canSign={client.canSign}
            appName={name}
            onSignIn={() => void signInThen(over.then)}
            onClose={() => setOver(null)}
          />
        ))}
      {over?.kind === 'logout' &&
        (look === 'nimiq-pay' ? (
          <PayLogOutSheet t={t} onConfirm={() => void logOut()} onClose={() => setOver(null)} />
        ) : (
          <LogOutSheet t={t} onConfirm={() => void logOut()} onClose={() => setOver(null)} />
        ))}
      {over?.kind === 'name' && look !== 'nimiq-pay' && (
        <NameSheet
          t={t}
          face={read?.me?.face}
          faceUrl={client.faceUrl}
          suggest={suggestName}
          onSave={(n) => over.answer(n)}
          onSkip={() => over.answer(null)}
          onClose={() => over.answer(undefined)}
        />
      )}
    </>
  );

  const pay = look === 'nimiq-pay';

  // The phone's back button: what Back on the screen does, one screen at a
  // time. The other sheets mind themselves (see `Sheet`).
  const pastTiles = kinds.length > 1;
  const byPerson = person?.from ? 2 : 1;
  const deep =
    view === 'compose'
      ? (pastTiles ? 1 : 0) + (pastTiles && first ? 0 : 1)
      : view === 'talk' || view === 'manage'
        ? 1 + (fromPerson && person ? byPerson : 0)
        : view === 'person'
          ? byPerson
          : view === 'board' || (view === 'choose' && first)
            ? 0
            : 1;
  useBackStep(() => {
    if (view === 'compose' && pastTiles) pickAnother();
    else if (view === 'talk' || view === 'manage') postBack();
    else if (view === 'person') personBack();
    else toBoard();
  }, deep);
  // The two Nimiq Pay draws in its own screen instead of in a sheet over it.
  useBackStep(
    () => (over?.kind === 'name' ? over.answer(undefined) : setOver(null)),
    pay && (over?.kind === 'name' || over?.kind === 'shot') ? 1 : 0,
  );

  if (view === 'sent' && !pay) {
    return (
      <div class="app">
        <Sent t={t} onBack={toBoard} waiting={waiting || (screen === 'sent' && !!rules?.approve)} appName={name} />
      </div>
    );
  }

  if (view === 'updates' && rules && pay) {
    return (
      <div class="app app--pay">
        <PayUpdates
          client={client}
          t={t}
          locale={locale}
          appName={name}
          owner={owner}
          posts={posts}
          none={!read?.updates}
          fresh={updatesFresh}
          onBack={toBoard}
          onClose={onClose}
          onPublish={publish}
          onFail={sayRefusal}
        />
        {toast && <div class="toast" role="status">{toast}</div>}
      </div>
    );
  }

  if (view === 'updates' && rules) {
    return (
      <div class="app">
        <Updates
          client={client}
          t={t}
          locale={locale}
          appName={name}
          owner={owner}
          posts={posts}
          fresh={updatesFresh}
          onBack={toBoard}
          onPublish={publish}
          onFail={sayRefusal}
        />
        {toast && <div class="toast" role="status">{toast}</div>}
      </div>
    );
  }

  const managed = view === 'manage' && owner ? posts.find((p) => p.id === managing) : undefined;
  if (managed && rules && pay) {
    return (
      <div class="app app--pay">
        <PayManage
          key={managed.id}
          t={t}
          post={managed}
          appName={name}
          locale={locale}
          replyMax={rules.replyMax}
          logo={logo}
          faceUrl={client.faceUrl}
          loadShot={async () => {
            const res = await client.shot(managed.id);
            return res.ok ? res.data : null;
          }}
          onVote={managed.private || managed.pending ? undefined : (up) => void vote(managed.id, up)}
          onSave={(change) => void manage(managed, change)}
          onHideMessage={(m, hidden) => void hideMessage(managed, m, hidden)}
          onPerson={toPerson(managed)}
          onBack={postBack}
          onClose={onClose}
        />
        {toast && <div class="toast" role="status">{toast}</div>}
      </div>
    );
  }
  if (managed && rules) {
    return (
      <div class="app">
        <Manage
          key={managed.id}
          t={t}
          post={managed}
          appName={name}
          locale={locale}
          replyMax={rules.replyMax}
          logo={logo}
          faceUrl={client.faceUrl}
          loadShot={async () => {
            const res = await client.shot(managed.id);
            return res.ok ? res.data : null;
          }}
          onSave={(change) => void manage(managed, change)}
          onHideMessage={(m, hidden) => void hideMessage(managed, m, hidden)}
          onPerson={toPerson(managed)}
          onBack={postBack}
        />
        {toast && <div class="toast" role="status">{toast}</div>}
      </div>
    );
  }

  const talkingTo = view === 'talk' ? posts.find((p) => p.id === talking) : undefined;
  if (talkingTo && rules && look === 'nimiq-pay') {
    return (
      <div class="app app--pay">
        <PayTalk
          keep={draftPlace(client.project, `talk.${talkingTo.id}`)}
          post={talkingTo}
          appName={name}
          t={t}
          locale={locale}
          replyMax={rules.replyMax}
          logo={logo}
          faceUrl={client.faceUrl}
          shotUrl={onBoard(talkingTo) ? client.shotUrl(talkingTo.id) : undefined}
          onPerson={toPerson(talkingTo)}
          onBack={postBack}
          onClose={onClose}
          onVote={readonly || talkingTo.private ? undefined : (up) => void vote(talkingTo.id, up)}
          onDelete={talkingTo.mine ? () => setOver({ kind: 'delete', post: talkingTo }) : undefined}
          onSay={(text) => sayUnder(talkingTo, text)}
          onEdit={(m, text) => editUnder(talkingTo, m, text)}
          onUnsay={(m) => unsayUnder(talkingTo, m)}
        />
        {toast && <div class="toast" role="status">{toast}</div>}
        {over?.kind === 'delete' && (
          <PayDeleteSheet
            t={t}
            onConfirm={() => {
              toBoard();
              void remove(over.post);
            }}
            onClose={() => setOver(null)}
          />
        )}
        {sheets}
      </div>
    );
  }
  if (talkingTo && rules) {
    return (
      <div class="app">
        <Talk
          keep={draftPlace(client.project, `talk.${talkingTo.id}`)}
          post={talkingTo}
          appName={name}
          t={t}
          locale={locale}
          replyMax={rules.replyMax}
          logo={logo}
          faceUrl={client.faceUrl}
          onPerson={toPerson(talkingTo)}
          onBack={postBack}
          onSay={(text) => sayUnder(talkingTo, text)}
          onEdit={(m, text) => editUnder(talkingTo, m, text)}
          onUnsay={(m) => unsayUnder(talkingTo, m)}
        />
        {toast && <div class="toast" role="status">{toast}</div>}
      </div>
    );
  }

  if (view === 'person' && person && rules) {
    const props = {
      t,
      locale,
      appName: name,
      face: person.face,
      posts,
      kinds,
      faceUrl: client.faceUrl,
      onBack: personBack,
      onOpen: (post: Post) => (owner ? openManage(post, true) : openTalk(post, true)),
      onVote: readonly ? undefined : (post: Post, up: boolean) => void vote(post.id, up),
    };
    return (
      <div class={pay ? 'app app--pay' : 'app'}>
        {pay ? <PayPerson {...props} onClose={onClose} /> : <Person {...props} owner={owner} />}
        {toast && <div class="toast" role="status">{toast}</div>}
        {sheets}
      </div>
    );
  }

  if (view === 'settings' && read?.me && pay) {
    return (
      <div class="app app--pay">
        <PaySettings
          t={t}
          me={read.me}
          faceUrl={client.faceUrl}
          names={names}
          anon={anon}
          canLogOut={canLogOut}
          onAnon={setAnon}
          onName={saveName}
          onLogOut={() => setOver({ kind: 'logout' })}
          onBack={toBoard}
          onClose={onClose}
        />
        {toast && <div class="toast" role="status">{toast}</div>}
        {sheets}
      </div>
    );
  }

  if (view === 'settings' && read?.me) {
    return (
      <div class="app">
        <Settings
          t={t}
          me={read.me}
          faceUrl={client.faceUrl}
          names={names}
          anon={anon}
          canLogOut={canLogOut}
          onAnon={setAnon}
          onName={saveName}
          onLogOut={() => setOver({ kind: 'logout' })}
          onBack={toBoard}
        />
        {toast && <div class="toast" role="status">{toast}</div>}
        {sheets}
      </div>
    );
  }

  if (view === 'choose' && (rules || first) && !pay) {
    return (
      <div class="app app--write">
        {first ? (
          // The first screen: nothing to go back to, only out.
          <header class="bar">
            <span />
            <h2 class="bar__title bar__title--choose">{t('board.chooseTitle')}</h2>
            {onClose ? (
              <button type="button" class="icon-btn" aria-label={t('board.close')} onClick={onClose}>
                <Icon.Close />
              </button>
            ) : (
              <span />
            )}
          </header>
        ) : (
          <header class="bar">
            <button type="button" class="icon-btn" aria-label={t('board.back')} onClick={toBoard}>
              <Icon.Back />
            </button>
            <h2 class="bar__title bar__title--choose">{t('board.chooseTitle')}</h2>
            <span />
          </header>
        )}
        <div class="scroll" style={{ paddingBottom: '24px' }}>
          {rules ? (
            <Choose
              t={t}
              kinds={kinds}
              appName={name}
              onPick={writeOne}
              onBoard={first ? toBoard : undefined}
            />
          ) : failed ? (
            <div class="empty">
              <p>{t('board.loadFailed')}</p>
              <button type="button" class="text-btn" onClick={() => void pull()}>
                {t('board.retry')}
              </button>
            </div>
          ) : (
            <div class="empty" aria-busy="true">
              <span class="spinner" style={{ display: 'inline-block' }} />
            </div>
          )}
        </div>
      </div>
    );
  }

  if (view === 'compose' && rules && !pay) {
    return (
      <div class="app app--write">
        <header class="bar">
          <button
            type="button"
            class="icon-btn"
            aria-label={t('board.back')}
            onClick={kinds.length > 1 ? pickAnother : () => setView('board', -1)}
          >
            <Icon.Back />
          </button>
          {/* What you are writing, by the name and the mark of the tile that was tapped. */}
          <h2 class="bar__title bar__title--write bar__brand">
            <span class={`badge__dot badge__dot--${writing}`}>{KIND[writing].icon()}</span>
            <span class="bar__name">{t(KIND[writing].tile)}</span>
          </h2>
          <span />
        </header>
        {/* Little under the send button: it sits at the foot, clear of a phone's bar. */}
        <div class="scroll" ref={scroller} style={{ paddingBottom: 'calc(12px + var(--_bottom))' }}>
          <Compose
            t={t}
            project={client.project}
            kind={writing}
            posts={posts}
            likeThis={likeThis}
            left={read?.me ? read.me.left : null}
            perDay={rules.perDay}
            textMax={rules.textMax}
            appName={name}
            screenshots={shots}
            onMeToo={meToo}
            onSend={send}
            reviewNote={reviewNote}
            typeNow={typeNow}
          />
        </div>
        {toast && <div class="toast" role="status">{toast}</div>}
        {sheets}
      </div>
    );
  }

  /** What is on, each with the filter without it. */
  const appliedChips: { label: string; off: BoardFilter }[] = [
    ...filter.kinds.map((k) => ({ label: filterLabel(t, { kind: k }), off: { ...filter, kinds: filter.kinds.filter((x) => x !== k) } })),
    ...filter.statuses.map((s) => ({
      label: filterLabel(t, { status: s, kinds: filter.kinds.length ? filter.kinds : kinds }),
      off: { ...filter, statuses: filter.statuses.filter((x) => x !== s) },
    })),
    ...filter.own.map((o) => ({ label: filterLabel(t, { own: o }), off: { ...filter, own: filter.own.filter((x) => x !== o) } })),
    ...(filter.mine ? [{ label: filterLabel(t, { mine: true }), off: { ...filter, mine: false } }] : []),
  ];

  /** What is on, each with its own x, so a short board always says why it is short. */
  const applied = (
    on > 0 && (
      <div class="applied">
        {appliedChips.map((chip) => (
          <button
            key={chip.label}
            type="button"
            class="applied__chip"
            aria-label={t('filter.remove', { label: chip.label })}
            onClick={() => setFilter(chip.off)}
          >
            <span>{chip.label}</span>
            <Icon.Close size={14} />
          </button>
        ))}
        <button type="button" class="link-btn" onClick={() => setFilter(NO_FILTER)}>
          {t('filter.clearAll')}
        </button>
      </div>
    )
  );

  /** The sheets over the board, in both layouts. */
  const boardSheets = (
    <>
      {over?.kind === 'delete' &&
        (look === 'nimiq-pay' ? (
          <PayDeleteSheet t={t} onConfirm={() => void remove(over.post)} onClose={() => setOver(null)} />
        ) : (
          <DeleteSheet t={t} onConfirm={() => void remove(over.post)} onClose={() => setOver(null)} />
        ))}
      {over?.kind === 'filter' &&
        rules &&
        (() => {
          const props = {
            t,
            kinds,
            owners: ownFilters,
            signedIn: !!read?.me,
            value: filter,
            sort,
            count: countFor,
            onApply: (f: BoardFilter, order: BoardSort) => {
              setOver(null);
              setFilter(f);
              setSort(order);
            },
            onClose: () => setOver(null),
          };
          return look === 'nimiq-pay' ? <PayFilterSheet {...props} /> : <FilterSheet {...props} />;
        })()}
      {sheets}
    </>
  );

  /** Sending feedback in the Nimiq Pay style: the writing and the calm "sent", over the board or on their own. */
  const payWrite = (page: boolean) =>
    rules && (
      <PayWriteSheet
        page={page}
        t={t}
        project={client.project}
        kind={writing}
        posts={posts}
        likeThis={likeThis}
        left={read?.me ? read.me.left : null}
        perDay={rules.perDay}
        textMax={rules.textMax}
        appName={name}
        locale={locale}
        screenshots={shots}
        onMeToo={meToo}
        onSend={send}
        reviewNote={reviewNote}
        typeNow={typeNow}
        onBack={kinds.length > 1 ? pickAnother : toBoard}
        onClose={page ? (onClose ?? toBoard) : toBoard}
        naming={over?.kind === 'name' ? over.answer : undefined}
        face={read?.me?.face}
        faceUrl={client.faceUrl}
        suggestName={suggestName}
      />
    );
  const paySent = (page: boolean) => (
    <PaySentSheet
      page={page}
      t={t}
      waiting={waiting || (screen === 'sent' && !!rules?.approve)}
      appName={name}
      onClose={toBoard}
    />
  );
  const toastLine = toast && (
    <div class="toast" role="status">
      {/* Sent privately: a tick, like Nimiq Pay's own "done" toasts. */}
      {pay && toast === t('private.sent', { app: name }) && <N.Check size={16} />}
      {toast}
    </div>
  );

  // Opened on the tiles: only the tiles, with the board one tap on, as in the
  // standard layout. Writing from there takes the sheet over, as high as it
  // is; the board is not behind it until it has been visited.
  if (pay && first && !screen && (view === 'choose' || view === 'compose' || view === 'sent')) {
    return (
      <div class="app app--pay app--write">
        {view === 'choose' ? (
          <PayChoose
            t={t}
            kinds={rules ? kinds : null}
            failed={failed}
            onRetry={() => void pull()}
            onPick={writeOne}
            onBoard={toBoard}
            onClose={onClose}
          />
        ) : view === 'compose' ? (
          payWrite(true)
        ) : (
          paySent(true)
        )}
        {toastLine}
        {sheets}
      </div>
    );
  }

  if (pay) {
    // A screenshot opens big inside the same sheet, with Back.
    if (over?.kind === 'shot') {
      return (
        <div class="app app--pay">
          <PayShot post={over.post} src={client.shotUrl(over.post.id)} t={t} onBack={() => setOver(null)} onClose={onClose} />
        </div>
      );
    }
    // A board with nothing on it yet, or out of reach, has nothing to search.
    const bare = failed || (!!read && here.length === 0);
    const narrowed = searching || on > 0;
    const reviewsInView = !!rating && kinds.includes('review');
    return (
      <div class="app app--pay">
        <PayHeader
          title={t('board.title')}
          // Signed out, Sign in sits on the left of the title, as an action.
          lead={
            read && !signedIn && !readonly && client.canSign ? (
              <button type="button" class="pay-head__lead" onClick={() => void signIn()}>
                {t('pay.signIn')}
              </button>
            ) : undefined
          }
          sub={
            <BoardLine
              appName={name}
              rating={reviewsInView ? rating : null}
              t={t}
              onReviews={kinds.length > 1 ? () => setFilter({ ...NO_FILTER, kinds: ['review'] }) : undefined}
            />
          }
          t={t}
          onClose={onClose}
        />
        {!bare && read && (
          <div class="pay-tools">
            <PaySearch query={query} onQuery={setQuery} on={on} onFilter={() => setOver({ kind: 'filter' })} t={t} />
            {on > 0 && <PayApplied chips={appliedChips} t={t} onFilter={setFilter} />}
            {searching && shown.length > 0 && (
              <p class="pay-count" role="status">
                {shown.length === 1 ? t('pay.countOne') : t('pay.count', { n: shown.length })}
              </p>
            )}
          </div>
        )}

        <div class="scroll pay-scroll" ref={scroller}>
          {/* While you search or filter, the notes step aside: the list is the answer. */}
          {!narrowed && fixed.map((note) => (
            <PayFixedNote
              key={note.kind}
              note={note}
              t={t}
              toUpdates={hasUpdates}
              onOpen={() => {
                if (note.posts.length > 1 && hasUpdates) {
                  sawFixed(note.posts.map((p) => p.id));
                  openUpdates();
                } else openTalk(note.newest);
              }}
            />
          ))}
          {!narrowed && answered && (
            <PayNotice
              title={t(answered.kind === 'idea' ? 'answered.idea' : answered.kind === 'review' ? 'answered.review' : 'answered.bug', {
                app: name,
              })}
              text={t('answered.see')}
              icon={<N.Replies size={18} />}
              onOpen={() => openTalk(answered)}
            />
          )}
          {!narrowed && waitingCount > 0 && (
            <PayNotice
              tone="warn"
              title={waitingCount === 1 ? t('pay.waitingOne') : t('pay.waitingMany', { n: waitingCount })}
              text={t('pay.waitingSub')}
              icon={<N.Replies size={18} />}
              onOpen={() => setFilter({ ...NO_FILTER, own: ['waiting'] })}
            />
          )}
          {failed ? (
            <PayEmpty
              tone="warn"
              icon={<N.Offline size={28} />}
              title={t('pay.failedTitle')}
              text={t('pay.failedText')}
              action={{ label: t('board.retry'), onClick: () => void pull() }}
            />
          ) : !read ? (
            <div class="empty" aria-busy="true">
              <span class="spinner" style={{ display: 'inline-block' }} />
            </div>
          ) : here.length === 0 ? (
            <PayEmpty
              icon={<Icon.Feedback size={28} />}
              title={t('pay.emptyTitle')}
              text={readonly ? t('board.emptyRead') : t('pay.emptyText', { app: name })}
            />
          ) : slice.length === 0 && (searching || on > 0) ? (
            <PayEmpty
              icon={<N.NothingFound size={28} />}
              title={t('filter.none')}
              text={t('pay.noneText')}
              action={{
                label: t('filter.clearAll'),
                onClick: () => {
                  setQuery('');
                  setFilter(NO_FILTER);
                },
              }}
            />
          ) : slice.length === 0 ? (
            <p class="empty">{t('board.emptyFiltered')}</p>
          ) : (
            <ul class="pay-list">
              {slice.map((post) => (
                <PayRow
                  key={post.id}
                  post={post}
                  t={t}
                  locale={locale}
                  // An owner answers on the manage page, which holds the conversation.
                  onOpen={owner ? () => openManage(post) : () => openTalk(post)}
                  onVote={readonly ? undefined : (up) => void vote(post.id, up)}
                  shotUrl={onBoard(post) ? client.shotUrl(post.id) : undefined}
                  onShot={() => setOver({ kind: 'shot', post })}
                  faceUrl={post.face ? client.faceUrl(post.face) : undefined}
                  onPerson={toPerson(post)}
                  fresh={owner && !post.hidden && waitingOnApp(post)}
                  query={query}
                />
              ))}
            </ul>
          )}

          {pages > 1 && (
            <nav class="pager">
              {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-current={n === at ? 'page' : undefined}
                  aria-label={t('board.page', { n })}
                  onClick={() => {
                    setPage(n);
                    scroller.current?.scrollTo({ top: 0 });
                  }}
                >
                  {n}
                </button>
              ))}
            </nav>
          )}
        </div>

        {!readonly && !failed && (
          <PayBar
            t={t}
            // Always there in this style: with none yet, the page says so.
            updates={!!rules}
            updatesNew={updatesNew}
            onUpdates={openUpdates}
            onSend={write}
            sendable={!!rules && kinds.length > 0}
            me={signedIn ? { face: read?.me?.face, src: read?.me?.face ? client.faceUrl(read.me.face) : undefined } : undefined}
            onMe={signedIn ? () => setView('settings') : read && client.canSign ? () => void signIn() : undefined}
          />
        )}

        {/* Sending feedback rises over the board: the tiles, the writing, then a calm "sent". */}
        {view === 'choose' && rules && (
          <PayChooseSheet
            t={t}
            kinds={kinds}
            onPick={writeOne}
            onClose={toBoard}
          />
        )}
        {view === 'compose' && payWrite(false)}
        {view === 'sent' && paySent(false)}

        {toastLine}
        {boardSheets}
      </div>
    );
  }

  return (
    <div class="app">
      <header class="bar">
        <div class="bar__side">
          {onClose && (
            <button type="button" class="icon-btn" aria-label={t('board.close')} onClick={onClose}>
              <Icon.Close />
            </button>
          )}
          {hasUpdates && (
            <button
              type="button"
              class="icon-btn bar__updates"
              aria-label={updatesNew ? `${t('updates.title')}: ${t('updates.new')}` : t('updates.title')}
              onClick={openUpdates}
            >
              <Icon.Updates />
              {updatesNew && <span class="dot" aria-hidden="true" />}
            </button>
          )}
        </div>
        <h2 class="bar__title bar__title--board bar__brand">
          {logo === undefined ? (
            <Icon.Logo />
          ) : logo && logo !== 'none' ? (
            <img class="bar__logo" src={logo} alt="" height={22} />
          ) : null}
          <span class="bar__name">{t('board.title')}</span>
        </h2>
        {readonly ? (
          <span />
        ) : signedIn ? (
          // Your identicon is the way to your settings: who you are here.
          <button type="button" class="icon-btn me-btn" aria-label={t('settings.open')} onClick={() => setView('settings')}>
            <Face code={read?.me?.face} src={read?.me?.face ? client.faceUrl(read.me.face) : undefined} size={26} />
          </button>
        ) : read && client.canSign ? (
          <button type="button" class="signin-btn" onClick={() => void signIn()}>
            {t('board.signInShort')}
          </button>
        ) : (
          <span />
        )}
      </header>

      {/* One row for finding something: the search, and the Filter button
          that opens everything else. What is on shows under it, each with
          its own x, so a short board always says why it is short. */}
      <div class="filters finder">
        <label class="search">
          <Icon.Search />
          <input
            class="search__input"
            type="search"
            value={query}
            placeholder={t('search.placeholder')}
            aria-label={t('search.placeholder')}
            onInput={(e) => setQuery((e.target as HTMLInputElement).value)}
          />
          {query && (
            <button type="button" class="search__clear" aria-label={t('search.clear')} onClick={() => setQuery('')}>
              <Icon.Close size={16} />
            </button>
          )}
        </label>
        <button
          type="button"
          class="filter-btn"
          aria-pressed={on > 0}
          aria-label={on > 0 ? `${t('filter.button')}: ${t('filter.on', { n: on })}` : t('filter.button')}
          onClick={() => setOver({ kind: 'filter' })}
        >
          <Icon.Sliders />
          <span>{t('filter.button')}</span>
          {on > 0 && <span class="filter-btn__n">{on}</span>}
        </button>
      </div>
      {applied}

      <div class="scroll" ref={scroller}>
        {/* Yours, and only yours: the bug you reported is fixed, the idea you
            had is built. Until you have seen it, whichever filter is on. One
            opens your post; several open Updates, where they all are, or
            your newest where there are no updates to open. */}
        {fixed.map((note) => (
          <FixedNote
            key={note.kind}
            note={note}
            t={t}
            onOpen={() => {
              if (note.posts.length > 1 && hasUpdates) {
                sawFixed(note.posts.map((p) => p.id));
                openUpdates();
              } else openTalk(note.newest);
            }}
          />
        ))}

        {/* Yours too: the app said something under one of your posts. Once,
            until you read it or close this. */}
        {answered && (
          <div class="news" role="status">
            <div class="news__text">
              <strong class="news__title">
                {t(answered.kind === 'idea' ? 'answered.idea' : answered.kind === 'review' ? 'answered.review' : 'answered.bug', {
                  app: name,
                })}
              </strong>
              <button type="button" class="link-btn news__link" onClick={() => openTalk(answered)}>
                {t('answered.see')}
              </button>
            </div>
            <button type="button" class="icon-btn news__close" aria-label={t('board.close')} onClick={() => hear(answered)}>
              <Icon.Close size={18} />
            </button>
          </div>
        )}

        {/* For owners: answers that wait for the app, and one tap to see only those. */}
        {waitingCount > 0 && !filter.own.includes('waiting') && (
          <div class="news news--owner" role="status">
            <strong class="news__title news__grow">
              {waitingCount === 1 ? t('owner.waitingOne') : t('owner.waitingMany', { n: waitingCount })}
            </strong>
            <button type="button" class="chip-btn" onClick={() => setFilter({ ...NO_FILTER, own: ['waiting'] })}>
              {t('owner.showThese')}
            </button>
          </div>
        )}

        {searching && read && (
          <p class="found-count">
            {shown.length === 1 ? t('search.countOne', { q: query.trim() }) : t('search.count', { n: shown.length, q: query.trim() })}
          </p>
        )}

        {/* What people think of the app, on top of the list it is drawn from.
            Only where reviews are in view, and only once there is one. */}
        {rating &&
          kinds.includes('review') &&
          (!filter.kinds.length || filter.kinds.includes('review')) &&
          !filter.statuses.length &&
          !filter.mine &&
          !filter.own.length &&
          !searching &&
          (() => {
            const inside = (
              <>
                <span class="rating__avg">{rating.avg.toFixed(1)}</span>
                <Stars n={rating.avg} t={t} size={18} />
                <span class="rating__n">
                  {rating.n === 1 ? t('board.ratingOne') : t('board.ratingMany', { n: rating.n })}
                </span>
              </>
            );
            // A tap shows the reviews themselves, until they are what is shown.
            return kinds.length > 1 && !filter.kinds.length ? (
              <button type="button" class="rating" onClick={() => setFilter({ ...NO_FILTER, kinds: ['review'] })}>
                {inside}
                <Icon.Forward size={18} />
              </button>
            ) : (
              <div class="rating">{inside}</div>
            );
          })()}
        {failed ? (
          <div class="empty">
            <p>{t('board.loadFailed')}</p>
            <button type="button" class="text-btn" onClick={() => void pull()}>
              {t('board.retry')}
            </button>
          </div>
        ) : !read ? (
          <div class="empty" aria-busy="true">
            <span class="spinner" style={{ display: 'inline-block' }} />
          </div>
        ) : slice.length === 0 && (searching || on > 0) ? (
          <div class="empty nothing">
            <strong class="nothing__title">{t('filter.none')}</strong>
            <p>{t('filter.noneNote')}</p>
            <button
              type="button"
              class="outline-btn"
              onClick={() => {
                setQuery('');
                setFilter(NO_FILTER);
              }}
            >
              {t('filter.clear')}
            </button>
          </div>
        ) : slice.length === 0 ? (
          <p class="empty">
            {t(posts.length > 0 ? 'board.emptyFiltered' : readonly ? 'board.emptyRead' : 'board.emptyTitle')}
          </p>
        ) : (
          <ul class="list">
            {slice.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                appName={name}
                t={t}
                locale={locale}
                onVote={readonly ? undefined : (up) => void vote(post.id, up)}
                onDelete={post.mine || owner ? () => setOver({ kind: 'delete', post }) : undefined}
                onManage={owner ? () => openManage(post) : undefined}
                // An owner answers on the manage page, which holds the conversation.
                onTalk={owner ? () => openManage(post) : () => openTalk(post)}
                shotUrl={onBoard(post) ? client.shotUrl(post.id) : undefined}
                faceUrl={post.face ? client.faceUrl(post.face) : undefined}
                onPerson={toPerson(post)}
                onShot={() => setOver({ kind: 'shot', post })}
                fresh={owner && !post.hidden && waitingOnApp(post)}
                query={query}
                found={(() => {
                  const where = found.get(post.id);
                  return where?.in === 'thread' ? where.message : undefined;
                })()}
              />
            ))}
          </ul>
        )}

        {pages > 1 && (
          <nav class="pager">
            {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
              <button
                key={n}
                type="button"
                aria-current={n === at ? 'page' : undefined}
                aria-label={t('board.page', { n })}
                onClick={() => {
                  setPage(n);
                  scroller.current?.scrollTo({ top: 0 });
                }}
              >
                {n}
              </button>
            ))}
          </nav>
        )}

      </div>

      {/* Floating at the foot of the list, bottom right: the one thing to do
          here that is not reading. It folds into a round + while you scroll
          down and unfolds going up or when you stop; the list has room at its
          end, so the last post scrolls clear of it. */}
      {!readonly && (
        <div class="foot">
          <button
            type="button"
            class={`send-fab${folded ? ' send-fab--folded' : ''}`}
            disabled={!rules || !kinds.length}
            onClick={(e) => write(e.isTrusted)}
          >
            <Icon.Plus size={20} />
            <span class="send-fab__label">{t('board.sendFeedback')}</span>
          </button>
        </div>
      )}

      {toast && <div class="toast" role="status">{toast}</div>}

      {over?.kind === 'shot' && (
        <ShotSheet t={t} src={client.shotUrl(over.post.id)} onClose={() => setOver(null)} />
      )}
      {boardSheets}
    </div>
  );
}

/** How many closed notes are remembered: plenty for anybody's own posts on one board. */
const SEEN_MAX = 200;

/**
 * The notes this browser closed, per board: posts whose "fixed" note went
 * (`fixed`), and answers from the app that were read (`answered`, as
 * `post@time`, so the next answer is news again). In `localStorage`,
 * because a note that came back on every visit would be nagging; only post
 * ids and times, nothing about anybody. Where storage throws (private mode,
 * a sandboxed frame) it is remembered for this visit only.
 */
function readSeen(project: string, what: 'fixed' | 'answered'): string[] {
  try {
    const raw = globalThis.localStorage?.getItem(`pleasenobugs.${what}.${project}`);
    const ids = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(ids) ? ids.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function writeSeen(project: string, what: 'fixed' | 'answered', ids: string[]) {
  try {
    globalThis.localStorage?.setItem(`pleasenobugs.${what}.${project}`, JSON.stringify(ids));
  } catch {
    // Remembered in memory for this visit, which is the best there is.
  }
}

/** The stricter of two screenshot settings: off, then owners, then the board. */
function strictest(a: Screenshots, b: Screenshots): Screenshots {
  const order: Screenshots[] = ['off', 'owners', 'board'];
  return order[Math.min(order.indexOf(a), order.indexOf(b))];
}
