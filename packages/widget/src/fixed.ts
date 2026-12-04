/**
 * The note on top of the board for whoever reported something that is now
 * done: which of the reader's own posts it is about. Worked out from the
 * board, which already says which posts are theirs, so it costs no request
 * and tells the server nothing.
 */
import type { Post } from '@pleasenobugs/core';

/** One note: the reader's bugs that are fixed, or their ideas that are built. */
export interface FixedNote {
  kind: 'bug' | 'idea';
  /** The one the note shows: the newest. */
  newest: Post;
  /** Every post the note stands for, newest first: `newest` and the ones peeking out under it. */
  posts: Post[];
}

/**
 * The notes to show, bugs first: one for the reader's own bugs that are
 * fixed and one for their ideas that are built, each leaving out the posts
 * in `seen`, and none for a kind with nothing new.
 */
export function fixedNotes(posts: Post[], seen: readonly string[]): FixedNote[] {
  const notes: FixedNote[] = [];
  for (const kind of ['bug', 'idea'] as const) {
    const done = posts
      .filter((p) => p.mine && p.kind === kind && p.status === 'done' && !seen.includes(p.id))
      .sort((a, b) => b.at - a.at);
    if (done.length) notes.push({ kind, newest: done[0], posts: done });
  }
  return notes;
}

/** A version as the note writes it, after its "v": a "v" the developer typed is not doubled. */
export function bareVersion(version: string): string {
  return version.replace(/^v(?=\d)/i, '');
}
