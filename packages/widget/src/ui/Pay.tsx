/**
 * The Nimiq Pay style's own parts (`theme="nimiq-pay"`).
 *
 * The same board, the same steps and the same words as the standard layout,
 * drawn the way Nimiq Pay draws its own sheets: a centred header with the
 * app's rating in its quiet line, the search with Filter inside it, posts as
 * flat rows with a hairline between them, and a bar at the foot with Updates,
 * the one gradient button and your identicon. From the owner's Figma design
 * ("📱 Widget · Nimiq Pay"), part for part.
 *
 * Only what looks different lives here; what the board does stays in App.
 */
import { useState } from 'preact/hooks';
import { shownThread, type BoardSort, type Post, type PostKind, type PostStatus } from '@pleasenobugs/core';
import type { CopyKey, Translate } from '../i18n.js';
import { whenLabel } from '../when.js';
import { NO_FILTER, marks, type BoardFilter, type OwnFilter } from '../filter.js';
import { bareVersion, type FixedNote as Fixed } from '../fixed.js';
import { Face } from './Face.js';
import { Stars, statusLabel } from './PostCard.js';
import { FILTER_STATUSES, Sheet, filterLabel } from './Sheets.js';
import * as Icon from './icons.js';
import * as N from './nimiq-icons.js';
import { useVoteFeel } from './vote.js';

/**
 * A sheet's header, like Nimiq Pay's: the title in the middle, one quiet
 * line under it, the grey round close on the title's line, and Back on the
 * left of a page pushed inside the sheet.
 */
export function PayHeader({
  title,
  kind,
  write = false,
  sub,
  t,
  onClose,
  onBack,
  lead,
}: {
  title: string;
  /** The low title line that the tiles and writing share. */
  write?: boolean;
  /** On a post being written: the kind's mark before the title. */
  kind?: Post['kind'];
  sub?: preact.ComponentChildren;
  t: Translate;
  onClose?: () => void;
  onBack?: () => void;
  /** A word on the left of the title's line instead of Back, like Reset. */
  lead?: preact.ComponentChildren;
}) {
  return (
    <header class={`pay-head${write ? ' pay-head--write' : ''}`}>
      {lead}
      {onBack && (
        <button type="button" class="pay-head__back" aria-label={t('board.back')} onClick={onBack}>
          <N.Back size={24} />
        </button>
      )}
      <h2 class={`pay-head__title${kind ? ' pay-head__title--kind' : ''}`}>
        {kind && (
          <span class={`pay-tag__disc pay-tag__disc--${kind}`} aria-hidden="true">
            {KIND_TAG[kind].icon()}
          </span>
        )}
        {title}
      </h2>
      {sub && <p class="pay-head__sub">{sub}</p>}
      {onClose && <PayClose t={t} onClose={onClose} />}
    </header>
  );
}

/** The grey round close: a 24 px disc in a 44 px place to tap. */
export function PayClose({ t, onClose }: { t: Translate; onClose: () => void }) {
  return (
    <button type="button" class="pay-close" aria-label={t('board.close')} onClick={onClose}>
      <span class="pay-close__disc">
        <N.Close size={14} />
      </span>
    </button>
  );
}

/**
 * The board's quiet line: the app, its rating and how many reviews, which
 * show the reviews when tapped. Without a rating, what the board is for.
 */
export function BoardLine({
  appName,
  rating,
  t,
  onReviews,
}: {
  appName: string;
  rating: { avg: number; n: number } | null;
  t: Translate;
  onReviews?: () => void;
}) {
  if (!rating) return <>{appName ? t('pay.boardSub', { app: appName }) : t('pay.boardSubPlain')}</>;
  const reviews = rating.n === 1 ? t('board.ratingOne') : t('board.ratingMany', { n: rating.n });
  return (
    <span class="pay-line">
      <span class="pay-line__app">{appName}</span>
      <span aria-hidden="true">·</span>
      <span class="pay-line__rating" role="img" aria-label={t('board.stars', { n: Math.round(rating.avg * 2) / 2 })}>
        <span class="pay-star">
          <N.Star size={16} />
        </span>
        <span class="pay-num">{rating.avg.toFixed(1)}</span>
      </span>
      <span aria-hidden="true">·</span>
      {onReviews ? (
        <button type="button" class="pay-line__reviews" onClick={onReviews}>
          {reviews}
        </button>
      ) : (
        <span>{reviews}</span>
      )}
    </span>
  );
}

/** The search, with the Filter button inside it: one control instead of two. */
export function PaySearch({
  query,
  onQuery,
  on,
  onFilter,
  t,
}: {
  query: string;
  onQuery: (q: string) => void;
  /** How many filters are on: the button turns blue with any. */
  on: number;
  onFilter: () => void;
  t: Translate;
}) {
  return (
    <div class="pay-search">
      <N.Search size={18} />
      <input
        class="pay-search__input"
        type="search"
        value={query}
        placeholder={t('pay.search')}
        aria-label={t('pay.search')}
        onInput={(e) => onQuery((e.target as HTMLInputElement).value)}
      />
      {query && (
        <button type="button" class="pay-search__clear" aria-label={t('search.clear')} onClick={() => onQuery('')}>
          <span class="pay-search__clear-disc">
            <N.Close size={8} />
          </span>
        </button>
      )}
      <button
        type="button"
        class="pay-search__filter"
        aria-pressed={on > 0}
        aria-label={on > 0 ? `${t('filter.button')}: ${t('filter.on', { n: on })}` : t('filter.button')}
        onClick={onFilter}
      >
        <N.Filter size={18} />
      </button>
    </div>
  );
}

/** What is on, under the search: a light blue chip with an x for each, and Clear all. */
export function PayApplied({
  chips,
  t,
  onFilter,
}: {
  /** Each filter that is on, and the filter without it. */
  chips: { label: string; off: BoardFilter }[];
  t: Translate;
  onFilter: (f: BoardFilter) => void;
}) {
  return (
    <div class="pay-applied">
      {chips.map((chip) => (
        <button
          key={chip.label}
          type="button"
          class="pay-chip pay-chip--applied"
          aria-label={t('filter.remove', { label: chip.label })}
          onClick={() => onFilter(chip.off)}
        >
          <span>{chip.label}</span>
          <N.Close size={10} />
        </button>
      ))}
      <button type="button" class="pay-link" onClick={() => onFilter(NO_FILTER)}>
        {t('filter.clearAll')}
      </button>
    </div>
  );
}

/**
 * The filter sheet, like Nimiq Pay's own: Reset on the left of the title,
 * the order as a pill toggle, kind and status as chips that each say how many
 * posts they hold (none: greyed out), and one gradient button that says how
 * many posts the choice leaves. Choices land together with that button, as in
 * the standard sheet. Owners get their own group, and somebody signed in
 * "Only my posts".
 */
export function PayFilterSheet({
  t,
  kinds,
  owners,
  signedIn,
  value,
  sort: sortNow,
  count,
  onApply,
  onClose,
}: {
  t: Translate;
  /** The kinds on this board. */
  kinds: PostKind[];
  /** What an owner may narrow to, or nothing for anybody else. */
  owners: OwnFilter[];
  signedIn: boolean;
  value: BoardFilter;
  /** The board's order now. */
  sort: BoardSort;
  /** How many posts a filter leaves. */
  count: (f: BoardFilter) => number;
  onApply: (f: BoardFilter, sort: BoardSort) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<BoardFilter>(value);
  const [sort, setSort] = useState<BoardSort>(sortNow);
  const n = count(draft);
  const toggle = <K extends 'kinds' | 'statuses' | 'own'>(key: K, item: BoardFilter[K][number]) =>
    setDraft((d) => {
      const list = d[key] as (typeof item)[];
      return { ...d, [key]: list.includes(item) ? list.filter((x) => x !== item) : [...list, item] };
    });

  /** A chip, its count on its own (not after the other groups), off when it holds nothing. */
  const chip = (key: string, on: boolean, label: string, alone: BoardFilter, onClick: () => void) => {
    const held = count(alone);
    return (
      <button key={key} type="button" class="pay-chip" aria-pressed={on} disabled={!on && held === 0} onClick={onClick}>
        <span>{label}</span>
        <span class="pay-chip__n">{held}</span>
      </button>
    );
  };
  const group = (title: string, chips: preact.JSX.Element[]) => (
    <div class="pay-filter__group" role="group" aria-label={title}>
      <span class="pay-filter__label">{title}</span>
      <div class="pay-filter__chips">{chips}</div>
    </div>
  );

  return (
    <Sheet label={t('filter.title')} onClose={onClose} pay>
      <PayHeader
        title={t('filter.title')}
        sub={t('pay.filterSub')}
        t={t}
        onClose={onClose}
        lead={
          <button
            type="button"
            class="pay-head__lead"
            onClick={() => {
              setDraft(NO_FILTER);
              setSort('top');
            }}
          >
            {t('filter.reset')}
          </button>
        }
      />
      <div class="pay-filter">
        <div class="pay-filter__group">
          <span class="pay-filter__label" id="pnb-pay-sort">
            {t('filter.sort')}
          </span>
          <div class="pay-seg" role="radiogroup" aria-labelledby="pnb-pay-sort">
            {(['top', 'new'] as const).map((s) => (
              <button key={s} type="button" role="radio" class="pay-seg__opt" aria-checked={sort === s} onClick={() => setSort(s)}>
                {t(s === 'top' ? 'board.top' : 'board.newest')}
              </button>
            ))}
          </div>
        </div>

        {kinds.length > 1 &&
          group(
            t('filter.kind'),
            kinds.map((k) =>
              chip(k, draft.kinds.includes(k), filterLabel(t, { kind: k }), { ...NO_FILTER, kinds: [k] }, () => toggle('kinds', k)),
            ),
          )}
        {group(
          t('filter.status'),
          FILTER_STATUSES.map((s) =>
            chip(
              s,
              draft.statuses.includes(s),
              filterLabel(t, { status: s, kinds: draft.kinds.length ? draft.kinds : kinds }),
              { ...NO_FILTER, statuses: [s] },
              () => toggle('statuses', s),
            ),
          ),
        )}
        {owners.length > 0 &&
          group(
            t('filter.own'),
            owners.map((o) =>
              chip(o, draft.own.includes(o), filterLabel(t, { own: o }), { ...NO_FILTER, own: [o] }, () => toggle('own', o)),
            ),
          )}
        {signedIn &&
          group(t('pay.filterYours'), [
            chip('mine', draft.mine, t('filter.mine'), { ...NO_FILTER, mine: true }, () =>
              setDraft((d) => ({ ...d, mine: !d.mine })),
            ),
          ])}

        <button type="button" class="pay-button pay-button--big" onClick={() => onApply(draft, sort)}>
          {n === 1 ? t('filter.showOne') : t('filter.show', { n })}
        </button>
      </div>
    </Sheet>
  );
}

/**
 * Four identicons for the sign-in sheet: twelve digits each, as a post's
 * `face` carries them, but nobody's: no wallet stands behind them, so the
 * sheet shows what signing in looks like without showing anybody.
 */
const SIGN_IN_FACES = ['209184736251', '113572946830', '271839405162', '357260184937'];

/**
 * Sign in first, as a Nimiq Pay modal: the title says why (to post, or to
 * vote), overlapping identicons like Nimiq Pay's account picker with "No
 * email, no password" under them, one gradient button, and "What is a Nimiq
 * wallet?", which answers right here. Without a wallet to ask, it only says so.
 */
export function PaySignInSheet({
  t,
  why,
  canSign,
  appName,
  faceUrl,
  onSignIn,
  onClose,
}: {
  t: Translate;
  why: 'feedback' | 'vote';
  /** Whether there is a wallet to ask at all. */
  canSign: boolean;
  appName: string;
  /** Where the server draws an identicon. */
  faceUrl: (code: string) => string;
  onSignIn: () => void;
  onClose: () => void;
}) {
  const [more, setMore] = useState(false);
  const title = t(why === 'vote' ? 'board.signInVote' : 'pay.signInPost');
  return (
    <Sheet label={title} onClose={onClose} pay>
      <PayHeader
        title={title}
        sub={canSign ? t('pay.signInSub') : t('board.needWallet', { app: appName })}
        t={t}
        onClose={onClose}
      />
      <div class="pay-signin">
        <div class="pay-signin__wallet">
          <span class="pay-signin__faces" aria-hidden="true">
            {SIGN_IN_FACES.map((code) => (
              <Face key={code} code={code} src={faceUrl(code) || undefined} size={48} />
            ))}
          </span>
          <p class="pay-signin__note">
            {t('pay.walletSigns')}
            <br />
            {t('pay.noPassword')}
          </p>
        </div>
        <div class="pay-actions">
          {canSign && (
            <button type="button" class="pay-button pay-button--big" onClick={onSignIn}>
              {t('board.signInButton')}
            </button>
          )}
          <button type="button" class="pay-button--text" aria-expanded={more} onClick={() => setMore((m) => !m)}>
            {t('pay.whatWallet')}
          </button>
          {more && <p class="pay-signin__more">{t('pay.whatWalletText')}</p>}
        </div>
      </div>
    </Sheet>
  );
}

/**
 * A note on top of the board, like Nimiq Pay's notification card: white,
 * lifted, a tinted glyph, a blue title and a quiet line. The whole card is
 * the button.
 */
export function PayNotice({
  title,
  text,
  icon,
  tone = 'accent',
  onOpen,
}: {
  title: string;
  text?: string;
  icon: preact.JSX.Element;
  tone?: 'accent' | 'done' | 'idea' | 'warn';
  onOpen: () => void;
}) {
  return (
    <button type="button" class={`pay-notice pay-notice--${tone}`} onClick={onOpen}>
      <span class="pay-notice__icon">{icon}</span>
      <span class="pay-notice__text">
        <strong class="pay-notice__title">{title}</strong>
        {text && <span class="pay-notice__sub">{text}</span>}
      </span>
      <N.ChevronRight size={20} />
    </button>
  );
}

/**
 * "Your bug is fixed in 1.4.2" over the board, for whoever reported it: the
 * notice card in the blue of Fixed, or for an idea in its own green with its
 * sprout. Under the title the post itself, so it is clear which one. With
 * several, the newest lies on top and the others peek out under it, and the
 * tap goes to Updates, where they are all explained. It goes away once seen.
 */
export function PayFixedNote({
  note,
  t,
  toUpdates,
  onOpen,
}: {
  note: Fixed;
  t: Translate;
  /** Whether a tap on several goes to Updates; without updates it opens the newest. */
  toUpdates: boolean;
  onOpen: () => void;
}) {
  const { kind, newest, posts } = note;
  const n = posts.length;
  const idea = kind === 'idea';
  const version = newest.fix?.version ? bareVersion(newest.fix.version) : '';
  const title =
    n > 1
      ? t(idea ? 'pay.fixedIdeas' : 'pay.fixedBugs', { n })
      : version
        ? t(idea ? 'pay.fixedIdea' : 'pay.fixedBug', { version })
        : t(idea ? 'news.idea' : 'news.bug');
  const under = Math.min(n - 1, 2);
  return (
    <div class="pay-stack" data-under={under} role="status">
      {/* The ones under the newest, one edge each, two at most: the lowest first, so it lies under. */}
      {under > 1 && <span class="pay-stack__peek pay-stack__peek--2" aria-hidden="true" />}
      {under > 0 && <span class="pay-stack__peek" aria-hidden="true" />}
      <PayNotice
        tone={idea ? 'idea' : 'done'}
        title={title}
        text={n > 1 && toUpdates ? t('pay.fixedSee') : newest.text}
        icon={idea ? <Icon.Idea size={18} /> : <N.Check size={18} />}
        onOpen={onOpen}
      />
    </div>
  );
}

/** What each status is called and drawn with on a row. `open` has none: nothing happened yet. */
export const STATUS: Partial<Record<PostStatus, { icon: () => preact.JSX.Element; label: CopyKey }>> = {
  planned: { icon: () => <N.Planned size={13} />, label: 'board.statusPlanned' },
  done: { icon: () => <N.Check size={13} />, label: 'board.statusDone' },
  declined: { icon: () => <N.NotDoing size={13} />, label: 'board.statusDeclined' },
};

export const KIND_TAG = {
  bug: { icon: () => <Icon.Bug size={10} />, label: 'board.kindBug' },
  idea: { icon: () => <Icon.Idea size={10} />, label: 'board.kindIdea' },
  review: { icon: () => <N.Star size={13} />, label: 'board.kindReview' },
} as const satisfies Record<Post['kind'], { icon: () => preact.JSX.Element; label: CopyKey }>;

/**
 * Kind or status in one look: a coloured 16 px disc with a white glyph, and
 * the word in grey, so colour never stands alone.
 */
export function PayTag({ tone, icon, label }: { tone: string; icon: () => preact.JSX.Element; label: string }) {
  return (
    <span class="pay-tag">
      <span class={`pay-tag__disc pay-tag__disc--${tone}`}>{icon()}</span>
      <span class="pay-tag__word">{label}</span>
    </span>
  );
}

/** "2h ago", or a date once it is older. */
export function longWhen(ts: number, locale: string, t: Translate): string {
  const when = whenLabel(ts, locale);
  return 'date' in when ? when.date : t(when.key, when.vars);
}

/**
 * How long ago, short, as a row says it: "now", "5m", "3h", "2d", then the
 * date.
 */
export function shortWhen(ts: number, locale: string, t: Translate): string {
  const when = whenLabel(ts, locale);
  if ('date' in when) return when.date;
  const short = { 'time.now': 'time.short.now', 'time.min': 'time.short.min', 'time.hour': 'time.short.hour', 'time.day': 'time.short.day' } as const;
  return t(short[when.key as keyof typeof short] ?? when.key, when.vars);
}

/**
 * One post as a flat Nimiq Pay row: who wrote it, the text (two lines at
 * most), one quiet line with kind, status, time and replies, and the vote on
 * the right. The text opens the post: its whole text and its conversation,
 * or for an owner the page where they answer it.
 */
export function PayRow({
  post,
  t,
  locale,
  onOpen,
  onVote,
  shotUrl,
  onShot,
  faceUrl,
  fresh,
  query = '',
  onPerson,
}: {
  post: Post;
  t: Translate;
  locale: string;
  /** Absent on the post's own page: the text is no button there, and shows whole. */
  onOpen?: () => void;
  /**
   * Opens its author's page, from their identicon: everything they wrote on
   * this board. Absent on an anonymous post, and on that page itself.
   */
  onPerson?: () => void;
  /** Absent on a read-only board: the count shows, with nothing to tap. */
  onVote?: (up: boolean) => void;
  shotUrl?: string;
  onShot?: () => void;
  faceUrl?: string;
  /** For an owner: its author answered, and the app has not since. */
  fresh?: boolean;
  query?: string;
}) {
  const [broken, setBroken] = useState(false);
  const kind = KIND_TAG[post.kind];
  const status = STATUS[post.status];
  const talk = shownThread(post.thread).length;
  const Open = onOpen ? 'button' : 'div';
  return (
    <li class={`pay-row${post.hidden || post.pending ? ' pay-row--off' : ''}${onOpen ? '' : ' pay-row--page'}`}>
      {onPerson && post.face ? (
        <button
          type="button"
          class="pay-row__who"
          aria-label={t('person.open', { who: post.who ?? post.short ?? '' })}
          onClick={onPerson}
        >
          <Face code={post.face} src={faceUrl} size={40} />
        </button>
      ) : (
        <span class="pay-row__who" onClick={onOpen}>
          {post.face ? <Face code={post.face} src={faceUrl} size={40} /> : <AnonFace />}
        </span>
      )}
      <div class="pay-row__body">
        <Open {...(onOpen ? { type: 'button' as const, onClick: onOpen } : {})} class="pay-row__open">
          <span class="pay-row__text">
            <Marked text={post.text} query={query} />
          </span>
          <span class="pay-row__meta">
            <PayTag tone={post.kind} icon={kind.icon} label={t(kind.label)} />
            {post.rating !== undefined && <Stars n={post.rating} t={t} size={13} />}
            {status && (
              <>
                <Dot />
                <PayTag tone={post.status} icon={status.icon} label={t(statusLabel(post, status.label))} />
              </>
            )}
            {post.private && (
              <>
                <Dot />
                <PayTag tone="private" icon={() => <N.Lock size={13} />} label={t('private.badge')} />
              </>
            )}
            {fresh && (
              <>
                <Dot />
                <PayTag tone="waits" icon={() => <N.Replies size={13} />} label={t('pay.waits')} />
              </>
            )}
            {post.hidden && (
              <>
                <Dot />
                <span>{t('board.hidden')}</span>
              </>
            )}
            {post.pending && (
              <>
                <Dot />
                <span>{t('board.waiting')}</span>
              </>
            )}
            <Dot />
            {/* A review its author wrote a newer one after: "Older · 3 Oct". */}
            {post.older && (
              <>
                <span>{t('board.older')}</span>
                <Dot />
              </>
            )}
            <span>{shortWhen(post.at, locale, t)}</span>
            {talk > 0 && (
              <>
                <Dot />
                <span class="pay-row__talk" role="img" aria-label={t('talk.count', { n: talk })}>
                  <N.Replies size={14} />
                  <span class="pay-num pay-num--small">{talk}</span>
                </span>
              </>
            )}
          </span>
        </Open>
        {shotUrl && !broken && (
          <button type="button" class="pay-row__shot" aria-label={t('board.shotOpen')} onClick={onShot}>
            <img src={shotUrl} alt={t('board.shot')} loading="lazy" onError={() => setBroken(true)} />
          </button>
        )}
      </div>
      {post.private ? null : onVote ? (
        <PayVote post={post} onVote={onVote} t={t} />
      ) : (
        <span class="pay-vote pay-vote--count" role="img" aria-label={t('board.votes', { n: post.votes })}>
          <N.Vote size={14} />
          <span class="pay-num">{post.votes}</span>
        </span>
      )}
    </li>
  );
}

/** The vote on a row: the arrow over the count, light blue once given. */
function PayVote({ post, onVote, t }: { post: Post; onVote: (up: boolean) => void; t: Translate }) {
  const feel = useVoteFeel(!!post.voted);
  return (
    <button
      ref={feel.button}
      {...feel.press}
      type="button"
      class="pay-vote"
      aria-label={t(post.kind === 'review' ? 'board.helpful' : 'board.upvote')}
      aria-pressed={post.voted}
      onClick={() => {
        feel.tapped();
        onVote(!post.voted);
      }}
    >
      <N.Vote size={14} />
      <span class="pay-num">{post.votes}</span>
    </button>
  );
}

const Dot = () => (
  <span class="pay-row__dot" aria-hidden="true">
    ·
  </span>
);

/**
 * Somebody without an identicon on the board (posting anonymously): a grey
 * hexagon in an identicon's own orientation, with a question mark.
 */
export function AnonFace({ size = 40 }: { size?: number }) {
  return (
    <span class="pay-anon" style={{ width: `${size}px`, height: `${size}px` }} aria-hidden="true">
      <svg viewBox="0 0 160 160" width={size} height={size}>
        <path d={HEXAGON} />
      </svg>
      <span class="pay-anon__mark" style={size > 40 ? { fontSize: `${Math.round(size * 0.36)}px` } : undefined}>
        ?
      </span>
    </span>
  );
}

/** The identicons' hexagon, the same one Face draws its stand-in with. */
const HEXAGON =
  'M125.8 16.67l31.77 55.01c2.86 4.95 2.86 11.05 0 16L125.8 142.7c-2.85 4.95-8.14 8-13.85 8H48.42c-5.72 0-11-3.05-13.85-8L2.8 87.69c-2.85-4.95-2.85-11.05 0-16L34.57 16.67c2.86-4.95 8.14-8 13.85-8h63.53c5.72 0 11 3.05 13.85 8z';

/**
 * The bar at the board's foot, like Nimiq Pay's home footer: Updates, with a
 * red dot while there is one you have not seen; Send feedback, the one
 * gradient on the screen; and you, which opens your settings, or the grey
 * hexagon that signs you in.
 */
export function PayBar({
  t,
  updates,
  updatesNew,
  onUpdates,
  onSend,
  sendable,
  me,
  onMe,
}: {
  t: Translate;
  /** Whether there is an Updates page to open. */
  updates: boolean;
  updatesNew: boolean;
  onUpdates: () => void;
  onSend: (byHand: boolean) => void;
  sendable: boolean;
  /** Who is signed in: their identicon. Absent when nobody is. */
  me?: { face?: string; src?: string };
  /** Your settings, or signing in. Absent where there is neither (read-only). */
  onMe?: () => void;
}) {
  return (
    <div class="pay-bar">
      {updates ? (
        <button
          type="button"
          class="pay-bar__updates"
          aria-label={updatesNew ? `${t('updates.title')}: ${t('updates.new')}` : t('updates.title')}
          onClick={onUpdates}
        >
          <N.Updates size={18} />
          {updatesNew && <span class="pay-bar__dot" aria-hidden="true" />}
        </button>
      ) : (
        <span class="pay-bar__space" />
      )}
      <button type="button" class="pay-button" disabled={!sendable} onClick={(e) => onSend(e.isTrusted)}>
        {t('board.sendFeedback')}
      </button>
      {onMe ? (
        <button
          type="button"
          class="pay-bar__me"
          aria-label={me ? t('settings.open') : t('pay.signIn')}
          onClick={onMe}
        >
          {me ? <Face code={me.face} src={me.src} size={40} /> : <AnonFace size={40} />}
        </button>
      ) : (
        <span class="pay-bar__space" />
      )}
    </div>
  );
}

/**
 * A calm note in place of the list: nothing on the board yet, or the board
 * out of reach. An error is orange, Nimiq Pay's warning, never red: nothing
 * is wrong with what the reader did.
 */
export function PayEmpty({
  tone = 'calm',
  icon,
  title,
  text,
  action,
}: {
  tone?: 'calm' | 'warn';
  icon: preact.JSX.Element;
  title: string;
  text: string;
  action?: { label: string; onClick: () => void };
}) {
  return (
    <div class={`pay-empty pay-empty--${tone}`}>
      <span class="pay-empty__icon">{icon}</span>
      <strong class="pay-empty__title">{title}</strong>
      <p class="pay-empty__text">{text}</p>
      {action && (
        <button type="button" class="pay-pill" onClick={action.onClick}>
          {action.label}
        </button>
      )}
    </div>
  );
}

/**
 * A screenshot opened big, inside the same sheet with Back, rather than a
 * second sheet on top.
 */
export function PayShot({
  post,
  src,
  t,
  onBack,
  onClose,
}: {
  post: Post;
  src: string;
  t: Translate;
  onBack: () => void;
  onClose?: () => void;
}) {
  return (
    <>
      <PayHeader title={t('board.shot')} sub={post.text} t={t} onBack={onBack} onClose={onClose} />
      <div class="scroll pay-shot">
        <img class="pay-shot__img" src={src} alt={t('board.shot')} />
      </div>
    </>
  );
}

/** A text with what was searched for marked in it. */
function Marked({ text, query }: { text: string; query: string }) {
  if (!query.trim()) return <>{text}</>;
  return (
    <>
      {marks(text, query).map((part, i) => (part.hit ? <mark key={i}>{part.text}</mark> : part.text))}
    </>
  );
}
