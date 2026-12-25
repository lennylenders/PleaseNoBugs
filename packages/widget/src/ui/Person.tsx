/**
 * A person's posts on this board: what you see after tapping somebody's
 * identicon or name. Who they are, how many bugs, ideas and reviews they
 * wrote here and since when, then those posts, newest first.
 *
 * **Only this board, and only what the board shows.** The posts are the ones
 * the board already has, found by the identicon (`face`), which is never the
 * address: nothing new is asked of the server, so nothing about what the same
 * wallet wrote on another app's board can come along. A private post, one
 * still waiting for approval, one taken off the board and an anonymous one
 * never count: an anonymous post has no identicon to find it by, so tapping
 * one does nothing.
 *
 * An older review (`older`) is here, marked Older: the board shows only each
 * person's newest, and this is where the ones before it stay.
 */
import type { Post, PostKind } from '@pleasenobugs/core';
import type { CopyKey, Translate } from '../i18n.js';
import { sinceLabel } from '../when.js';
import { Face } from './Face.js';
import * as Icon from './icons.js';
import { PostCard } from './PostCard.js';

/** Their posts anybody can see on this board, newest first. */
export function personPosts(posts: Post[], face: string, kinds: PostKind[]): Post[] {
  return posts
    .filter((p) => p.face === face && !p.private && !p.pending && !p.hidden && kinds.includes(p.kind))
    .sort((a, b) => b.at - a.at);
}

const COUNTS: Record<PostKind, [CopyKey, CopyKey]> = {
  bug: ['person.bugOne', 'person.bugMany'],
  idea: ['person.ideaOne', 'person.ideaMany'],
  review: ['person.reviewOne', 'person.reviewMany'],
};

/**
 * Who they are and what they wrote, as the top of their page says it:
 * their name (or address cut short), "1 bug · 1 idea · 2 reviews" with only
 * the kinds they wrote, and "First post 3 months ago".
 */
export function personLines(theirs: Post[], t: Translate, locale: string) {
  const newest = theirs[0];
  const counts = (['bug', 'idea', 'review'] as const)
    .map((kind) => {
      const n = theirs.filter((p) => p.kind === kind).length;
      return n ? t(COUNTS[kind][n === 1 ? 0 : 1], { n }) : null;
    })
    .filter(Boolean)
    .join(' · ');
  const first = theirs.length ? Math.min(...theirs.map((p) => p.at)) : null;
  return {
    name: newest?.who ?? newest?.short ?? '',
    counts,
    since: first === null ? '' : t('person.since', { when: sinceLabel(first, locale) }),
  };
}

/** The page, in the standard layout: the person on top, their cards under it. */
export function Person({
  t,
  locale,
  appName,
  face,
  posts,
  kinds,
  owner,
  faceUrl,
  onBack,
  onOpen,
  onVote,
}: {
  t: Translate;
  locale: string;
  appName: string;
  /** Their identicon's code: who this page is about. */
  face: string;
  /** Everything on the board, as it arrived. */
  posts: Post[];
  kinds: PostKind[];
  /** An owner's tap on a card opens the page where they answer it, as on the board. */
  owner: boolean;
  faceUrl: (code: string) => string;
  onBack: () => void;
  /** Opens a post's own page. */
  onOpen: (post: Post) => void;
  /** Absent on a read-only board. */
  onVote?: (post: Post, up: boolean) => void;
}) {
  const theirs = personPosts(posts, face, kinds);
  const { name, counts, since } = personLines(theirs, t, locale);
  return (
    <>
      <header class="bar">
        <button type="button" class="icon-btn" aria-label={t('board.back')} onClick={onBack}>
          <Icon.Back />
        </button>
        <h2 class="bar__title bar__title--write">{t('person.title')}</h2>
        <span />
      </header>
      <div class="scroll person" style={{ paddingBottom: 'calc(24px + var(--_bottom))' }}>
        <div class="person__who">
          <Face code={face} src={faceUrl(face) || undefined} size={64} />
          <strong class="person__name">{name}</strong>
          {counts && <span class="person__line">{counts}</span>}
          {since && <span class="person__line">{since}</span>}
        </div>
        <h3 class="person__head">{t('person.section', { app: appName })}</h3>
        {theirs.length ? (
          <ul class="list">
            {theirs.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                appName={appName}
                t={t}
                locale={locale}
                onVote={onVote ? (up) => onVote(post, up) : undefined}
                onManage={owner ? () => onOpen(post) : undefined}
                onTalk={() => onOpen(post)}
                faceUrl={post.face ? faceUrl(post.face) : undefined}
              />
            ))}
          </ul>
        ) : (
          <p class="empty">{t('person.none')}</p>
        )}
      </div>
    </>
  );
}
