import { identiconCode, latestReply, shortAddress, shownThread, type Post, type Project, type PublicProject } from '@pleasenobugs/core';
import type { PostRow, PostWithVotes } from './store.js';

/**
 * Whether a wallet that does not own the board may see this post at all, or
 * a stranger when `reader` is null. A hidden post is gone for everybody, its
 * author included. One waiting for approval, and one sent privately to the
 * owners, is its author's alone. Owners see everything and never ask.
 */
export function mayRead(row: Pick<PostRow, 'author' | 'hidden' | 'pending' | 'private'>, reader: string | null): boolean {
  if (row.hidden) return false;
  if (!row.pending && !row.private) return true;
  return reader !== null && row.author === reader;
}

/** What `olderReviews` needs to know about a stored post. */
type ReviewRow = Pick<PostRow, 'id' | 'author' | 'anon' | 'kind' | 'at' | 'hidden' | 'pending' | 'private'>;

/**
 * The reviews whose author wrote a newer one since, by id: only each
 * person's newest review counts, and only that one is on the board.
 *
 * A review is replaced only by a newer one everybody can see, so writing one
 * that waits for approval, or one an owner took off, leaves the last one
 * standing. And only by one of the same kind of author as others see them: a
 * named review by a newer named one, an anonymous one by a newer anonymous
 * one. Otherwise a named review marked older with no newer named one beside
 * it would point at the anonymous review that replaced it.
 *
 * @example
 * // Mila's 3 stars in May, then her 5 in June: May's is older.
 * olderReviews([may, june])   // → Set { may.id }
 */
export function olderReviews(rows: ReviewRow[]): Set<string> {
  const newest = new Map<string, ReviewRow>();
  const reviews = rows.filter((row) => row.kind === 'review');
  for (const row of reviews) {
    if (!mayRead(row, null)) continue;
    const key = `${row.anon ? 'anon' : 'named'}|${row.author}`;
    const best = newest.get(key);
    if (!best || row.at > best.at || (row.at === best.at && row.id > best.id)) newest.set(key, row);
  }
  const out = new Set<string>();
  for (const row of reviews) {
    const best = newest.get(`${row.anon ? 'anon' : 'named'}|${row.author}`);
    if (best && best !== row && (best.at > row.at || (best.at === row.at && best.id > row.id))) out.add(row.id);
  }
  return out;
}

/**
 * Trim a stored post down to what one reader may have.
 *
 * Everything left out is the point: the author's whole address never leaves,
 * named or not, and neither does the list of who voted. A post that is not
 * anonymous carries the author's identicon: the picture, as a code that cannot
 * be turned back into the address, and, when they chose no name, the address
 * cut short (`NQ12 … AB34`) so others can tell them apart. A reader learns
 * only whether they wrote it and whether they voted.
 *
 * @param row     the stored post with its vote count
 * @param reader  the wallet asking, normalised, or null for a stranger
 * @param name    the author's display name, if they have one
 * @param owner   whether the reader owns the project, which adds the
 *                owner-only fields
 * @param older   a review whose author wrote a newer one (`olderReviews`)
 *
 * @example
 * // An anonymous post keeps its text and loses its author entirely:
 * toVisible({ ...row, anon: true }, someoneElse, 'Fons', false).who   // → undefined
 */
export function toVisible(
  row: PostWithVotes,
  reader: string | null,
  name: string | undefined,
  owner: boolean,
  older = false,
): Post {
  const out: Post = {
    id: row.id,
    kind: row.kind,
    text: row.text,
    at: row.at,
    status: row.status,
    votes: row.votes,
    voted: row.voted,
    mine: reader !== null && row.author === reader,
  };
  if (!row.anon) {
    // A name if they chose one; else the address cut short, so a post that
    // is not anonymous is still somebody others can tell apart.
    if (name) out.who = name;
    else out.short = shortAddress(row.author);
    out.face = identiconCode(row.author);
  }
  // A message an owner took off the board is gone for everybody else, its
  // author included, like a hidden post. Owners get it, marked, to put back.
  const thread = owner ? (row.thread ?? []) : shownThread(row.thread);
  if (thread.length) out.thread = thread;
  // What widgets from before conversations read: the app's latest word.
  const reply = latestReply(row.thread);
  if (reply) out.reply = reply;
  // Only ever stored on a done post; checked again so a fix can never be
  // read as a promise on something still open.
  if (row.fix && row.status === 'done') out.fix = row.fix;
  if (row.rating !== undefined) out.rating = row.rating;
  if (older && row.kind === 'review') out.older = true;
  // A screenshot on the board is the board's, like the text under it. Any
  // other one, and who sees it, is for owners only.
  if (row.shot === 'board') out.shot = true;
  // Only its author and the owners ever receive a waiting post; this says why
  // nobody else can see it yet.
  if (row.pending && (owner || out.mine)) out.pending = true;
  // Likewise a private post, which only ever reaches the same two.
  if (row.private && (owner || out.mine)) out.private = true;
  if (owner) {
    if (row.context && Object.keys(row.context).length) out.context = row.context;
    if (row.hidden) out.hidden = true;
    if (row.shot) {
      out.shot = true;
      out.shotFor = row.shot;
    }
  }
  return out;
}

/** What a stranger may know about a project. Owners and origins stay in. */
export function publicProject(p: Project): PublicProject {
  return { id: p.id, name: p.name, rules: p.rules };
}
