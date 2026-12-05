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
import { shownThread, type Post, type PostStatus } from '@pleasenobugs/core';
import type { CopyKey, Translate } from '../i18n.js';
import { whenLabel } from '../when.js';
import { marks } from '../filter.js';
import { Face } from './Face.js';
import { Stars, statusLabel } from './PostCard.js';
import * as Icon from './icons.js';
import * as N from './nimiq-icons.js';

/**
 * A sheet's header, like Nimiq Pay's: the title in the middle, one quiet
 * line under it, the grey round close on the title's line, and Back on the
 * left of a page pushed inside the sheet.
 */
export function PayHeader({
  title,
  sub,
  t,
  onClose,
  onBack,
}: {
  title: string;
  sub?: preact.ComponentChildren;
  t: Translate;
  onClose?: () => void;
  onBack?: () => void;
}) {
  return (
    <header class="pay-head">
      {onBack && (
        <button type="button" class="pay-head__back" aria-label={t('board.back')} onClick={onBack}>
          <N.Back size={24} />
        </button>
      )}
      <h2 class="pay-head__title">{title}</h2>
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
          <N.Close size={16} />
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
  tone?: 'accent' | 'done' | 'warn';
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

/** What each status is called and drawn with on a row. `open` has none: nothing happened yet. */
const STATUS: Partial<Record<PostStatus, { icon: () => preact.JSX.Element; label: CopyKey }>> = {
  planned: { icon: () => <N.Planned size={13} />, label: 'board.statusPlanned' },
  done: { icon: () => <N.Check size={13} />, label: 'board.statusDone' },
  declined: { icon: () => <N.NotDoing size={13} />, label: 'board.statusDeclined' },
};

const KIND_TAG = {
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

/**
 * How long ago, short, as a row says it: "now", "5m", "3h", "2d", then the
 * date.
 */
function shortWhen(ts: number, locale: string, t: Translate): string {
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
}: {
  post: Post;
  t: Translate;
  locale: string;
  onOpen: () => void;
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
  return (
    <li class={`pay-row${post.hidden || post.pending ? ' pay-row--off' : ''}`}>
      <span class="pay-row__who" onClick={onOpen}>
        {post.face ? <Face code={post.face} src={faceUrl} size={40} /> : <AnonFace />}
      </span>
      <div class="pay-row__body">
        <button type="button" class="pay-row__open" onClick={onOpen}>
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
        </button>
        {shotUrl && !broken && (
          <button type="button" class="pay-row__shot" aria-label={t('board.shotOpen')} onClick={onShot}>
            <img src={shotUrl} alt={t('board.shot')} loading="lazy" onError={() => setBroken(true)} />
          </button>
        )}
      </div>
      {post.private ? null : onVote ? (
        <button
          type="button"
          class="pay-vote"
          aria-label={t(post.kind === 'review' ? 'board.helpful' : 'board.upvote')}
          aria-pressed={post.voted}
          onClick={() => onVote(!post.voted)}
        >
          <N.Vote size={14} />
          <span class="pay-num">{post.votes}</span>
        </button>
      ) : (
        <span class="pay-vote pay-vote--count" role="img" aria-label={t('board.votes', { n: post.votes })}>
          <N.Vote size={14} />
          <span class="pay-num">{post.votes}</span>
        </span>
      )}
    </li>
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
      <span class="pay-anon__mark">?</span>
    </span>
  );
}

/** The identicons' hexagon, the same one Face draws its stand-in with. */
const HEXAGON =
  'M125.8 16.67l31.77 55.01c2.86 4.95 2.86 11.05 0 16L125.8 142.7c-2.85 4.95-8.14 8-13.85 8H48.42c-5.72 0-11-3.05-13.85-8L2.8 87.69c-2.85-4.95-2.85-11.05 0-16L34.57 16.67c2.86-4.95 8.14-8 13.85-8h63.53c5.72 0 11 3.05 13.85 8z';

/**
 * The bar at the board's foot, like Nimiq Pay's home footer: Updates, with a
 * blue dot while there is one you have not seen; Send feedback, the one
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
  onSend: () => void;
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
      <button type="button" class="pay-button" disabled={!sendable} onClick={onSend}>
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
