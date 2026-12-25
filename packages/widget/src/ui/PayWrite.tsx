/**
 * Sending feedback in the Nimiq Pay style (`theme="nimiq-pay"`): the same
 * steps and rules as Choose.tsx and Compose.tsx (`useDraft` holds them),
 * drawn as Nimiq Pay draws its modals. From the owner's Figma design ("📱
 * Widget · Nimiq Pay", Flow 4: 4.1–4.10; who sees it from Flow 8: 8.1–8.3).
 *
 * - **Share your feedback** has a tile per kind in Nimiq's own colours, the
 *   bug across the top. It is what the round button opens, with the board
 *   one tap under them (`PayChoose`); from the board it rises over it
 *   (`PayChooseSheet`).
 * - **Writing** is the same sheet, as high, with the same title line, so from
 *   a tile to its field and back only what is in it changes: one field, Add
 *   screenshot, posts that sound alike while you type, and at the foot who
 *   sees it and the one gradient button, which says what it does ("Post
 *   bug"). On a phone the field takes all the room there is and the foot
 *   stays right above the keyboard; nothing else moves for it.
 * - **Your name** asks once, on the very first post, in the same
 *   sheet, and then posts.
 * - **Feedback sent** is calm: one tick, a title, one line, and back to the
 *   board by itself.
 *
 * Elsewhere the button sits at the foot while the post is short and moves
 * down with it when it is long, inside the part that scrolls, so nothing
 * covers it for good (see `Compose`).
 */
import { useState } from 'preact/hooks';
import { NAME_MAX, takesShot, type Post, type PostKind } from '@pleasenobugs/core';
import type { CopyKey, Translate } from '../i18n.js';
import { useDraft, type Draft, type Screenshots } from './Compose.js';
import { Face } from './Face.js';
import { KIND } from './PostCard.js';
import { PayClose, PayEmpty, PayHeader, longWhen } from './Pay.js';
import { Sheet } from './Sheets.js';
import * as N from './nimiq-icons.js';
import { keepTyping, useTypeNow } from './typing.js';

/** Each kind's title, its question (for who hears the field), its empty field and its button. */
const WORDS: Record<PostKind, { title: CopyKey; ask: CopyKey; placeholder: CopyKey; post: CopyKey }> = {
  bug: { title: 'board.tileBug', ask: 'pay.askBug', placeholder: 'pay.placeholderBug', post: 'pay.postBug' },
  idea: { title: 'board.tileIdea', ask: 'pay.askIdea', placeholder: 'pay.placeholderIdea', post: 'pay.postIdea' },
  review: { title: 'board.tileReview', ask: 'pay.askReview', placeholder: 'pay.placeholderReview', post: 'pay.postReview' },
};

/** The glyph on a tile and on a lookalike's disc: the widget's own bug and idea, Nimiq's star. */
const glyph = (kind: PostKind, size: number) => (kind === 'review' ? <N.Star size={size} /> : KIND[kind].icon(size));

/**
 * A tile per kind, the first across the row when there are three. A review
 * too, as often as you like: the newest is the one that counts (the writing
 * sheet says so).
 */
function Tiles({ t, kinds, onPick }: { t: Translate; kinds: PostKind[]; onPick: (kind: PostKind, byHand: boolean) => void }) {
  return (
    <div class={`pay-tiles__grid${kinds.length % 2 ? ' pay-tiles__grid--odd' : ''}`}>
      {kinds.map((k) => (
        <button key={k} type="button" class={`pay-tile pay-tile--${k}`} onClick={(e) => onPick(k, e.isTrusted)}>
          {glyph(k, 32)}
          <span>{t(WORDS[k].title)}</span>
        </button>
      ))}
    </div>
  );
}

/**
 * The tiles, as the first and only thing the button opens,
 * with a quiet way on to the board under the tiles.
 */
export function PayChoose({
  t,
  kinds,
  failed,
  onRetry,
  onPick,
  onBoard,
  onClose,
}: {
  t: Translate;
  /** Null until the board has said which kinds it takes. */
  kinds: PostKind[] | null;
  failed: boolean;
  onRetry: () => void;
  onPick: (kind: PostKind, byHand: boolean) => void;
  onBoard: () => void;
  onClose?: () => void;
}) {
  return (
    <>
      <PayHeader title={t('board.chooseTitle')} write t={t} onClose={onClose} />
      <div class="pay-tiles pay-tiles--first">
        {kinds ? (
          <Tiles t={t} kinds={kinds} onPick={onPick} />
        ) : failed ? (
          <PayEmpty
            tone="warn"
            icon={<N.Offline size={28} />}
            title={t('pay.failedTitle')}
            text={t('pay.failedText')}
            action={{ label: t('board.retry'), onClick: onRetry }}
          />
        ) : (
          // As tall as the tiles that are coming, so the sheet does not jump.
          <div class="pay-tiles__wait" aria-busy="true">
            <span class="spinner" style={{ display: 'inline-block' }} />
          </div>
        )}
        {!failed && (
          <button type="button" class="pay-tiles__board" onClick={onBoard}>
            {t('board.seeBoard')}
          </button>
        )}
      </div>
    </>
  );
}

/** The tiles, from Send feedback on the board, which stays in view behind it. */
export function PayChooseSheet({
  t,
  kinds,
  onPick,
  onClose,
}: {
  t: Translate;
  kinds: PostKind[];
  onPick: (kind: PostKind, byHand: boolean) => void;
  onClose: () => void;
}) {
  return (
    <Sheet label={t('board.chooseTitle')} onClose={onClose} pay tall screen>
      <PayHeader title={t('board.chooseTitle')} write t={t} onClose={onClose} />
      <div class="pay-tiles">
        <Tiles t={t} kinds={kinds} onPick={onPick} />
      </div>
    </Sheet>
  );
}

/**
 * Who sees a bug or an idea, as a Nimiq Pay modal: two rows, each saying
 * what it means, picked with one tap, which also closes it.
 */
function PayAudienceSheet({
  t,
  appName,
  priv,
  onPick,
  onClose,
}: {
  t: Translate;
  appName: string;
  priv: boolean;
  onPick: (priv: boolean) => void;
  onClose: () => void;
}) {
  const option = (value: boolean, icon: preact.JSX.Element, title: string, note: string) => (
    <button type="button" role="radio" class="pay-option" aria-checked={priv === value} onClick={() => onPick(value)}>
      <span class="pay-option__icon">{icon}</span>
      <span class="pay-option__text">
        <strong>{title}</strong>
        <span>{note}</span>
      </span>
      <span class="pay-option__radio" aria-hidden="true" />
    </button>
  );
  return (
    <Sheet label={t('private.sheetTitle')} onClose={onClose} pay>
      <PayHeader title={t('private.sheetTitle')} sub={t('private.sheetNote')} t={t} onClose={onClose} />
      <div class="pay-options" role="radiogroup" aria-label={t('private.sheetTitle')}>
        {option(false, <N.Everyone size={18} />, t('private.everyone'), t('private.everyoneNote', { app: appName }))}
        {option(true, <N.Lock size={18} />, t('private.only', { app: appName }), t('private.onlyNote', { app: appName }))}
      </div>
    </Sheet>
  );
}

/** The writing part of the sheet, with its own header. */
function PayCompose({
  t,
  project,
  kind,
  posts,
  likeThis,
  left,
  perDay,
  textMax,
  appName,
  locale,
  screenshots,
  onMeToo,
  onSend,
  onBack,
  onClose,
  reviewNote,
  typeNow = false,
}: {
  t: Translate;
  project: string;
  kind: PostKind;
  posts: Post[];
  likeThis: (posts: Post[], text: string) => Post[];
  left: number | null;
  perDay: number;
  textMax: number;
  appName: string;
  locale: string;
  screenshots: Screenshots;
  onMeToo: (id: string) => void;
  onSend: (draft: Draft) => Promise<{ key: CopyKey | null; vars?: Record<string, string | number> } | null>;
  onBack: () => void;
  onClose: () => void;
  /** On a review, after one of yours: only the newest counts. */
  reviewNote?: string;
  /** Opened by a tap: the field takes the focus, and a phone its keyboard. */
  typeNow?: boolean;
}) {
  const field = useTypeNow(typeNow);
  const d = useDraft({ project, kind, posts, likeThis, left, screenshots, onSend });
  const words = WORDS[kind];
  const only = t('private.only', { app: appName });
  // One line under the button, empty unless there is something to say.
  const line = d.problem
    ? t(d.problem.key, d.problem.vars)
    : d.none
      ? t('board.noneLeft', { max: perDay })
      : left === 1
        ? t('board.left', { n: left, max: perDay })
        : d.priv
          ? t('pay.privateLine', { app: appName })
          : (d.review && reviewNote) || '';

  return (
    <>
      <PayHeader title={t(words.title)} kind={kind} write t={t} onBack={onBack} onClose={onClose} />
      <div class="scroll pay-write">
        <div class="pay-write__body">
          {d.review && (
            <div class="pay-rate" role="radiogroup" aria-label={t('board.yourRating')}>
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  role="radio"
                  class={`pay-rate__star${n <= d.rating ? ' pay-rate__star--on' : ''}`}
                  aria-checked={d.rating === n}
                  aria-label={t('board.stars', { n })}
                  {...keepTyping}
                  onClick={() => d.setRating(n)}
                >
                  <N.Star size={36} />
                </button>
              ))}
            </div>
          )}

          <textarea
            ref={field}
            class="pay-field"
            value={d.text}
            maxLength={textMax}
            placeholder={t(words.placeholder, { app: appName })}
            aria-label={t(words.ask, { app: appName })}
            onInput={(e) => d.setText((e.target as HTMLTextAreaElement).value)}
          />

          {screenshots !== 'off' && takesShot(kind) && (
            <>
              {d.shot ? (
                <div class="pay-shot-row">
                  <span class="pay-shot-pick">
                    <img class="pay-shot-pick__img" src={d.shot.preview} alt={t('board.shot')} />
                    {/* Ready to go with the post: read, shrunk, and its place details gone. */}
                    <span class="pay-shot-pick__ready" aria-hidden="true">
                      <N.Check size={11} />
                    </span>
                    <button
                      type="button"
                      class="pay-shot-pick__remove"
                      aria-label={t('board.shotRemove')}
                      onClick={() => d.setShot(null)}
                    >
                      <span>
                        <N.Close size={10} />
                      </span>
                    </button>
                  </span>
                  <span class="pay-shot-row__text">
                    <span>
                      {t(d.priv ? 'private.shotNote' : d.onBoard ? 'board.shotNoteBoard' : 'board.shotNote', {
                        app: appName,
                      })}
                    </span>
                    {/* On a board that shows screenshots, nothing goes until this is ticked. */}
                    {d.onBoard && !d.priv && (
                      <label class="pay-check">
                        <input
                          type="checkbox"
                          checked={d.agreed}
                          onChange={(e) => d.setAgreed((e.target as HTMLInputElement).checked)}
                        />
                        <span>{t('board.shotAgree')}</span>
                      </label>
                    )}
                  </span>
                </div>
              ) : (
                <button
                  type="button"
                  class="pay-small"
                  aria-busy={d.reading}
                  disabled={d.reading}
                  onClick={() => d.picker.current?.click()}
                >
                  {d.reading ? <span class="spinner" /> : <N.AddScreenshot size={16} />}
                  {t('board.shotAdd')}
                </button>
              )}
              <input
                ref={d.picker}
                type="file"
                accept="image/*"
                hidden
                onChange={(e) => {
                  const input = e.target as HTMLInputElement;
                  void d.attach(input.files?.[0]);
                  // So picking the same file again after removing it still fires.
                  input.value = '';
                }}
              />
            </>
          )}

          {d.alike.length > 0 && (
            <section class="pay-alike" aria-label={t('board.likeThis')}>
              <h3 class="pay-filter__label">{t('board.likeThis')}</h3>
              <ul class="pay-alike__list">
                {d.alike.map((post) => (
                  <li key={post.id} class="pay-alike__row">
                    <span class={`pay-alike__kind pay-tag__disc--${post.kind}`} aria-hidden="true">
                      {glyph(post.kind, 14)}
                    </span>
                    <span class="pay-alike__body">
                      <span class="pay-alike__text">{post.text}</span>
                      <span class="pay-alike__meta">
                        <N.Vote size={12} />
                        <span class="pay-num">{post.votes}</span>
                        <span>· {longWhen(post.at, locale, t)}</span>
                      </span>
                    </span>
                    <button
                      type="button"
                      class="pay-small pay-small--blue"
                      aria-pressed={post.voted}
                      disabled={post.voted}
                      onClick={() => onMeToo(post.id)}
                    >
                      {t(post.voted ? 'board.voted' : 'board.meToo')}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <div class="pay-write__foot">
          {d.nudge && (
            <p class="pay-nudge" role="status">
              <N.Lock size={14} />
              <span>{t('pay.nudge', { app: appName })}</span>
            </p>
          )}
          {d.canPrivate && (
            <div class="pay-who">
              <span>{t('pay.whoSees')}</span>
              <button
                type="button"
                class={`pay-who__chip${d.priv ? ' pay-who__chip--private' : ''}`}
                aria-haspopup="dialog"
                aria-label={t('private.chip', { who: d.priv ? only : t('private.everyone') })}
                onClick={() => d.setAsking(true)}
              >
                {d.priv ? <N.Lock size={14} /> : <N.Everyone size={16} />}
                <span>{d.priv ? only : t('private.everyone')}</span>
                <N.ChevronDown size={14} />
              </button>
            </div>
          )}
          <button
            type="button"
            class="pay-button pay-button--big"
            disabled={d.blocked}
            aria-busy={d.sending}
            onClick={() => void d.go()}
          >
            {d.sending ? <span class="spinner" /> : d.priv ? t('private.send') : t(words.post)}
          </button>
          {/* Read out when it changes: a refusal arrives without anybody asking. */}
          <span class={`pay-write__line${d.problem ? ' pay-write__line--bad' : ''}`} role="status">
            {line}
          </span>
        </div>
      </div>

      {d.asking && (
        <PayAudienceSheet
          t={t}
          appName={appName}
          priv={d.priv}
          onPick={(p) => {
            d.setPriv(p);
            d.setAsking(false);
          }}
          onClose={() => d.setAsking(false)}
        />
      )}
    </>
  );
}

/**
 * Your name, once, on the very first post: your identicon, a name
 * to show, and posting anonymously. Save and post sends it; an empty name
 * means others see a short address, as with Skip in the standard layout.
 */
function PayName({
  t,
  face,
  faceUrl,
  suggest = '',
  onSave,
  onBack,
  onClose,
}: {
  t: Translate;
  face?: string;
  faceUrl?: (code: string) => string;
  suggest?: string;
  onSave: (name: string | null, anon: boolean) => void;
  onBack: () => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(suggest);
  const [anon, setAnon] = useState(false);
  const save = () => onSave(name.trim() || null, anon);
  return (
    <>
      <PayHeader title={t('pay.nameTitle')} write sub={t('pay.nameSub')} t={t} onBack={onBack} onClose={onClose} />
      <div class="scroll pay-write">
        <div class="pay-name">
          <Face code={face} src={face && faceUrl ? faceUrl(face) || undefined : undefined} size={64} />
          <label class="pay-name__field">
            <span class="pay-filter__label">{t('settings.name')}</span>
            <input
              class="pay-input"
              value={name}
              maxLength={NAME_MAX}
              placeholder={t('board.namePlaceholder')}
              onInput={(e) => setName((e.target as HTMLInputElement).value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') save();
              }}
            />
          </label>
          <div class="pay-setting">
            <span class="pay-setting__text" id="pnb-pay-anon">
              <strong>{t('settings.anon')}</strong>
              <span>{t('pay.anonNote')}</span>
            </span>
            <button
              type="button"
              role="switch"
              class="switch"
              aria-checked={anon}
              aria-labelledby="pnb-pay-anon"
              onClick={() => setAnon(!anon)}
            />
          </div>
        </div>
        <div class="pay-write__foot">
          <button type="button" class="pay-button pay-button--big" onClick={save}>
            {t('name.save')}
          </button>
        </div>
      </div>
    </>
  );
}

/**
 * Writing, as a tall sheet over the board, or as the panel itself (`page`)
 * when the board has not been opened. While the first post asks how others
 * see you, the writing stays where it is underneath, so Back finds the words
 * as they were.
 */
export function PayWriteSheet({
  page = false,
  naming,
  face,
  faceUrl,
  suggestName,
  ...props
}: Parameters<typeof PayCompose>[0] & {
  /** On its own, with no board behind it. */
  page?: boolean;
  /** Present while the first post asks for a name: the answer to give. */
  naming?: (name: string | null | undefined, anon?: boolean) => void;
  face?: string;
  faceUrl?: (code: string) => string;
  suggestName?: string;
}) {
  const { t, kind, onClose } = props;
  const pages = (
    <>
      <div class="pay-write-page" style={naming ? { display: 'none' } : undefined}>
        <PayCompose {...props} />
      </div>
      {naming && (
        <div class="pay-write-page">
          <PayName
            t={t}
            face={face}
            faceUrl={faceUrl}
            suggest={suggestName}
            onSave={(name, anon) => naming(name, anon)}
            onBack={() => naming(undefined)}
            onClose={() => {
              naming(undefined);
              onClose();
            }}
          />
        </div>
      )}
    </>
  );
  if (page) return pages;
  return (
    <Sheet label={t(WORDS[kind].title)} onClose={onClose} pay tall screen onScrim={null}>
      {pages}
    </Sheet>
  );
}

/**
 * Feedback sent, calm, like Nimiq Pay: a tick, a title, one line, and a quiet
 * word that the board comes back by itself. On a board that approves first,
 * an hourglass and what happens next.
 */
export function PaySentSheet({
  page = false,
  t,
  waiting,
  appName,
  onClose,
}: {
  /** On its own, with no board behind it. */
  page?: boolean;
  t: Translate;
  waiting: boolean;
  appName: string;
  onClose: () => void;
}) {
  const title = t(waiting ? 'pay.sentWaiting' : 'pay.sent');
  const said = (
    <div class="pay-sent" role="status">
      <PayClose t={t} onClose={onClose} />
      <span class={`pay-sent__icon${waiting ? ' pay-sent__icon--waiting' : ''}`} aria-hidden="true">
        {waiting ? <N.Planned size={36} /> : <N.Check size={36} />}
      </span>
      <h3 class="pay-sent__title">{title}</h3>
      <p class="pay-sent__text">{t(waiting ? 'pay.sentWaitingText' : 'pay.sentText', { app: appName })}</p>
      <p class="pay-sent__back">{t('pay.sentBack')}</p>
    </div>
  );
  if (page) return said;
  return (
    <Sheet label={title} onClose={onClose} pay tall screen>
      {said}
    </Sheet>
  );
}
