import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  SHOT_MAX_BYTES,
  takesPrivate,
  takesShot,
  type Post,
  type PostKind,
  type PostStatus,
} from '@pleasenobugs/core';
import { holdsPicture, keepDraft, readDraft, type Picture } from '../drafts.js';
import type { CopyKey, Translate } from '../i18n.js';
import { personalIn, type Personal } from '../personal.js';
import { Crowd } from './Face.js';
import { KIND, PrivateNote, statusLabel } from './PostCard.js';
import { AudienceSheet } from './Sheets.js';
import * as Icon from './icons.js';
import { keepTyping, useTypeNow } from './typing.js';

/** A screenshot on its way to the board. */
interface Attached extends Picture {
  /** Whether the user ticked that everyone may see it. */
  board: boolean;
}

/** The letters left are counted from here on: before that there is room enough. */
const COUNT_FROM = 20;

/**
 * Screenshots on this board: on it for everyone (with the author's yes), for
 * the owners only, or not offered at all.
 */
export type Screenshots = 'board' | 'owners' | 'off';

/** What `onSend` gets. */
export interface Draft {
  kind: PostKind;
  text: string;
  rating?: number;
  shot?: Attached;
  /** For the owners alone, never on the board. */
  private?: boolean;
}

/**
 * Writing one, once the kind is picked (see `Choose`).
 *
 * Most of what is on this screen exists to stop somebody regretting the tap
 * afterwards:
 *
 * - **Who sees it sits beside the send button**, on a bug or an idea:
 *   "Everyone", or "Only {app}" for a private post, a tap away from changing
 *   (see `AudienceSheet`). Where you send is where you think about who reads
 *   it, as in any app that posts. A review is always public, and its button
 *   says where it goes.
 * - **Text that looks personal brings a nudge to go private** (an email
 *   address, a phone number, a wallet address, an order number; see
 *   `personalIn`), at the moment people forget. "Keep public" puts it away
 *   for that kind of thing.
 * - **Lookalikes appear while you type**, and "Me too" seconds one and leaves. That is
 *   the only thing on the board that reduces its own input; the alternative is
 *   five copies of the best idea with one vote each. Not on a review, which is
 *   an opinion and not a request anybody else could second.
 * - **A screenshot says who sees it as soon as it is there**, not before: one
 *   thing to read less for everybody who adds none. On a board that shows
 *   them it **goes nowhere until the user ticks that everyone may see
 *   it**. A screenshot of a wallet app is the easiest way to give away a
 *   balance, or the address that undoes posting anonymously, without
 *   noticing. Sending stays off until the box is ticked or the picture
 *   removed, so nobody posts one by tapping past the warning.
 *
 * **Nothing here asks who you are.** Your name and posting anonymously are
 * set once, in Settings; the very first post asks for a name as it goes up
 * (see `NameSheet`), never in this form.
 *
 * **One column that scrolls, with the button at the end of it.** Only with a
 * phone's keyboard open does the button stay in view, right above it, and the
 * form draws itself smaller (`overlay--low`, see `fitPhone` in element.tsx):
 * the keyboard is there from the first moment, so without it nobody would see
 * where to send.
 *
 * **Leaving keeps the words.** Back, the X or a click beside the panel put
 * this away with what was typed, and the same tile brings it back (see
 * `drafts.ts`).
 *
 * **Sending waits for the server**, the opposite of voting: a refused vote
 * costs nothing, a refused post costs what somebody typed. So a refusal leaves
 * this screen standing with the words in it and says why on the line under the
 * button.
 */
export function Compose({
  t,
  project,
  kind,
  posts,
  likeThis,
  left,
  perDay,
  textMax,
  appName,
  screenshots,
  onMeToo,
  onSend,
  reviewNote,
  typeNow = false,
}: {
  t: Translate;
  /** The board, which what is typed is kept for. */
  project: string;
  kind: PostKind;
  posts: Post[];
  likeThis: (posts: Post[], text: string) => Post[];
  /** Posts left today; null before the reader has signed in. */
  left: number | null;
  perDay: number;
  textMax: number;
  appName: string;
  /** Whether a bug or an idea may carry a screenshot, and who sees it. */
  screenshots: Screenshots;
  /** Seconding a lookalike instead of writing it: votes for it and leaves this screen. */
  onMeToo: (id: string) => void;
  /**
   * Resolves null once it has landed, or what to say about a refusal. A
   * refusal with no key (the user declining the signature) keeps the screen
   * and says nothing: "not now" is an answer, not an error.
   */
  onSend: (draft: Draft) => Promise<{ key: CopyKey | null; vars?: Record<string, string | number> } | null>;
  /** On a review, after one of yours: only the newest counts. */
  reviewNote?: string;
  /** Opened by a tap: the field takes the focus, and a phone its keyboard. */
  typeNow?: boolean;
}) {
  const field = useTypeNow(typeNow);
  const {
    review,
    text,
    setText,
    rating,
    setRating,
    shot,
    setShot,
    agreed,
    setAgreed,
    onBoard,
    reading,
    sending,
    problem,
    picker,
    canPrivate,
    priv,
    setPriv,
    asking,
    setAsking,
    kept,
    setKept,
    alike,
    none,
    nudge,
    attach,
    go,
    blocked,
  } = useDraft({ project, kind, posts, likeThis, left, screenshots, onSend });

  return (
    <div class="compose">
      {review && (
        <>
          <span class="label">{t('board.yourRating')}</span>
          <div class="rate" role="radiogroup" aria-label={t('board.yourRating')}>
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                class={`rate__star${n <= rating ? ' rate__star--on' : ''}`}
                aria-checked={rating === n}
                aria-label={t('board.stars', { n })}
                {...keepTyping}
                onClick={() => setRating(n)}
              >
                <Icon.Star size={36} filled={n <= rating} />
              </button>
            ))}
          </div>
        </>
      )}

      <textarea
        ref={field}
        class="field"
        value={text}
        maxLength={textMax}
        placeholder={t(ASK[kind], { app: appName })}
        aria-label={t(ASK[kind], { app: appName })}
        onInput={(e) => setText((e.target as HTMLTextAreaElement).value)}
      />
      {/* In the field's own corner, where it keeps a line free for it. */}
      {textMax - text.length <= COUNT_FROM && <span class="count">{textMax - text.length}</span>}

      {nudge && (
        <div class="nudge" role="status">
          <span class="nudge__icon">
            <Icon.Lock size={16} />
          </span>
          <span class="nudge__body">
            <strong class="nudge__title">{t('private.nudgeTitle')}</strong>
            <span class="nudge__text">{t(NUDGE[nudge], { app: appName })}</span>
            <span class="nudge__actions">
              <button type="button" class="nudge__make" onClick={() => setPriv(true)}>
                <Icon.Lock size={14} />
                {t('private.make')}
              </button>
              <button type="button" class="nudge__keep" onClick={() => setKept([...kept, nudge])}>
                {t('private.keep')}
              </button>
            </span>
          </span>
        </div>
      )}
      {priv && <PrivateNote text={t('private.note', { app: appName })} />}

      {alike.length > 0 && (
        <div class="alike">
          <span class="label">
            {t('board.likeThis')} {t('board.likeThisNote')}
          </span>
          <ul class="alike__list">
            {alike.map((post) => (
              <li key={post.id} class="alike__row">
                <span class="alike__body">
                  <span class="alike__text">{post.text}</span>
                  <span class="alike__meta">
                    {[
                      t(KIND[post.kind].label),
                      ...(post.status !== 'open' ? [t(statusLabel(post, STATUS_LABEL[post.status]))] : []),
                      post.votes === 1 ? t('board.voteOne') : t('board.votes', { n: post.votes }),
                    ].join(' · ')}
                  </span>
                </span>
                <button
                  type="button"
                  class="me-too"
                  aria-pressed={post.voted}
                  disabled={post.voted}
                  onClick={() => onMeToo(post.id)}
                >
                  <Icon.Caret />
                  {t(post.voted ? 'board.voted' : 'board.meToo')}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {screenshots !== 'off' && takesShot(kind) && (
        <div class="shot">
          {shot ? (
            <div class="shot__preview">
              <img src={shot.preview} alt={t('board.shot')} />
              <button
                type="button"
                class="icon-btn shot__remove"
                aria-label={t('board.shotRemove')}
                onClick={() => setShot(null)}
              >
                <Icon.Trash />
              </button>
            </div>
          ) : (
            <button
              type="button"
              class="shot__add"
              aria-busy={reading}
              disabled={reading}
              onClick={() => picker.current?.click()}
            >
              {reading ? <span class="spinner" /> : <Icon.Image />}
              {t('board.shotAdd')}
            </button>
          )}
          {shot && (
            <p class="note">
              {t(priv ? 'private.shotNote' : onBoard ? 'board.shotNoteBoard' : 'board.shotNote', { app: appName })}
            </p>
          )}
          {shot && onBoard && !priv && (
            <label class="check">
              <input
                type="checkbox"
                checked={agreed}
                onChange={(e) => setAgreed((e.target as HTMLInputElement).checked)}
              />
              <span>{t('board.shotAgree')}</span>
            </label>
          )}
          <input
            ref={picker}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              const input = e.target as HTMLInputElement;
              void attach(input.files?.[0]);
              // So picking the same file again after removing it still fires.
              input.value = '';
            }}
          />
        </div>
      )}

      <div class="send">
        <div class="send__row">
          {canPrivate && (
            <button
              type="button"
              class={`audience${priv ? ' audience--private' : ''}`}
              aria-haspopup="dialog"
              aria-label={t('private.chip', { who: priv ? t('private.only', { app: appName }) : t('private.everyone') })}
              onClick={() => setAsking(true)}
            >
              {priv ? (
                <span class="audience__lock" key="lock">
                  <Icon.Lock size={18} />
                </span>
              ) : (
                <Crowd size={18} />
              )}
              <span class="audience__who">{priv ? t('private.only', { app: appName }) : t('private.everyone')}</span>
              <Icon.Down size={16} />
            </button>
          )}
          <button
            type="button"
            class="btn"
            disabled={blocked}
            aria-busy={sending}
            onClick={() => void go()}
          >
            {sending ? (
              <span class="spinner" />
            ) : (
              t(priv ? 'private.send' : 'board.send')
            )}
          </button>
        </div>
        {/* One line, always in the same place, empty unless there is
            something to say: a refusal, the last post of the day, none left,
            or that only your newest review counts. Read out when it changes: a refusal arrives without anybody
            asking. */}
        <span class={`left${problem ? ' left--bad' : ''}`} role="status">
          {problem
            ? t(problem.key, problem.vars)
            : none
              ? t('board.noneLeft', { max: perDay })
              : left === 1
                ? t('board.left', { n: left, max: perDay })
                : (review && reviewNote) || ''}
        </span>
      </div>

      {asking && (
        <AudienceSheet
          t={t}
          appName={appName}
          priv={priv}
          onPick={(p) => {
            setPriv(p);
            setAsking(false);
          }}
          onClose={() => setAsking(false)}
        />
      )}
    </div>
  );
}

/** A refusal to show under the button, as a key and what goes in it. */
export type Problem = { key: CopyKey; vars?: Record<string, string | number> };

/**
 * Everything writing a post needs, apart from how it looks: the words, the
 * rating, the screenshot and whether everyone may see it, who the post is
 * for, the lookalikes and the nudge, and sending. `Compose` draws it in the
 * standard layout and `PayCompose` in the Nimiq Pay style, so both follow
 * the same rules (see `Compose` for why each one exists).
 */
export function useDraft({
  project,
  kind,
  posts,
  likeThis,
  left,
  screenshots,
  onSend,
}: {
  project: string;
  kind: PostKind;
  posts: Post[];
  likeThis: (posts: Post[], text: string) => Post[];
  /** Posts left today; null before the reader has signed in. */
  left: number | null;
  screenshots: Screenshots;
  onSend: (draft: Draft) => Promise<{ key: CopyKey | null; vars?: Record<string, string | number> } | null>;
}) {
  const review = kind === 'review';
  // What was typed here before and never sent.
  const [was] = useState(() => readDraft(project, kind));
  const [text, setTextNow] = useState(was?.text ?? '');
  const [rating, setRating] = useState(was?.rating ?? 0);
  const [shot, setShot] = useState<Picture | null>((screenshots !== 'off' && was?.shot) || null);
  // Asked again for every picture, and every time it is back: a yes was about
  // the one it was said under, then.
  const [agreed, setAgreed] = useState(false);
  const onBoard = screenshots === 'board';
  const [reading, setReading] = useState(false);
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  // Who sees it, on a bug or an idea: everyone, or only the app's owners.
  const canPrivate = takesPrivate(kind);
  const [priv, setPriv] = useState(canPrivate && !!was?.priv);
  const [asking, setAsking] = useState(false);
  // What the author already said may stay public, by kind of thing.
  const [kept, setKept] = useState<Personal[]>([]);

  // Per keystroke, which is affordable because it is set arithmetic over a
  // list in the tens. Not debounced: a suggestion arriving half a second after
  // the word that caused it reads as a glitch.
  const requests = useMemo(() => posts.filter((p) => p.kind !== 'review'), [posts]);
  const alike = useMemo(() => (review ? [] : likeThis(requests, text)), [review, requests, text, likeThis]);
  const said = text.trim();
  const none = left !== null && left <= 0;
  // A private post's screenshot is the owners' alone: nothing to agree to.
  const unchecked = !!shot && onBoard && !agreed && !priv;
  const found = canPrivate && !priv ? personalIn(text) : null;
  const nudge = found && !kept.includes(found) ? found : null;

  useEffect(() => keepDraft(project, kind, { text, rating, priv, shot }), [text, rating, priv, shot]);
  // A preview goes with its picture: another one, none, or a draft that is gone.
  const shown = useRef(shot);
  useEffect(() => {
    if (shown.current && shown.current !== shot) URL.revokeObjectURL(shown.current.preview);
    shown.current = shot;
  }, [shot]);
  useEffect(
    () => () => {
      const last = shown.current;
      if (last && !holdsPicture(last)) URL.revokeObjectURL(last.preview);
    },
    [],
  );

  const attach = async (file: File | undefined) => {
    if (!file) return;
    setReading(true);
    setProblem(null);
    const got = await shrink(file);
    setReading(false);
    if (got) {
      setShot(got);
      setAgreed(false);
    } else {
      setProblem({ key: 'board.shotFailed' });
    }
  };

  const go = async () => {
    setSending(true);
    setProblem(null);
    const refused = await onSend({
      kind,
      text: said,
      ...(review ? { rating } : {}),
      ...(shot ? { shot: { ...shot, board: onBoard && agreed && !priv } } : {}),
      ...(priv ? { private: true } : {}),
    });
    // Landing closes this screen; only a refusal gets here.
    if (refused) {
      setProblem(refused.key ? { key: refused.key, vars: refused.vars } : null);
      setSending(false);
    }
  };

  // Typing answers the complaint.
  const setText = (value: string) => {
    setTextNow(value);
    setProblem(null);
  };

  return {
    review,
    text,
    setText,
    rating,
    setRating,
    shot,
    setShot,
    agreed,
    setAgreed,
    onBoard,
    reading,
    sending,
    problem,
    picker,
    canPrivate,
    priv,
    setPriv,
    asking,
    setAsking,
    kept,
    setKept,
    alike,
    said,
    none,
    unchecked,
    nudge,
    attach,
    go,
    /** Whether Send rests: nothing said, none left, busy, a picture not agreed to, no stars. */
    blocked: !said || none || sending || reading || unchecked || (review && !rating),
  };
}

/** What the nudge says, by what it found. */
const NUDGE: Record<Personal, CopyKey> = {
  email: 'private.nudgeEmail',
  phone: 'private.nudgePhone',
  wallet: 'private.nudgeWallet',
  number: 'private.nudgeNumber',
};

/** Where a lookalike stands, said under it; open says nothing, as on a card. */
const STATUS_LABEL: Record<PostStatus, CopyKey> = {
  open: 'board.statusOpen',
  planned: 'board.statusPlanned',
  done: 'board.statusDone',
  declined: 'board.statusDeclined',
};

/** The question in the empty field, one per kind. */
const ASK: Record<PostKind, CopyKey> = {
  bug: 'board.placeholder',
  idea: 'board.placeholderIdea',
  review: 'board.placeholderReview',
};

/** The longest side a screenshot is sent at: plenty to read a phone screen by. */
const SHOT_SIDE = 1600;

/**
 * A picked image, redrawn as a JPEG small enough to send, or null when the
 * browser cannot read it.
 *
 * Redrawn on a canvas rather than sent as picked, for three reasons: a phone
 * screenshot is often several megabytes; whatever format the phone used
 * (HEIC on an iPhone) becomes one the server accepts; and the redraw keeps
 * only pixels, so the location and camera details a photo carries in its
 * metadata never leave the phone.
 */
async function shrink(file: File): Promise<Picture | null> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    for (const [side, quality] of [
      [SHOT_SIDE, 0.82],
      [1200, 0.7],
      [900, 0.6],
    ] as const) {
      const scale = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      // JPEG has no transparency; a transparent PNG would turn black.
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', quality));
      if (!blob) return null;
      if (blob.size <= SHOT_MAX_BYTES) {
        return { type: 'image/jpeg', data: await base64(blob), preview: URL.createObjectURL(blob) };
      }
    }
    return null;
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** A blob as base64, without the `data:` prefix. */
function base64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}
