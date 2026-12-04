/**
 * What the Updates page works out from the board before it draws a row: which
 * updates are new to this reader, and which of their own posts an update
 * fixed or built.
 */
import type { Post, Update } from '@pleasenobugs/core';

/**
 * The reader's own bugs and ideas that `update` fixed or built, in the order
 * the update names them. Only posts the board still sends count, and only
 * with `mine`, which a reader has only once they signed in.
 */
export function yoursIn(update: Update, posts: Post[]): Post[] {
  const byId = new Map(posts.map((p) => [p.id, p]));
  return update.posts
    .map((id) => byId.get(id))
    .filter((p): p is Post => !!p && p.mine && (p.kind === 'bug' || p.kind === 'idea'));
}

/**
 * How many of the newest updates are new to this reader: the ones that came
 * since this browser last opened the page. Never any for an owner, who wrote
 * them.
 */
export function freshCount(total: number, seen: number, owner: boolean): number {
  return owner ? 0 : Math.max(0, total - seen);
}
