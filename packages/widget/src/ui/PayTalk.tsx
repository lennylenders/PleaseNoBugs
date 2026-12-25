/**
 * A post on its own page in the Nimiq Pay style (`theme="nimiq-pay"`): the
 * same conversation as Talk.tsx, by the same rules, drawn the way Nimiq Pay
 * draws a pushed page. From the owner's Figma design ("📱 Widget · Nimiq
 * Pay", Flow 5: 5.2 Conversation, 5.3 Your answer, 5.5 Throw this away?).
 *
 * The header says whose post it is and where it stands ("Your bug", "Fixed
 * in 1.4.2 · 5h"). Under it the post as its board row, whole; Throw away for
 * its author, quiet and grey; then the conversation without bubbles: the
 * app's logo or the author's identicon, a name, a time and the words. The
 * author writes back in a white footer like Nimiq Pay's message field.
 */
import { useState } from 'preact/hooks';
import { authorMayAnswer, isClosed, lastWord, type Message, type Post } from '@pleasenobugs/core';
import { useKeptText } from '../drafts.js';
import type { CopyKey, Translate } from '../i18n.js';
import { Face } from './Face.js';
import { CodeLink, statusLabel } from './PostCard.js';
import { AnonFace, KIND_TAG, PayHeader, PayRow, PayShot, STATUS, longWhen, shortWhen } from './Pay.js';
import { Sheet } from './Sheets.js';
import * as Icon from './icons.js';
import * as N from './nimiq-icons.js';

const YOUR: Record<Post['kind'], CopyKey> = { bug: 'pay.yourBug', idea: 'pay.yourIdea', review: 'pay.yourReview' };

/**
 * Who said it, as a picture: the app's logo, a blue tile with the feedback
 * glyph unless the board has a logo of its own, or the author's identicon
 * (a grey hexagon for somebody anonymous).
 */
export function PayPicture({
  m,
  post,
  logo,
  faceUrl,
}: {
  m: Message;
  post: Post;
  logo?: string | null;
  faceUrl?: (code: string) => string;
}) {
  if (m.from === 'app') {
    return logo && logo !== 'none' ? (
      <img class="pay-msg__logo" src={logo} alt="" width={28} height={28} />
    ) : (
      <span class="pay-msg__app" aria-hidden="true">
        <Icon.Feedback size={16} />
      </span>
    );
  }
  return post.face ? <Face code={post.face} src={faceUrl?.(post.face) || undefined} size={28} /> : <AnonFace size={28} />;
}

/**
 * Throw this away?, as a Nimiq Pay modal: one red button, and Keep it in
 * words. The same modal deletes an update, with its own words.
 */
export function PayDeleteSheet({
  t,
  title = 'board.deleteTitle',
  note = 'board.deleteNote',
  confirm = 'board.delete',
  onConfirm,
  onClose,
}: {
  t: Translate;
  title?: CopyKey;
  note?: CopyKey;
  confirm?: CopyKey;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Sheet label={t(title)} onClose={onClose} pay>
      <PayHeader title={t(title)} sub={t(note)} t={t} onClose={onClose} />
      <div class="pay-actions">
        <button type="button" class="pay-button pay-button--big pay-button--danger" onClick={onConfirm}>
          {t(confirm)}
        </button>
        <button type="button" class="pay-button--text" onClick={onClose}>
          {t('pay.keep')}
        </button>
      </div>
    </Sheet>
  );
}

/**
 * Writing back, in the footer: a grey pill that grows with what you write,
 * and a round gradient button to send it. Changing your last message uses
 * the same box, with a line that says so and Cancel.
 */
function PayAnswer({
  t,
  label,
  placeholder,
  max,
  initial = '',
  keep,
  editing = false,
  onSend,
  onCancel,
}: {
  t: Translate;
  label: string;
  placeholder: string;
  max: number;
  initial?: string;
  /** Where what is typed waits when they leave without sending it (`draftPlace`). */
  keep?: string;
  editing?: boolean;
  /** Resolves true once it landed, which empties the box. */
  onSend: (text: string) => Promise<boolean>;
  onCancel?: () => void;
}) {
  const [text, setText] = useKeptText(keep, initial);
  const [sending, setSending] = useState(false);
  const said = text.trim();
  const send = async () => {
    if (!said || sending || said === initial.trim()) return;
    setSending(true);
    const landed = await onSend(said);
    setSending(false);
    if (landed) setText('');
  };
  return (
    <div class="pay-foot">
      {editing && (
        <div class="pay-foot__edit">
          <span>{t('talk.changeLast')}</span>
          <button type="button" class="pay-link" onClick={onCancel}>
            {t('board.cancel')}
          </button>
        </div>
      )}
      <div class="pay-answer">
        <textarea
          class="pay-answer__field"
          rows={1}
          value={text}
          maxLength={max}
          placeholder={placeholder}
          aria-label={label}
          onInput={(e) => setText((e.target as HTMLTextAreaElement).value)}
        />
        <button
          type="button"
          class="pay-answer__send"
          aria-label={editing ? t('talk.save') : t('talk.send')}
          disabled={!said || sending || said === initial.trim()}
          aria-busy={sending}
          onClick={() => void send()}
        >
          {sending ? <span class="spinner" /> : <N.Send size={18} />}
        </button>
      </div>
    </div>
  );
}

/**
 * The page. Anybody may read it; its author writes back only right after the
 * app said something (`authorMayAnswer`, the server's own rule), and may
 * change or take back what they said until the app answers.
 */
export function PayTalk({
  keep,
  post,
  appName,
  t,
  locale,
  replyMax,
  logo,
  faceUrl,
  shotUrl,
  onBack,
  onPerson,
  onClose,
  onVote,
  onDelete,
  onSay,
  onEdit,
  onUnsay,
}: {
  /** Where an answer that is not sent yet waits (`draftPlace`). */
  keep?: string;
  post: Post;
  appName: string;
  t: Translate;
  locale: string;
  replyMax: number;
  /** The board's logo, before the app's messages. */
  logo?: string | null;
  /** Where the server draws an identicon. */
  faceUrl: (code: string) => string;
  /** The post's screenshot, when the board shows it. */
  shotUrl?: string;
  onBack: () => void;
  /** Opens its author's page: absent on an anonymous post. */
  onPerson?: () => void;
  onClose?: () => void;
  /** Absent on a read-only board. */
  onVote?: (up: boolean) => void;
  /** For the post's author: asks first, then throws it away. */
  onDelete?: () => void;
  /** Each resolves whether it landed. */
  onSay: (text: string) => Promise<boolean>;
  onEdit: (m: Message, text: string) => Promise<boolean>;
  onUnsay: (m: Message) => Promise<boolean>;
}) {
  const [editing, setEditing] = useState<Message | null>(null);
  const [shot, setShot] = useState(false);
  const thread = post.thread ?? [];
  const last = lastWord(thread);
  // Your own last word, before the app answered it, on a post still open.
  const yours = post.mine && last?.from === 'author' && !isClosed(post.status) ? last : undefined;
  const closed = isClosed(post.status) && post.kind !== 'review';
  const mayAnswer = post.mine && authorMayAnswer(post);
  const waiting = post.mine && thread.length === 0 && !isClosed(post.status) && post.kind !== 'review';

  if (shot && shotUrl) {
    return <PayShot post={post} src={shotUrl} t={t} onBack={() => setShot(false)} onClose={onClose} />;
  }

  // Where it stands, then when: "Fixed in 1.4.2 · 5h".
  const status = STATUS[post.status];
  const version = post.status === 'done' ? post.fix?.version : undefined;
  const standing = version
    ? t(post.kind === 'idea' ? 'fix.inIdea' : 'fix.in', { version })
    : status && t(statusLabel(post, status.label));
  // A private post that nothing happened to yet says so first: "Private · now".
  const sub = standing
    ? `${standing} · ${shortWhen(post.at, locale, t)}`
    : post.private
      ? `${t('private.badge')} · ${shortWhen(post.at, locale, t)}`
      : longWhen(post.at, locale, t);
  const link = post.status === 'done' ? post.fix?.link : undefined;

  return (
    <>
      <PayHeader
        title={post.mine ? t(YOUR[post.kind]) : t(KIND_TAG[post.kind].label)}
        sub={sub}
        t={t}
        onBack={onBack}
        onClose={onClose}
      />
      <div class="scroll pay-scroll pay-talk">
        {post.private && (
          <p class="pay-note">
            <N.Lock size={16} />
            <span>{t('pay.privateTalk', { app: appName })}</span>
          </p>
        )}
        <ul class="pay-list">
          <PayRow
            post={post}
            t={t}
            locale={locale}
            onVote={onVote}
            shotUrl={shotUrl}
            onShot={() => setShot(true)}
            faceUrl={post.face ? faceUrl(post.face) : undefined}
            onPerson={onPerson}
          />
        </ul>

        {(link || onDelete) && (
          <div class="pay-talk__tools">
            {link && <CodeLink href={link} t={t} />}
            {onDelete && (
              <button type="button" class="pay-talk__delete" onClick={onDelete}>
                <N.Trash size={19} />
                <span>{t('board.delete')}</span>
              </button>
            )}
          </div>
        )}

        {/* Your own post that nobody answered yet: say so, so the empty page is not a riddle. */}
        {(thread.length > 0 || waiting) && <hr class="pay-talk__line" />}

        {thread.length > 0 && (
          <section class="pay-talk__thread" aria-label={t('talk.label')}>
            <h3 class="pay-filter__label">{t('talk.title')}</h3>
            <ol class="pay-msgs">
              {thread.map((m) => (
                <li key={m.id} class="pay-msg">
                  <PayPicture m={m} post={post} logo={logo} faceUrl={faceUrl} />
                  <div class="pay-msg__body">
                    <span class="pay-msg__who">
                      <strong>
                        {m.from === 'app'
                          ? appName
                          : post.mine
                            ? t('pay.you')
                            : (post.who ?? post.short ?? t('board.anon'))}
                      </strong>
                      <span>
                        {longWhen(m.at, locale, t)}
                        {m.edited ? ` · ${t('talk.edited')}` : ''}
                      </span>
                    </span>
                    <p class="pay-msg__text">{m.text}</p>
                    {m === yours && !editing && (
                      <span class="pay-msg__actions">
                        <button type="button" class="pay-link" onClick={() => setEditing(m)}>
                          {t('talk.edit')}
                        </button>
                        <button type="button" class="pay-link" onClick={() => void onUnsay(m)}>
                          {t('talk.remove')}
                        </button>
                      </span>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </section>
        )}

        {waiting ? (
          <p class="pay-talk__next">{t('pay.notYet', { app: appName })}</p>
        ) : !editing && yours ? (
          <p class="pay-talk__next">{t('pay.next', { app: appName })}</p>
        ) : !editing && closed && thread.length > 0 ? (
          <p class="pay-talk__next">
            {t(post.status === 'done' ? 'talk.closedDone' : 'talk.closedDeclined', { app: appName })}
          </p>
        ) : null}
      </div>

      {editing ? (
        <PayAnswer
          key={editing.id}
          t={t}
          label={t('talk.changeLast')}
          placeholder={t('talk.placeholder')}
          max={replyMax}
          initial={editing.text}
          editing
          onSend={async (text) => {
            const landed = await onEdit(editing, text);
            if (landed) setEditing(null);
            return landed;
          }}
          onCancel={() => setEditing(null)}
        />
      ) : mayAnswer ? (
        <PayAnswer
          t={t}
          label={t('talk.answerLabel', { app: appName })}
          placeholder={t('pay.writeBack')}
          max={replyMax}
          keep={keep}
          onSend={onSay}
        />
      ) : null}
    </>
  );
}
