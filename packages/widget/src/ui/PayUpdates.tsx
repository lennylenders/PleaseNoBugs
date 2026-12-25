/**
 * The Updates page in the Nimiq Pay style (`theme="nimiq-pay"`): what changed
 * in the app, the way Nimiq Pay shows its own changelog. From the owner's
 * Figma design ("📱 Widget · Nimiq Pay", 5.4 Updates and 7.3 New update).
 *
 * The same list as Updates.tsx, by the same rules (`useUpdates`,
 * `useUpdateDraft`): one update open at a time, the newest when the page
 * opens; the others as rows with the version in Fira Mono and a light blue
 * New on what the reader had not seen. An owner writes one with New update
 * at the foot, and deletes one from its open card.
 */
import { LINK_MAX, UPDATE_TEXT_MAX, UPDATE_TITLE_MAX, VERSION_MAX, type Post, type Update } from '@pleasenobugs/core';
import { useState } from 'preact/hooks';
import type { Client } from '../client.js';
import type { Translate } from '../i18n.js';
import { bareVersion } from '../fixed.js';
import { yoursIn } from '../updates.js';
import { CodeLink } from './PostCard.js';
import { KIND_TAG, PayEmpty, PayHeader, PayTag, longWhen } from './Pay.js';
import { PayDeleteSheet } from './PayTalk.js';
import { useUpdateDraft, useUpdates, type UpdateDraft } from './Updates.js';
import * as N from './nimiq-icons.js';

export function PayUpdates({
  client,
  t,
  locale,
  appName,
  owner,
  posts,
  none,
  fresh,
  onBack,
  onClose,
  onPublish,
  onFail,
}: {
  client: Client;
  t: Translate;
  locale: string;
  appName: string;
  owner: boolean;
  /** The board's posts: what an update fixed is counted in these, and an owner picks from them. */
  posts: Post[];
  /** The board said there are none, so the page says so at once instead of loading first. */
  none: boolean;
  /** How many of the newest updates this reader had not seen yet. */
  fresh: number;
  onBack: () => void;
  onClose?: () => void;
  /** Answers whether it went through. */
  onPublish: (draft: UpdateDraft) => Promise<boolean>;
  onFail: (error: string) => void;
}) {
  const { list, failed, load, remove, openId, toggle } = useUpdates(client, onFail);
  const [writing, setWriting] = useState(false);
  const [removing, setRemoving] = useState<Update | null>(null);

  if (writing) {
    return (
      <PayWriteUpdate
        t={t}
        posts={posts}
        appName={appName}
        onBack={() => setWriting(false)}
        onClose={onClose}
        onPublish={async (draft) => {
          if (await onPublish(draft)) {
            setWriting(false);
            await load();
          }
        }}
      />
    );
  }

  return (
    <>
      <PayHeader
        title={t('updates.title')}
        sub={appName ? t('pay.updatesSub', { app: appName }) : t('pay.updatesSubPlain')}
        t={t}
        onBack={onBack}
        onClose={onClose}
      />
      <div class="scroll pay-scroll pay-updates">
        {failed && !list ? (
          <PayEmpty
            tone="warn"
            icon={<N.Offline size={28} />}
            title={t('pay.failedTitle')}
            text={t('pay.failedText')}
            action={{ label: t('board.retry'), onClick: () => void load() }}
          />
        ) : !list && !none ? (
          <div class="empty" aria-busy="true">
            <span class="spinner" style={{ display: 'inline-block' }} />
          </div>
        ) : !list?.length ? (
          <PayEmpty
            icon={<N.Updates size={28} />}
            title={t('pay.updatesNone')}
            text={
              owner
                ? t('pay.updatesEmptyOwner')
                : appName
                  ? t('pay.updatesEmpty', { app: appName })
                  : t('pay.updatesEmptyPlain')
            }
          />
        ) : (
          <ul class="pay-updates__list">
            {list.map((u, i) => (
              <PayUpdate
                key={u.id}
                update={u}
                posts={posts}
                fresh={i < fresh}
                open={u.id === openId}
                t={t}
                locale={locale}
                onToggle={() => toggle(u.id)}
                onDelete={owner ? () => setRemoving(u) : undefined}
              />
            ))}
          </ul>
        )}
      </div>

      {owner && (
        <div class="pay-write__foot pay-updates__foot">
          <button type="button" class="pay-button pay-button--big" onClick={() => setWriting(true)}>
            <N.Plus size={20} />
            {t('updates.write')}
          </button>
        </div>
      )}

      {removing && (
        <PayDeleteSheet
          t={t}
          title="updates.deleteTitle"
          note="updates.deleteNote"
          confirm="updates.deleteBtn"
          onConfirm={() => {
            setRemoving(null);
            void remove(removing);
          }}
          onClose={() => setRemoving(null)}
        />
      )}
    </>
  );
}

/**
 * One update. Open, like Nimiq Pay's newest changelog entry: "Version 1.4.2"
 * and its date, the title, the few lines, what it fixed as counted tags, the
 * reader's own post if it was one of them, and the way to GitHub or GitLab.
 * Closed, a row: the version, the title over the date, New, a chevron.
 */
function PayUpdate({
  update,
  posts,
  fresh,
  open,
  t,
  locale,
  onToggle,
  onDelete,
}: {
  update: Update;
  posts: Post[];
  fresh: boolean;
  open: boolean;
  t: Translate;
  locale: string;
  onToggle: () => void;
  onDelete?: () => void;
}) {
  const when = longWhen(update.at, locale, t);
  const version = update.version ? bareVersion(update.version) : '';
  const body = `pnb-pay-update-${update.id}`;
  const fixed = update.posts.map((id) => posts.find((p) => p.id === id)).filter((p): p is Post => !!p);
  const bugs = fixed.filter((p) => p.kind === 'bug').length;
  const ideas = fixed.filter((p) => p.kind === 'idea').length;
  const yours = yoursIn(update, posts);
  const isNew = fresh && <span class="pay-new">{t('updates.newOne')}</span>;

  if (!open) {
    return (
      <li class="pay-update">
        <button type="button" class="pay-update__row" aria-expanded={false} aria-controls={body} onClick={onToggle}>
          {version && <span class="pay-update__pill">{version}</span>}
          <span class="pay-update__text">
            <strong>{update.title}</strong>
            <span>{when}</span>
          </span>
          {isNew}
          <N.ChevronRight size={20} />
        </button>
      </li>
    );
  }

  return (
    <li class="pay-update pay-update--open">
      <button type="button" class="pay-update__head" aria-expanded aria-controls={body} onClick={onToggle}>
        <strong>{version ? t('pay.version', { version }) : update.title}</strong>
        <span>{when}</span>
        {isNew}
      </button>
      <div class="pay-update__body" id={body}>
        {version && <p class="pay-update__title">{update.title}</p>}
        {update.text && <p class="pay-update__lines">{update.text}</p>}
        {(bugs > 0 || ideas > 0) && (
          <p class="pay-update__fixed">
            {bugs > 0 && (
              <PayTag tone="bug" icon={KIND_TAG.bug.icon} label={bugs === 1 ? t('pay.bugFixed') : t('pay.bugsFixed', { n: bugs })} />
            )}
            {ideas > 0 && (
              <PayTag
                tone="idea"
                icon={KIND_TAG.idea.icon}
                label={ideas === 1 ? t('pay.ideaBuilt') : t('pay.ideasBuilt', { n: ideas })}
              />
            )}
          </p>
        )}
        {yours.map((p) => (
          <p key={p.id} class="pay-update__yours">
            <span class="pay-tag__disc pay-tag__disc--done" aria-hidden="true">
              <N.Check size={13} />
            </span>
            <span>
              <strong>{t(p.kind === 'idea' ? 'news.idea' : 'news.bug')}</strong> {t('updates.yourPost', { text: p.text })}
            </span>
          </p>
        ))}
        <div class="pay-talk__tools">
          <CodeLink href={update.link} t={t} />
          {onDelete && (
            <button type="button" class="pay-talk__delete" onClick={onDelete}>
              <N.Trash size={19} />
              <span>{t('updates.deleteBtn')}</span>
            </button>
          )}
        </div>
      </div>
    </li>
  );
}

/**
 * An owner writing an update, as Nimiq Pay's form: the version, the title,
 * what changed, the link, and which open bugs and ideas it fixes as rows to
 * tick. Ticking one is the whole of marking it done. Publish waits for a
 * title and a link that really is on GitHub or GitLab, and says so under the
 * link rather than after a round trip.
 */
function PayWriteUpdate({
  t,
  posts,
  appName,
  onBack,
  onClose,
  onPublish,
}: {
  t: Translate;
  posts: Post[];
  appName: string;
  onBack: () => void;
  onClose?: () => void;
  onPublish: (draft: UpdateDraft) => Promise<void>;
}) {
  const d = useUpdateDraft(posts);
  return (
    <>
      <PayHeader title={t('updates.write')} sub={t('pay.writeSub')} t={t} onBack={onBack} onClose={onClose} />
      <div class="scroll pay-write">
        <div class="pay-write__body pay-form">
          <label class="pay-form__field">
            <span class="pay-filter__label">{t('fix.version')}</span>
            <input
              class="pay-input"
              value={d.version}
              maxLength={VERSION_MAX}
              placeholder="1.4.2"
              autocomplete="off"
              aria-invalid={d.cleanVer === null}
              onInput={(e) => d.setVersion((e.target as HTMLInputElement).value)}
            />
            {d.cleanVer === null && <span class="pay-form__note pay-form__note--bad">{t('fix.versionBad')}</span>}
          </label>
          <label class="pay-form__field">
            <span class="pay-filter__label">{t('updates.titleLabel')}</span>
            <input
              class="pay-input"
              value={d.title}
              maxLength={UPDATE_TITLE_MAX}
              placeholder={t('updates.titlePlaceholder')}
              onInput={(e) => d.setTitle((e.target as HTMLInputElement).value)}
            />
          </label>
          <label class="pay-form__field">
            <span class="pay-filter__label">{t('updates.textLabel')}</span>
            <textarea
              class="pay-field"
              value={d.text}
              maxLength={UPDATE_TEXT_MAX}
              placeholder={t('updates.textPlaceholder', { app: appName })}
              onInput={(e) => d.setText((e.target as HTMLTextAreaElement).value)}
            />
          </label>
          <label class="pay-form__field">
            <span class="pay-filter__label">{t('updates.link')}</span>
            <input
              class="pay-input"
              type="url"
              inputMode="url"
              value={d.link}
              maxLength={LINK_MAX}
              placeholder="github.com/…/releases/tag/v1.4.2"
              autocomplete="off"
              aria-invalid={d.cleanLink === null}
              onInput={(e) => d.setLink((e.target as HTMLInputElement).value)}
            />
            {d.cleanLink === null && <span class="pay-form__note pay-form__note--bad">{t('fix.linkBad')}</span>}
          </label>

          <div class="pay-form__field">
            <span class="pay-filter__label">{t('pay.fixes')}</span>
            {d.open.length === 0 ? (
              <span class="pay-form__note">{t('updates.fixesNone')}</span>
            ) : (
              <>
                <ul class="pay-picks">
                  {d.open.map((p) => (
                    <li key={p.id}>
                      <label class="pay-pick">
                        <input type="checkbox" checked={d.picked.includes(p.id)} onChange={() => d.toggle(p.id)} />
                        <span class={`pay-tag__disc pay-tag__disc--${p.kind}`} aria-hidden="true">
                          {KIND_TAG[p.kind].icon()}
                        </span>
                        <span class="pay-pick__text">{p.text}</span>
                      </label>
                    </li>
                  ))}
                </ul>
                <span class="pay-form__note">{t('pay.fixesNote')}</span>
              </>
            )}
          </div>
        </div>
        <div class="pay-write__foot">
          <button type="button" class="pay-button pay-button--big" disabled={!d.ready} onClick={() => void d.publish(onPublish)}>
            {d.sending ? <span class="spinner" /> : t('updates.publish')}
          </button>
        </div>
      </div>
    </>
  );
}
