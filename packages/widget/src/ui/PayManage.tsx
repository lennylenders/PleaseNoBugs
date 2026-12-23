/**
 * An owner answering a post, in the Nimiq Pay style (`theme="nimiq-pay"`).
 * From the owner's Figma design ("📱 Widget · Nimiq Pay", 7.2 Answer this
 * and 8.6 The developer answers).
 *
 * The same page as Manage.tsx, by the same rules and with the same one save
 * (`useManage`): a grey note on a private post, the post as its row, the
 * device it was sent from, the screenshot, where it stands as chips, the fix,
 * the conversation, your answer, Save. Under Save, in words, Take it off the
 * board: at once, without the rest, for a post that should not be up.
 *
 * The fix's two fields are always there for a bug or an idea: typing in one
 * makes it Fixed, and picking another status empties them, so what is saved
 * is always what is shown.
 */
import { LINK_MAX, VERSION_MAX, type Message, type Post } from '@pleasenobugs/core';
import type { Translate } from '../i18n.js';
import { STATUSES, useManage, useShot, type ManageChange } from './Manage.js';
import { statusLabel } from './PostCard.js';
import { PayHeader, PayRow, longWhen, shortWhen } from './Pay.js';
import { PayPicture } from './PayTalk.js';
import * as N from './nimiq-icons.js';

/** The host a post came from, as people say it. */
const HOSTS: Record<string, string> = { 'nimiq-pay': 'Nimiq Pay', browser: 'Browser' };

export function PayManage({
  t,
  post,
  appName,
  locale,
  replyMax,
  logo,
  faceUrl,
  loadShot,
  onVote,
  onSave,
  onHideMessage,
  onBack,
  onPerson,
  onClose,
}: {
  t: Translate;
  post: Post;
  appName: string;
  locale: string;
  replyMax: number;
  /** The board's logo, before the app's messages. */
  logo?: string | null;
  /** Where the server draws an identicon. */
  faceUrl: (code: string) => string;
  /** Fetches the screenshot, for a post that has one. */
  loadShot: () => Promise<Blob | null>;
  /** Absent on a private post: nobody votes on what is not on the board. */
  onVote?: (up: boolean) => void;
  onSave: (change: ManageChange) => void;
  /** Takes an author's message off the board, or puts it back. */
  onHideMessage: (m: Message, hidden: boolean) => void;
  onBack: () => void;
  /** Opens its author's page: absent on an anonymous post. */
  onPerson?: () => void;
  onClose?: () => void;
}) {
  const m = useManage(post);
  const shot = useShot(post.shot ? loadShot : null);
  const who = post.who ?? post.short;
  const fixable = post.kind !== 'review';
  const context = post.context ? Object.entries(post.context) : [];

  // Whose it is, then when: "Mila's bug · 3d".
  const whose = post.mine
    ? t(post.kind === 'idea' ? 'pay.yourIdea' : post.kind === 'review' ? 'pay.yourReview' : 'pay.yourBug')
    : who
      ? t(post.kind === 'idea' ? 'pay.whoseIdea' : post.kind === 'review' ? 'pay.whoseReview' : 'pay.whoseBug', { who })
      : t(post.kind === 'idea' ? 'board.kindIdea' : post.kind === 'review' ? 'board.kindReview' : 'board.kindBug');

  /** Typing a fix makes it Fixed; the fields belong to that status. */
  const fix = (set: (v: string) => void, value: string) => {
    set(value);
    if (value.trim()) m.setStatus('done');
  };

  return (
    <>
      <PayHeader
        title={t('board.manage')}
        sub={`${whose} · ${shortWhen(post.at, locale, t)}`}
        t={t}
        onBack={onBack}
        onClose={onClose}
      />
      <div class="scroll pay-write">
        <div class="pay-write__body pay-manage">
          <div class="pay-manage__post">
            {post.private && (
              <p class="pay-note">
                <N.Lock size={16} />
                <span>{t('pay.privateAnswer', { who: who ?? t('talk.author') })}</span>
              </p>
            )}
            <ul class="pay-list">
              <PayRow
                post={post}
                t={t}
                locale={locale}
                onVote={onVote}
                faceUrl={post.face ? faceUrl(post.face) : undefined}
                onPerson={onPerson}
              />
            </ul>
            {context.length > 0 && (
              <p class="pay-device" title={context.map(([k, v]) => `${k}: ${v}`).join('\n')}>
                {t('pay.sentWith', { what: context.map(([k, v]) => (k === 'host' ? (HOSTS[v] ?? v) : v)).join(' · ') })}
              </p>
            )}
            {post.shot && (
              <figure class="pay-manage__shot">
                {shot === 'loading' ? (
                  <span class="spinner" />
                ) : shot === 'failed' ? (
                  <figcaption>{t('board.shotGone')}</figcaption>
                ) : (
                  shot && (
                    <a href={shot} target="_blank" rel="noopener">
                      <img src={shot} alt={t('board.shot')} />
                    </a>
                  )
                )}
                {shot !== 'failed' && (
                  <figcaption>
                    {t(m.shotWho)} {t('board.shotGoes')}
                  </figcaption>
                )}
                {m.switchable && (
                  <button type="button" class="pay-small" aria-pressed={m.shotOff} onClick={() => m.setShotOff(!m.shotOff)}>
                    {t(m.shotOff ? 'board.shotOn' : 'board.shotOff')}
                  </button>
                )}
              </figure>
            )}
          </div>

          {fixable && (
            <div class="pay-form__field">
              <span class="pay-filter__label" id="pnb-pay-status">
                {t('pay.status')}
              </span>
              <div class="pay-seg pay-seg--status" role="radiogroup" aria-labelledby="pnb-pay-status">
                {STATUSES.map((s) => (
                  <button
                    key={s.status}
                    type="button"
                    role="radio"
                    aria-checked={m.status === s.status}
                    class="pay-seg__opt"
                    onClick={() => {
                      m.setStatus(s.status);
                      if (s.status !== 'done') {
                        m.setVersion('');
                        m.setLink('');
                      }
                    }}
                  >
                    {t(statusLabel({ kind: post.kind, status: s.status }, s.label))}
                  </button>
                ))}
              </div>
            </div>
          )}

          {fixable && (
            <div class="pay-form__field">
              <span class="pay-filter__label">{t('pay.fix')}</span>
              <input
                class="pay-input"
                value={m.version}
                maxLength={VERSION_MAX}
                placeholder={t('pay.fixVersion')}
                aria-label={t('fix.version')}
                autocomplete="off"
                aria-invalid={m.fixing && m.cleanVer === null}
                onInput={(e) => fix(m.setVersion, (e.target as HTMLInputElement).value)}
              />
              {m.fixing && m.cleanVer === null && <span class="pay-form__note pay-form__note--bad">{t('fix.versionBad')}</span>}
              <input
                class="pay-input"
                type="url"
                inputMode="url"
                value={m.link}
                maxLength={LINK_MAX}
                placeholder={t('pay.fixLink')}
                aria-label={t('fix.link')}
                autocomplete="off"
                aria-invalid={m.fixing && m.cleanLink === null}
                onInput={(e) => fix(m.setLink, (e.target as HTMLInputElement).value)}
              />
              {m.fixing && m.cleanLink === null && <span class="pay-form__note pay-form__note--bad">{t('fix.linkBad')}</span>}
            </div>
          )}

          {m.thread.length > 0 && (
            <section class="pay-form__field" aria-label={t('talk.label')}>
              <h3 class="pay-filter__label">{t('talk.title')}</h3>
              <ol class="pay-msgs">
                {m.thread.map((msg) => (
                  <li key={msg.id} class={`pay-msg${msg.hidden ? ' pay-msg--hidden' : ''}`}>
                    <PayPicture m={msg} post={post} logo={logo} faceUrl={faceUrl} />
                    <div class="pay-msg__body">
                      <span class="pay-msg__who">
                        <strong>{msg.from === 'app' ? appName : (who ?? t('board.anon'))}</strong>
                        <span>
                          {longWhen(msg.at, locale, t)}
                          {msg.edited ? ` · ${t('talk.edited')}` : ''}
                        </span>
                      </span>
                      <p class="pay-msg__text">{msg.text}</p>
                      {msg.from === 'author' ? (
                        <span class="pay-msg__actions">
                          <button type="button" class="pay-link" onClick={() => onHideMessage(msg, !msg.hidden)}>
                            {t(msg.hidden ? 'talk.unhide' : 'talk.hide')}
                          </button>
                        </span>
                      ) : msg === m.appLast && post.kind !== 'review' ? (
                        <span class="pay-msg__actions">
                          <button
                            type="button"
                            class="pay-link"
                            aria-pressed={m.editing === msg}
                            onClick={() => {
                              const on = m.editing !== msg;
                              m.setEditing(on ? msg : null);
                              m.setMessage(on ? msg.text : '');
                            }}
                          >
                            {t(m.editing === msg ? 'board.cancel' : 'talk.edit')}
                          </button>
                        </span>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          )}

          <label class="pay-form__field">
            <span class="pay-filter__label">
              {t(m.editing && post.kind !== 'review' ? 'talk.changeLast' : 'board.replyLabel')}
            </span>
            <textarea
              class="pay-field"
              value={m.message}
              maxLength={replyMax}
              placeholder={post.mine || !who ? t('board.replyPlaceholder') : t('talk.writeTo', { who })}
              onInput={(e) => m.setMessage((e.target as HTMLTextAreaElement).value)}
            />
            {post.private
              ? !post.mine && <span class="pay-form__note">{t('private.answerHint', { who: who ?? t('talk.author') })}</span>
              : fixable &&
                !post.mine && (
                  <span class="pay-form__note">{who ? t('talk.gets', { who }) : t('pay.authorGets')}</span>
                )}
          </label>

          {/* Approving comes first on a waiting post: it is what the post is waiting for. */}
          {post.pending && (
            <div class="pay-setting">
              <span class="pay-setting__text" id="pnb-pay-approve">
                <strong>{t('pay.approve')}</strong>
                <span>{t('pay.approveNote')}</span>
              </span>
              <button
                type="button"
                role="switch"
                class="switch"
                aria-checked={m.approved}
                aria-labelledby="pnb-pay-approve"
                onClick={() => m.setApproved(!m.approved)}
              />
            </div>
          )}
        </div>

        <div class="pay-write__foot pay-actions">
          <button type="button" class="pay-button pay-button--big" disabled={m.wrong} onClick={() => onSave(m.change())}>
            {t('board.save')}
          </button>
          {/* A private post never was on the board, so there is nothing to take off. */}
          {!post.private && (
            <button
              type="button"
              class="pay-button--text"
              onClick={() => onSave({ status: post.status, hidden: !post.hidden })}
            >
              {t(post.hidden ? 'pay.putBack' : 'pay.takeOff')}
            </button>
          )}
        </div>
      </div>
    </>
  );
}
