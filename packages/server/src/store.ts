import type {
  Answer,
  Message,
  PostContext,
  PostFix,
  PostKind,
  PostStatus,
  Project,
  ShotFor,
  ShotType,
  Update,
} from '@pleasenobugs/core';

/**
 * Where a board keeps its rows, behind one interface so the same server runs on
 * an in-memory map, an SQLite file or Postgres.
 *
 * **Every method is async**, even where both shipped stores answer at once,
 * because a database over a network cannot, and an interface that assumed
 * otherwise would have to break the day somebody wrote one.
 *
 * **The awkward operations are the store's job, not the router's.** Voting is
 * the example: done as read-the-post, change-the-list, write-it-back, two votes
 * arriving together lose one. So the interface has `vote()` and leaves it to
 * each store to make that atomic (a primary key in SQL, a single synchronous
 * block in memory). A new store has to pass the shared contract tests in
 * `store.test.ts`, which is the definition of "works".
 *
 * Addresses arrive here already normalised (`normalizeAddress` in core).
 */

/** A post as stored. Votes live apart from it; see {@link Store.vote}. */
export interface PostRow {
  projectId: string;
  id: string;
  /** The author. Stored whether or not it may be shown, never sent anywhere. */
  author: string;
  anon: boolean;
  kind: PostKind;
  text: string;
  at: number;
  status: PostStatus;
  /** The conversation under it, oldest first, hidden messages included. Changed only through {@link Store.setThread}. */
  thread?: Message[];
  /** Done bugs and ideas only. */
  fix?: PostFix;
  hidden?: boolean;
  /** Waiting for an owner's approval: its author and the owners see it, nobody else. */
  pending?: boolean;
  /** Sent to the owners alone: its author and the owners see it, nobody else, ever. */
  private?: boolean;
  context?: PostContext;
  /** Reviews only. */
  rating?: number;
  /**
   * When an owner last set a status on it or wrote under it. Its own field
   * rather than the last message's `at`, because a status moved with nothing
   * written is an answer too. Nothing else touches it, so a vote cannot lift
   * somebody's news, and neither can the author's own answer.
   */
  answeredAt?: number;
}

/** A post plus its vote count and whether one particular reader voted. */
export interface PostWithVotes extends PostRow {
  votes: number;
  voted: boolean;
  /** Who sees its screenshot, when it has one. */
  shot?: ShotFor;
}

/**
 * A screenshot, kept apart from its post so reading a board never loads one.
 * Gone with the post (see `deletePost`).
 */
export interface Shot {
  type: ShotType;
  data: Uint8Array;
  /**
   * Whether its author agreed to everyone seeing it. Stored once and never
   * changed: without it the screenshot is the owners' alone, whatever happens
   * later. An owner taking it off the board is a separate flag.
   */
  board: boolean;
}

/** A stored screenshot, with who sees it now. */
export interface StoredShot extends Shot {
  for: ShotFor;
}

/** Who sees a screenshot, from what its author agreed to and what an owner did. */
export function shotFor(board: boolean, off: boolean): ShotFor {
  return !board ? 'owners' : off ? 'off' : 'board';
}

/** What `updatePost` may change. `null` removes a field. */
export interface PostPatch {
  status?: PostStatus;
  fix?: PostFix | null;
  hidden?: boolean;
  pending?: boolean;
  answeredAt?: number;
}

/** How much one board has had, for telemetry. Hidden posts, those still waiting for approval and private ones are not counted. */
export interface ProjectStats {
  bugs: number;
  ideas: number;
  /** Bugs an owner has marked done: fixed. */
  bugsDone: number;
  /** Ideas an owner has marked done: built. */
  ideasDone: number;
  /** Reviews on the board. */
  reviews: number;
  /** Their average, 1 to 5 to one decimal; null without reviews. */
  stars: number | null;
}

/** The latest telemetry one installation sent about one of its projects. */
export interface TelemetryRow {
  instance: string;
  project: string;
  version: string;
  receivedAt: number;
  bugs: number;
  ideas: number;
  bugsDone: number;
  ideasDone: number;
  /** Null from a server older than 0.6, which did not send reviews. */
  reviews: number | null;
  stars: number | null;
  /** The app's address, when its maker set `PNB_PROJECT_URL`. */
  url: string | null;
}

export interface Store {
  // ---- Projects ----
  getProject(id: string): Promise<Project | null>;
  /** Insert or replace. */
  putProject(project: Project): Promise<void>;
  projectsOwnedBy(address: string): Promise<Project[]>;
  /** Every project on this server. */
  projects(): Promise<Project[]>;
  projectStats(projectId: string): Promise<ProjectStats>;

  // ---- This installation ----
  /** A small key-value table: the installation's own id lives here. */
  getMeta(key: string): Promise<string | null>;
  setMeta(key: string, value: string): Promise<void>;

  // ---- Telemetry received (a collecting server only) ----
  /** Keeps only the latest row per installation and project name. */
  putTelemetry(row: TelemetryRow): Promise<void>;
  telemetry(): Promise<TelemetryRow[]>;

  // ---- Posts ----
  /** Every post on a board, hidden ones included; the router filters. */
  posts(projectId: string, reader: string | null): Promise<PostWithVotes[]>;
  getPost(projectId: string, id: string): Promise<PostRow | null>;
  /**
   * Write a new post **and the author's own vote** in one step, since the
   * number means "how many want this" and the author is one of them, plus its
   * screenshot if it has one. Answers false, writing nothing, when the id is
   * taken.
   */
  createPost(row: PostRow, shot?: Shot): Promise<boolean>;
  updatePost(projectId: string, id: string, patch: PostPatch): Promise<void>;
  /**
   * Replace a post's conversation, **only if it still is `prev`**, and answer
   * whether it did. The router decides whose turn it is from what it read;
   * this makes sure nothing was said in between, so two answers sent at once
   * can never both land after the same question. Empty `next` removes it.
   */
  setThread(projectId: string, id: string, next: Message[], prev: Message[]): Promise<boolean>;
  /** Removes the post, its votes and its screenshot. */
  deletePost(projectId: string, id: string): Promise<void>;
  getShot(projectId: string, postId: string): Promise<StoredShot | null>;
  /**
   * An owner takes a screenshot off the board, or puts it back. Putting back
   * does nothing to one its author never agreed to show: that stays `owners`.
   */
  setShotOff(projectId: string, postId: string, off: boolean): Promise<void>;
  /** Removes a post's screenshot and nothing else. */
  deleteShot(projectId: string, postId: string): Promise<void>;
  /** Whether this wallet has a post of this kind on this board, hidden ones included. */
  hasPostOfKind(projectId: string, author: string, kind: PostKind): Promise<boolean>;
  /** Add or remove one wallet's vote, atomically. Answers the new count. */
  vote(projectId: string, id: string, voter: string, up: boolean): Promise<number>;
  /** How many posts this wallet wrote on this board after `since`. */
  countByAuthorSince(projectId: string, author: string, since: number): Promise<number>;
  /** How many posts anybody wrote on this board after `since`. */
  countSince(projectId: string, since: number): Promise<number>;
  /** This wallet's answered posts, newest answer first, with where each stands and its fix. */
  answersFor(projectId: string, author: string, limit: number): Promise<Answer[]>;

  // ---- Updates ----
  /** A board's updates, newest first, each with every post id it was written with. */
  updates(projectId: string): Promise<Update[]>;
  /** Answers false, writing nothing, when the id is taken. */
  createUpdate(projectId: string, update: Update): Promise<boolean>;
  /** Answers whether there was one. The posts it fixed keep their status and fix. */
  deleteUpdate(projectId: string, id: string): Promise<boolean>;

  // ---- Names, per wallet per project ----
  names(projectId: string, addresses: string[]): Promise<Map<string, string>>;
  /** Empty or undefined clears it. */
  setName(projectId: string, address: string, name: string | undefined): Promise<void>;

  // ---- What an owner has seen ----
  getSeen(projectId: string, owner: string): Promise<number>;
  setSeen(projectId: string, owner: string, at: number): Promise<void>;
}
