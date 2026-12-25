/**
 * A person's posts on this board, in the Nimiq Pay style (`theme="nimiq-pay"`).
 * From the owner's Figma design ("📱 Widget · Nimiq Pay", Flow 9, 9.2 Their
 * posts): "Posts", "Only on Demo app" under it, the person like Settings
 * shows you (identicon, name, how many of each and since when), then their
 * posts as the board's rows, newest first.
 *
 * Which posts, and why only those, is Person.tsx.
 */
import type { Post, PostKind } from '@pleasenobugs/core';
import type { Translate } from '../i18n.js';
import { Face } from './Face.js';
import { PayHeader, PayRow } from './Pay.js';
import { personLines, personPosts } from './Person.js';

export function PayPerson({
  t,
  locale,
  appName,
  face,
  posts,
  kinds,
  faceUrl,
  onBack,
  onClose,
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
  faceUrl: (code: string) => string;
  onBack: () => void;
  onClose?: () => void;
  /** Opens a post's own page, or for an owner the page where they answer it. */
  onOpen: (post: Post) => void;
  /** Absent on a read-only board. */
  onVote?: (post: Post, up: boolean) => void;
}) {
  const theirs = personPosts(posts, face, kinds);
  const { name, counts, since } = personLines(theirs, t, locale);
  return (
    <>
      <PayHeader title={t('person.title')} sub={t('person.only', { app: appName })} t={t} onBack={onBack} onClose={onClose} />
      <div class="scroll pay-scroll pay-person">
        <div class="pay-settings__who pay-person__who">
          <Face code={face} src={faceUrl(face) || undefined} size={64} />
          <strong class="pay-settings__name">{name}</strong>
          {counts && <span class="pay-person__line">{counts}</span>}
          {since && <span class="pay-person__line">{since}</span>}
        </div>
        {theirs.length ? (
          <ul class="pay-list">
            {theirs.map((post) => (
              <PayRow
                key={post.id}
                post={post}
                t={t}
                locale={locale}
                onOpen={() => onOpen(post)}
                onVote={onVote ? (up) => onVote(post, up) : undefined}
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
