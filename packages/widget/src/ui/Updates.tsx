import { useEffect, useState } from 'preact/hooks';
import {
  LINK_MAX,
  UPDATE_TEXT_MAX,
  UPDATE_TITLE_MAX,
  VERSION_MAX,
  cleanCodeLink,
  codeSite,
  cleanVersion,
  type Post,
  type Update,
} from '@pleasenobugs/core';
import type { Client } from '../client.js';
import type { Translate } from '../i18n.js';
import { yoursIn } from '../updates.js';
import { whenLabel } from '../when.js';
import { Badge, KIND, SiteMark } from './PostCard.js';
import { DeleteSheet } from './Sheets.js';
import * as Icon from './icons.js';

/** What an owner writes; the id is minted by whoever sends it. */
export interface UpdateDraft {
  title: string;
  text?: string;
  version?: string;
  link: string;
  posts: string[];
}

/**
 * The updates, read when the page opens, and which one is open: the newest
 * until the reader taps another, or closes it. Shared by both layouts.
 */
export function useUpdates(client: Client, onFail: (error: string) => void) {
  const [list, setList] = useState<Update[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [opened, setOpened] = useState<string | null | undefined>(undefined);
  const openId = opened === undefined ? list?.[0]?.id : opened;

  const load = async () => {
    const res = await client.updates();
    if (res.ok) {
      setList(res.data.updates);
      setFailed(false);
    } else {
      setFailed(true);
    }
  };

  useEffect(() => {
    void load();
  }, [client]);

  /** An owner's delete: gone from the list at once, then read again. */
  const remove = async (u: Update) => {
    setList((l) => (l ? l.filter((x) => x.id !== u.id) : l));
    const res = await client.removeUpdate(u.id);
    if (!res.ok) onFail(res.error);
    void load();
  };

  const toggle = (id: string) => setOpened(id === openId ? null : id);

  return { list, failed, load, remove, openId, toggle };
}

/**
 * An update being written: its fields, what it may fix (a bug or an idea that
 * is not done yet and that anybody can see, the most wanted first), and
 * whether it is ready to publish. Shared by both layouts.
 */
export function useUpdateDraft(posts: Post[]) {
  const [title, setTitle] = useState('');
  const [version, setVersion] = useState('');
  const [link, setLink] = useState('');
  const [text, setText] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [sending, setSending] = useState(false);

  const cleanVer = cleanVersion(version);
  const cleanLink = cleanCodeLink(link);
  const open = posts
    .filter((p) => (p.kind === 'bug' || p.kind === 'idea') && (p.status === 'open' || p.status === 'planned'))
    .filter((p) => !p.hidden && !p.pending && !p.private)
    .sort((a, b) => b.votes - a.votes);
  const ready = !!title.trim() && cleanVer !== null && !!cleanLink && !sending;

  const publish = async (onPublish: (draft: UpdateDraft) => Promise<void>) => {
    if (!ready || !cleanLink) return;
    setSending(true);
    await onPublish({
      title: title.trim(),
      ...(text.trim() ? { text: text.trim() } : {}),
      ...(cleanVer ? { version: cleanVer } : {}),
      link: cleanLink,
      posts: picked,
    });
    setSending(false);
  };

  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  return { title, setTitle, version, setVersion, link, setLink, text, setText, picked, toggle, sending, cleanVer, cleanLink, open, ready, publish };
}

/**
 * The Updates page: what changed in the app, newest first. Anybody's to read,
 * like the board.
 *
 * **A list you open one row of.** Each row says only its version, its date
 * and its title; a tap opens it in place into a card with the few lines, the
 * reader's own post if it fixed one, and the way to GitHub or GitLab. One is
 * open at a time, the newest when the page opens: that is the one a reader
 * came for. Updates since the reader last looked say New. An owner gets a bin
 * in an open one, beside its link, and a + to write one.
 *
 * Read when it opens, and not before: the board already said how many there
 * are, which is all the button needed.
 */
export function Updates({
  client,
  t,
  locale,
  appName,
  owner,
  posts,
  fresh,
  onBack,
  onPublish,
  onFail,
}: {
  client: Client;
  t: Translate;
  locale: string;
  appName: string;
  owner: boolean;
  /** The board's posts: the reader's own an update fixed are found in these, and an owner picks from them. */
  posts: Post[];
  /** How many of the newest updates this reader had not seen yet. */
  fresh: number;
  onBack: () => void;
  /** Answers whether it went through. */
  onPublish: (draft: UpdateDraft) => Promise<boolean>;
  onFail: (error: string) => void;
}) {
  const { list, failed, load, remove: drop, openId, toggle } = useUpdates(client, onFail);
  const [writing, setWriting] = useState(false);
  const [removing, setRemoving] = useState<Update | null>(null);

  const remove = async (u: Update) => {
    setRemoving(null);
    await drop(u);
  };

  if (writing) {
    return (
      <WriteUpdate
        t={t}
        appName={appName}
        posts={posts}
        onBack={() => setWriting(false)}
        onPublish={async (draft) => {
          const sent = await onPublish(draft);
          if (sent) {
            setWriting(false);
            await load();
          }
        }}
      />
    );
  }

  return (
    <>
      <header class="bar">
        <button type="button" class="icon-btn" aria-label={t('board.back')} onClick={onBack}>
          <Icon.Back />
        </button>
        <h2 class="bar__title">{t('updates.title')}</h2>
        {owner ? (
          <button type="button" class="icon-btn" aria-label={t('updates.write')} onClick={() => setWriting(true)}>
            <Icon.Plus />
          </button>
        ) : (
          <span />
        )}
      </header>

      <div class="scroll" style={{ paddingBottom: '24px' }}>
        {failed && !list ? (
          <div class="empty">
            <p>{t('board.loadFailed')}</p>
            <button type="button" class="text-btn" onClick={() => void load()}>
              {t('board.retry')}
            </button>
          </div>
        ) : !list ? (
          <div class="empty" aria-busy="true">
            <span class="spinner" style={{ display: 'inline-block' }} />
          </div>
        ) : list.length === 0 ? (
          <p class="empty">{t(owner ? 'updates.emptyOwner' : 'updates.empty')}</p>
        ) : (
          <ul class="ledger">
            {list.map((u, i) => (
              <UpdateRow
                key={u.id}
                update={u}
                yours={yoursIn(u, posts)}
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

      {removing && (
        <DeleteSheet
          t={t}
          title="updates.deleteTitle"
          note="updates.deleteNote"
          confirm="updates.deleteBtn"
          onConfirm={() => void remove(removing)}
          onClose={() => setRemoving(null)}
        />
      )}
    </>
  );
}

/**
 * One update in the list. Closed, a row: its version, date and New on the
 * left, its title on the right, and the whole row the button that opens it.
 * Open, a card lifted off the list, the rest of it under the title.
 *
 * The button is only the title line, so what is in an open card (its link, an
 * owner's bin) is not inside it; its hit area is stretched over the row's
 * head in CSS, so a tap on the version opens it just the same.
 */
function UpdateRow({
  update,
  yours,
  fresh,
  open,
  t,
  locale,
  onToggle,
  onDelete,
}: {
  update: Update;
  /** The reader's own bugs and ideas it fixed. */
  yours: Post[];
  /** Whether the reader had not seen it yet. */
  fresh: boolean;
  open: boolean;
  t: Translate;
  locale: string;
  onToggle: () => void;
  onDelete?: () => void;
}) {
  const when = whenLabel(update.at, locale);
  // Checked again here, whatever the server sent: a link has to go where it says.
  const href = cleanCodeLink(update.link);
  const site = codeSite(update.link);
  const body = `pnb-update-${update.id}`;

  return (
    <li class={`ledger__row${open ? ' ledger__row--open' : ''}`}>
      <div class="ledger__when">
        {update.version && <span class="ledger__version">{update.version}</span>}
        <span class="ledger__date">{'date' in when ? when.date : t(when.key, when.vars)}</span>
        {fresh && <span class="ledger__new">{t('updates.newOne')}</span>}
      </div>
      <button type="button" class="ledger__head" aria-expanded={open} aria-controls={body} onClick={onToggle}>
        <span class="ledger__title">{update.title}</span>
        <span class="ledger__chevron" aria-hidden="true">
          <Icon.Down />
        </span>
      </button>
      {open && (
        <div class="ledger__body" id={body}>
          {update.text && <p class="ledger__text">{update.text}</p>}
          {yours.map((p) => (
            <div key={p.id} class="ledger__yours">
              <span class="ledger__check" aria-hidden="true">
                <Icon.Done />
              </span>
              <span class="ledger__yours-text">
                <strong>{t(p.kind === 'idea' ? 'news.idea' : 'news.bug')}</strong>
                <span class="ledger__post">{t('updates.yourPost', { text: p.text })}</span>
              </span>
            </div>
          ))}
          {((href && site) || onDelete) && (
            <div class="ledger__actions">
              {href && site && (
                <a class="ledger__link" href={href} target="_blank" rel="noopener noreferrer">
                  <SiteMark site={site} />
                  <span>{t('fix.view', { site })}</span>
                  <Icon.Out size={12} />
                </a>
              )}
              {onDelete && (
                <button type="button" class="icon-btn ledger__bin" aria-label={t('updates.delete')} onClick={onDelete}>
                  <Icon.Trash />
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </li>
  );
}

/**
 * An owner writing an update: a title, a version, the link, a few lines, and
 * which of the board's open bugs and ideas it fixes. Ticking one is the whole
 * of marking it done: it gets this version and link, and its author the news.
 *
 * Publish waits for a title and a link that really is on GitHub or GitLab, and says
 * so under the link rather than after a round trip.
 */
function WriteUpdate({
  t,
  appName,
  posts,
  onBack,
  onPublish,
}: {
  t: Translate;
  appName: string;
  posts: Post[];
  onBack: () => void;
  onPublish: (draft: UpdateDraft) => Promise<void>;
}) {
  // What an update can fix: a bug or an idea that is not done yet, and that
  // anybody can see, so never a private one. The most wanted first.
  const { title, setTitle, version, setVersion, link, setLink, text, setText, picked, toggle, sending, cleanVer, cleanLink, open, ready, publish: send } =
    useUpdateDraft(posts);
  const publish = () => send(onPublish);

  return (
    <>
      <header class="bar">
        <button type="button" class="icon-btn" aria-label={t('board.back')} onClick={onBack}>
          <Icon.Back />
        </button>
        <h2 class="bar__title">{t('updates.write')}</h2>
        <span />
      </header>

      <div class="scroll" style={{ paddingBottom: '24px' }}>
        <div class="compose">
          <p class="public" style={{ marginTop: 0 }}>
            {t('board.public', { app: appName })}
          </p>

          <label class="label" for="pnb-update-title">
            {t('updates.titleLabel')}
          </label>
          <input
            id="pnb-update-title"
            class="input"
            value={title}
            maxLength={UPDATE_TITLE_MAX}
            placeholder={t('updates.titlePlaceholder')}
            onInput={(e) => setTitle((e.target as HTMLInputElement).value)}
          />

          <label class="label" for="pnb-update-version">
            {t('fix.version')}
          </label>
          <input
            id="pnb-update-version"
            class="input"
            value={version}
            maxLength={VERSION_MAX}
            placeholder="1.4.2"
            autocomplete="off"
            aria-invalid={cleanVer === null}
            onInput={(e) => setVersion((e.target as HTMLInputElement).value)}
          />
          {cleanVer === null && <p class="note note--bad">{t('fix.versionBad')}</p>}

          <label class="label" for="pnb-update-link">
            {t('updates.link')}
          </label>
          <input
            id="pnb-update-link"
            class="input"
            type="url"
            inputMode="url"
            value={link}
            maxLength={LINK_MAX}
            placeholder="github.com/…/releases/tag/v1.4.2"
            autocomplete="off"
            aria-invalid={cleanLink === null}
            onInput={(e) => setLink((e.target as HTMLInputElement).value)}
          />
          <p class={`note${cleanLink === null ? ' note--bad' : ''}`}>
            {t(cleanLink === null ? 'fix.linkBad' : 'updates.linkNote')}
          </p>

          <label class="label" for="pnb-update-text">
            {t('updates.textLabel')}
          </label>
          <textarea
            id="pnb-update-text"
            class="field"
            style={{ minHeight: '96px' }}
            value={text}
            maxLength={UPDATE_TEXT_MAX}
            placeholder={t('updates.textPlaceholder', { app: appName })}
            onInput={(e) => setText((e.target as HTMLTextAreaElement).value)}
          />

          <span class="label">{t('updates.fixes')}</span>
          {open.length === 0 ? (
            <p class="note">{t('updates.fixesNone')}</p>
          ) : (
            <>
              <ul class="picks">
                {open.map((p) => (
                  <li key={p.id}>
                    <label class="pick">
                      <input type="checkbox" checked={picked.includes(p.id)} onChange={() => toggle(p.id)} />
                      <Badge tone={p.kind} icon={KIND[p.kind].icon} label={t(KIND[p.kind].label)} />
                      <span class="pick__text">{p.text}</span>
                    </label>
                  </li>
                ))}
              </ul>
              <p class="note">{t('updates.fixesNote')}</p>
            </>
          )}

          <div class="send">
            <button type="button" class="btn" disabled={!ready} onClick={() => void publish()}>
              {sending ? <span class="spinner" /> : t('updates.publish')}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
