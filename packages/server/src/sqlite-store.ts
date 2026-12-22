import { createRequire } from 'node:module';
import type { DatabaseSync as Database, SQLInputValue } from 'node:sqlite';
import type {
  Answer,
  Message,
  PostContext,
  PostFix,
  PostKind,
  PostStatus,
  Project,
  ShotType,
  Update,
} from '@pleasenobugs/core';
import { imageHash, shotFor } from './store.js';
import type {
  ListedReview,
  PostPatch,
  PostRow,
  PostWithVotes,
  ProjectStats,
  Shot,
  Store,
  StoredShot,
  StoredTelemetry,
  TelemetryImage,
  TelemetryImageKind,
  TelemetryRow,
} from './store.js';

/*
 * Loaded through `require` rather than an import, for one reason: Vite (which
 * vitest runs on) strips the `node:` prefix and then does not recognise
 * `sqlite` as a built-in, because it is too new for Vite's list. `require` is
 * never seen by Vite and resolves the same module in production. The type
 * import above is erased, so it has the same problem nowhere.
 */
const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite') as typeof import('node:sqlite');

/**
 * The reviews a board counts, for `posts p` and one project id: each
 * person's newest that everybody can see (see `olderReviews`).
 */
const NEWEST_REVIEWS = `p.project_id = ? AND p.kind = 'review' AND p.rating IS NOT NULL
  AND p.hidden = 0 AND p.pending = 0 AND p.private = 0
  AND NOT EXISTS (
    SELECT 1 FROM posts n
    WHERE n.project_id = p.project_id AND n.author = p.author AND n.anon = p.anon
      AND n.kind = 'review' AND n.hidden = 0 AND n.pending = 0 AND n.private = 0
      AND (n.at > p.at OR (n.at = p.at AND n.id > p.id))
  )`;

/**
 * One SQLite file, which is what a self-hoster wants: no database server, a
 * backup is a file copy.
 *
 * **Built on `node:sqlite`, which ships inside Node 22.13+.** That is the
 * whole reason it was chosen over `better-sqlite3`: a native module has to be
 * compiled on install, and on Windows or a slim container that is where people
 * give up. Node still labels it experimental and prints one warning at start;
 * the API it exposes has been stable since it landed.
 *
 * Its own entry point (`@pleasenobugs/server/sqlite`) so that importing the
 * server for another store never loads it, and never prints that warning.
 *
 * Synchronous underneath, so every method finishes before anything else runs,
 * which is what makes `vote()` and `createPost()` atomic without a transaction
 * spanning an await.
 *
 * @example
 * import { SqliteStore } from '@pleasenobugs/server/sqlite';
 * const store = new SqliteStore('./pleasenobugs.db');   // or ':memory:'
 */
export class SqliteStore implements Store {
  private db: Database;

  constructor(path: string) {
    this.db = new DatabaseSync(path);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;
      CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS projects (id TEXT PRIMARY KEY, data TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS posts (
        project_id  TEXT NOT NULL,
        id          TEXT NOT NULL,
        author      TEXT NOT NULL,
        anon        INTEGER NOT NULL,
        kind        TEXT NOT NULL,
        text        TEXT NOT NULL,
        at          INTEGER NOT NULL,
        status      TEXT NOT NULL,
        reply_text  TEXT,
        reply_at    INTEGER,
        hidden      INTEGER NOT NULL DEFAULT 0,
        context     TEXT,
        answered_at INTEGER,
        PRIMARY KEY (project_id, id)
      );
      CREATE INDEX IF NOT EXISTS posts_by_author ON posts (project_id, author, at);
      CREATE TABLE IF NOT EXISTS votes (
        project_id TEXT NOT NULL,
        post_id    TEXT NOT NULL,
        voter      TEXT NOT NULL,
        PRIMARY KEY (project_id, post_id, voter)
      );
      CREATE TABLE IF NOT EXISTS names (
        project_id TEXT NOT NULL,
        address    TEXT NOT NULL,
        name       TEXT NOT NULL,
        PRIMARY KEY (project_id, address)
      );
      CREATE TABLE IF NOT EXISTS seen (
        project_id TEXT NOT NULL,
        owner      TEXT NOT NULL,
        at         INTEGER NOT NULL,
        PRIMARY KEY (project_id, owner)
      );
      CREATE TABLE IF NOT EXISTS telemetry (
        instance    TEXT NOT NULL,
        project     TEXT NOT NULL,
        version     TEXT NOT NULL,
        bugs        INTEGER NOT NULL,
        ideas       INTEGER NOT NULL,
        bugs_done   INTEGER NOT NULL,
        ideas_done  INTEGER NOT NULL,
        received_at INTEGER NOT NULL,
        PRIMARY KEY (instance, project)
      );
      CREATE TABLE IF NOT EXISTS shots (
        project_id TEXT NOT NULL,
        post_id    TEXT NOT NULL,
        type       TEXT NOT NULL,
        data       BLOB NOT NULL,
        board      INTEGER NOT NULL DEFAULT 0,
        off        INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (project_id, post_id)
      );
      CREATE TABLE IF NOT EXISTS updates (
        project_id TEXT NOT NULL,
        id         TEXT NOT NULL,
        title      TEXT NOT NULL,
        text       TEXT,
        version    TEXT,
        link       TEXT NOT NULL,
        at         INTEGER NOT NULL,
        posts      TEXT NOT NULL,
        PRIMARY KEY (project_id, id)
      );
    `);
    this.migrate();
  }

  /**
   * Bring a file written by an older version up to this one, a step at a
   * time, each recorded in `meta.schema` so it runs once. A fresh file starts
   * at 1 like any other and walks the same steps.
   */
  private migrate() {
    this.run("INSERT OR IGNORE INTO meta (key, value) VALUES ('schema', '1')");
    const schema = () => Number(this.get("SELECT value FROM meta WHERE key = 'schema'")?.value ?? 1);

    // 2: reviews. A star column on posts, and every project still on the old
    // default kinds (`bug`, `idea`) gets reviews too. Nobody could change the
    // kinds without the dashboard, so the old default is what they had, not
    // what they chose. The widget's `kinds` attribute leaves reviews out.
    if (schema() < 2) {
      const cols = this.all('PRAGMA table_info(posts)').map((c) => String(c.name));
      if (!cols.includes('rating')) this.db.exec('ALTER TABLE posts ADD COLUMN rating INTEGER');
      for (const row of this.all('SELECT data FROM projects')) {
        const p = JSON.parse(String(row.data)) as Project;
        if (p.rules.kinds.join(',') === 'bug,idea') {
          p.rules.kinds = ['bug', 'idea', 'review'];
          this.run('UPDATE projects SET data = ? WHERE id = ?', JSON.stringify(p), p.id);
        }
      }
      this.run("UPDATE meta SET value = '2' WHERE key = 'schema'");
    }

    // 3: screenshots on the board. Whether the author agreed to everyone
    // seeing it, and whether an owner took it off. Every screenshot already
    // stored was sent under "only the owners see it", so it keeps that: 0.
    if (schema() < 3) {
      const cols = this.all('PRAGMA table_info(shots)').map((c) => String(c.name));
      if (!cols.includes('board')) this.db.exec('ALTER TABLE shots ADD COLUMN board INTEGER NOT NULL DEFAULT 0');
      if (!cols.includes('off')) this.db.exec('ALTER TABLE shots ADD COLUMN off INTEGER NOT NULL DEFAULT 0');
      this.run("UPDATE meta SET value = '3' WHERE key = 'schema'");
    }

    // 4: posts waiting for an owner's approval, on boards that ask for it.
    // Everything already stored was shown without asking, so it stays shown: 0.
    if (schema() < 4) {
      const cols = this.all('PRAGMA table_info(posts)').map((c) => String(c.name));
      if (!cols.includes('pending')) this.db.exec('ALTER TABLE posts ADD COLUMN pending INTEGER NOT NULL DEFAULT 0');
      this.run("UPDATE meta SET value = '4' WHERE key = 'schema'");
    }

    // 5: where a fix is, on done posts. Nothing stored before had one, so
    // both start empty. The updates table needs no step: it is new, and
    // `CREATE TABLE IF NOT EXISTS` above makes it for old files too.
    if (schema() < 5) {
      const cols = this.all('PRAGMA table_info(posts)').map((c) => String(c.name));
      if (!cols.includes('fix_version')) this.db.exec('ALTER TABLE posts ADD COLUMN fix_version TEXT');
      if (!cols.includes('fix_link')) this.db.exec('ALTER TABLE posts ADD COLUMN fix_link TEXT');
      this.run("UPDATE meta SET value = '5' WHERE key = 'schema'");
    }

    // 6: conversations. The whole thread as JSON on the post, which is how it
    // is always read: with the post, all of it, and short. A reply written
    // before becomes the app's first message. The old reply columns stay as
    // they were, unread, so a file taken back to an older server still has them.
    if (schema() < 6) {
      const cols = this.all('PRAGMA table_info(posts)').map((c) => String(c.name));
      if (!cols.includes('thread')) this.db.exec('ALTER TABLE posts ADD COLUMN thread TEXT');
      for (const r of this.all('SELECT project_id, id, reply_text, reply_at FROM posts WHERE reply_text IS NOT NULL')) {
        const first: Message = { id: 'reply', from: 'app', text: String(r.reply_text), at: Number(r.reply_at) };
        this.run(
          'UPDATE posts SET thread = ? WHERE project_id = ? AND id = ?',
          JSON.stringify([first]),
          String(r.project_id),
          String(r.id),
        );
      }
      this.run("UPDATE meta SET value = '6' WHERE key = 'schema'");
    }

    // 7: telemetry with reviews and the app's link. Rows already received came
    // from servers that did not send them, so they stay unknown: NULL.
    if (schema() < 7) {
      const cols = this.all('PRAGMA table_info(telemetry)').map((c) => String(c.name));
      if (!cols.includes('reviews')) this.db.exec('ALTER TABLE telemetry ADD COLUMN reviews INTEGER');
      if (!cols.includes('stars')) this.db.exec('ALTER TABLE telemetry ADD COLUMN stars REAL');
      if (!cols.includes('url')) this.db.exec('ALTER TABLE telemetry ADD COLUMN url TEXT');
      this.run("UPDATE meta SET value = '7' WHERE key = 'schema'");
    }

    // 8: private posts, sent to the owners alone. Every post before was on
    // the board, or waiting to be: 0.
    if (schema() < 8) {
      const cols = this.all('PRAGMA table_info(posts)').map((c) => String(c.name));
      if (!cols.includes('private')) this.db.exec('ALTER TABLE posts ADD COLUMN private INTEGER NOT NULL DEFAULT 0');
      this.run("UPDATE meta SET value = '8' WHERE key = 'schema'");
    }

    // 9: the Apps page shows apps, not bug counts. A listed app's row gets one
    // line about it, its colour, its reviews' words and when it was first
    // heard of; its logo and screenshot get a table of their own. The bug and
    // idea counts are no longer sent: what servers before 0.8 sent stays in
    // its columns, newer rows have 0 there, and nothing reads them.
    if (schema() < 9) {
      const cols = this.all('PRAGMA table_info(telemetry)').map((c) => String(c.name));
      if (!cols.includes('about')) this.db.exec('ALTER TABLE telemetry ADD COLUMN about TEXT');
      if (!cols.includes('color')) this.db.exec('ALTER TABLE telemetry ADD COLUMN color TEXT');
      if (!cols.includes('review_list')) this.db.exec('ALTER TABLE telemetry ADD COLUMN review_list TEXT');
      if (!cols.includes('first_seen')) {
        this.db.exec('ALTER TABLE telemetry ADD COLUMN first_seen INTEGER');
        this.db.exec('UPDATE telemetry SET first_seen = received_at');
      }
      this.db.exec(`CREATE TABLE IF NOT EXISTS telemetry_images (
        instance TEXT NOT NULL,
        project  TEXT NOT NULL,
        kind     TEXT NOT NULL,
        type     TEXT NOT NULL,
        data     BLOB NOT NULL,
        hash     TEXT NOT NULL,
        PRIMARY KEY (instance, project, kind)
      )`);
      this.run("UPDATE meta SET value = '9' WHERE key = 'schema'");
    }
  }

  /** Close the file. Tests use it; a server normally runs until it is killed. */
  close() {
    this.db.close();
  }

  private all(sql: string, ...params: SQLInputValue[]) {
    return this.db.prepare(sql).all(...params) as Record<string, unknown>[];
  }

  private get(sql: string, ...params: SQLInputValue[]) {
    return this.db.prepare(sql).get(...params) as Record<string, unknown> | undefined;
  }

  private run(sql: string, ...params: SQLInputValue[]) {
    return this.db.prepare(sql).run(...params);
  }

  // ---- Projects ----

  async getProject(id: string) {
    const row = this.get('SELECT data FROM projects WHERE id = ?', id);
    return row ? (JSON.parse(String(row.data)) as Project) : null;
  }

  async putProject(project: Project) {
    this.run(
      'INSERT INTO projects (id, data) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data',
      project.id,
      JSON.stringify(project),
    );
  }

  /**
   * A scan over every project, filtered here. Owners live inside the JSON, and
   * a second table to index them would be one more thing to keep in step for a
   * query the dashboard runs once per visit. Fine into the thousands; past that
   * it wants an owners table.
   */
  async projectsOwnedBy(address: string) {
    return this.all('SELECT data FROM projects')
      .map((r) => JSON.parse(String(r.data)) as Project)
      .filter((p) => p.owners.includes(address));
  }

  async projects() {
    return this.all('SELECT data FROM projects').map((r) => JSON.parse(String(r.data)) as Project);
  }

  async projectStats(projectId: string): Promise<ProjectStats> {
    const row = this.get(
      `SELECT COUNT(*) AS reviews, AVG(rating) AS stars FROM posts p WHERE ${NEWEST_REVIEWS}`,
      projectId,
    );
    const reviews = Number(row?.reviews ?? 0);
    return {
      reviews,
      stars: reviews && row?.stars != null ? Math.round(Number(row.stars) * 10) / 10 : null,
    };
  }

  async projectReviews(projectId: string): Promise<ListedReview[]> {
    return this.all(
      `SELECT rating, text, at FROM posts p WHERE ${NEWEST_REVIEWS} ORDER BY at DESC, id DESC`,
      projectId,
    ).map((r) => ({ rating: Number(r.rating), text: String(r.text), at: Number(r.at) }));
  }

  // ---- This installation ----

  async getMeta(key: string) {
    const row = this.get('SELECT value FROM meta WHERE key = ?', key);
    return row ? String(row.value) : null;
  }

  async setMeta(key: string, value: string) {
    this.run(
      'INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
      key,
      value,
    );
  }

  // ---- Telemetry received ----

  async putTelemetry(r: TelemetryRow) {
    // bugs, ideas, bugs_done and ideas_done: sent before 0.8, read no more.
    this.run(
      `INSERT INTO telemetry (instance, project, version, bugs, ideas, bugs_done, ideas_done, reviews, stars, url,
         about, color, review_list, first_seen, received_at)
       VALUES (?, ?, ?, 0, 0, 0, 0, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(instance, project) DO UPDATE SET
         version = excluded.version, reviews = excluded.reviews, stars = excluded.stars, url = excluded.url,
         about = excluded.about, color = excluded.color, review_list = excluded.review_list,
         received_at = excluded.received_at`,
      r.instance,
      r.project,
      r.version,
      r.reviews,
      r.stars,
      r.url,
      r.about,
      r.color,
      r.reviewList ? JSON.stringify(r.reviewList) : null,
      r.receivedAt,
      r.receivedAt,
    );
  }

  async telemetry(): Promise<StoredTelemetry[]> {
    return this.all(
      `SELECT t.instance, t.project, t.version, t.reviews, t.stars, t.url, t.about, t.color, t.review_list,
         t.received_at, t.first_seen,
         (SELECT hash FROM telemetry_images i WHERE i.instance = t.instance AND i.project = t.project AND i.kind = 'logo') AS logo,
         (SELECT hash FROM telemetry_images i WHERE i.instance = t.instance AND i.project = t.project AND i.kind = 'image') AS image
       FROM telemetry t`,
    ).map((r) => ({
      instance: String(r.instance),
      project: String(r.project),
      version: String(r.version),
      reviews: r.reviews == null ? null : Number(r.reviews),
      stars: r.stars == null ? null : Number(r.stars),
      url: r.url == null ? null : String(r.url),
      about: r.about == null ? null : String(r.about),
      color: r.color == null ? null : String(r.color),
      reviewList: r.review_list == null ? null : (JSON.parse(String(r.review_list)) as ListedReview[]),
      receivedAt: Number(r.received_at),
      firstSeen: Number(r.first_seen ?? r.received_at),
      logo: r.logo == null ? null : String(r.logo),
      image: r.image == null ? null : String(r.image),
    }));
  }

  async putTelemetryImage(instance: string, project: string, kind: TelemetryImageKind, image: TelemetryImage | null) {
    if (!image) {
      this.run('DELETE FROM telemetry_images WHERE instance = ? AND project = ? AND kind = ?', instance, project, kind);
      return;
    }
    // The same picture again, as most days: nothing to write.
    const hash = imageHash(image.data);
    this.run(
      `INSERT INTO telemetry_images (instance, project, kind, type, data, hash) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(instance, project, kind) DO UPDATE SET type = excluded.type, data = excluded.data, hash = excluded.hash
       WHERE telemetry_images.hash != excluded.hash OR telemetry_images.type != excluded.type`,
      instance,
      project,
      kind,
      image.type,
      image.data,
      hash,
    );
  }

  async telemetryImage(instance: string, project: string, kind: TelemetryImageKind): Promise<TelemetryImage | null> {
    const row = this.get('SELECT type, data FROM telemetry_images WHERE instance = ? AND project = ? AND kind = ?', instance, project, kind);
    return row ? { type: String(row.type), data: new Uint8Array(row.data as Uint8Array) } : null;
  }

  async pruneTelemetry(since: number, keep: number) {
    const kept = `SELECT instance, project FROM telemetry
      WHERE url IS NOT NULL AND received_at >= ? ORDER BY received_at DESC LIMIT ?`;
    this.run(
      `DELETE FROM telemetry_images WHERE NOT EXISTS (
         SELECT 1 FROM (${kept}) k WHERE k.instance = telemetry_images.instance AND k.project = telemetry_images.project)`,
      since,
      keep,
    );
    this.run(
      `UPDATE telemetry SET review_list = NULL WHERE review_list IS NOT NULL AND NOT EXISTS (
         SELECT 1 FROM (${kept}) k WHERE k.instance = telemetry.instance AND k.project = telemetry.project)`,
      since,
      keep,
    );
  }

  // ---- Posts ----

  async posts(projectId: string, reader: string | null): Promise<PostWithVotes[]> {
    return this.all(
      `SELECT p.*,
         (SELECT COUNT(*) FROM votes v WHERE v.project_id = p.project_id AND v.post_id = p.id) AS votes,
         EXISTS (SELECT 1 FROM votes v
                 WHERE v.project_id = p.project_id AND v.post_id = p.id AND v.voter = ?) AS voted,
         s.board AS shot_board, s.off AS shot_off
       FROM posts p
       LEFT JOIN shots s ON s.project_id = p.project_id AND s.post_id = p.id
       WHERE p.project_id = ?`,
      reader ?? '',
      projectId,
    ).map((r) => ({
      ...toRow(r),
      votes: Number(r.votes),
      voted: Number(r.voted) === 1,
      ...(r.shot_board === null || r.shot_board === undefined ? {} : { shot: shotFor(Number(r.shot_board) === 1, Number(r.shot_off) === 1) }),
    }));
  }

  async getPost(projectId: string, id: string) {
    const row = this.get('SELECT * FROM posts WHERE project_id = ? AND id = ?', projectId, id);
    return row ? toRow(row) : null;
  }

  async createPost(row: PostRow, shot?: Shot) {
    const inserted = this.run(
      `INSERT OR IGNORE INTO posts
         (project_id, id, author, anon, kind, text, at, status, thread, hidden, context, answered_at, rating, pending,
          fix_version, fix_link, private)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      row.projectId,
      row.id,
      row.author,
      row.anon ? 1 : 0,
      row.kind,
      row.text,
      row.at,
      row.status,
      row.thread?.length ? JSON.stringify(row.thread) : null,
      row.hidden ? 1 : 0,
      row.context ? JSON.stringify(row.context) : null,
      row.answeredAt ?? null,
      row.rating ?? null,
      row.pending ? 1 : 0,
      row.fix?.version ?? null,
      row.fix?.link ?? null,
      row.private ? 1 : 0,
    );
    if (Number(inserted.changes) === 0) return false;
    this.run(
      'INSERT OR IGNORE INTO votes (project_id, post_id, voter) VALUES (?, ?, ?)',
      row.projectId,
      row.id,
      row.author,
    );
    if (shot) {
      this.run(
        'INSERT OR REPLACE INTO shots (project_id, post_id, type, data, board) VALUES (?, ?, ?, ?, ?)',
        row.projectId,
        row.id,
        shot.type,
        shot.data,
        shot.board ? 1 : 0,
      );
    }
    return true;
  }

  async updatePost(projectId: string, id: string, patch: PostPatch) {
    const sets: string[] = [];
    const params: SQLInputValue[] = [];
    if (patch.status !== undefined) {
      sets.push('status = ?');
      params.push(patch.status);
    }
    if (patch.fix !== undefined) {
      sets.push('fix_version = ?', 'fix_link = ?');
      params.push(patch.fix?.version ?? null, patch.fix?.link ?? null);
    }
    if (patch.hidden !== undefined) {
      sets.push('hidden = ?');
      params.push(patch.hidden ? 1 : 0);
    }
    if (patch.pending !== undefined) {
      sets.push('pending = ?');
      params.push(patch.pending ? 1 : 0);
    }
    if (patch.answeredAt !== undefined) {
      sets.push('answered_at = ?');
      params.push(patch.answeredAt);
    }
    if (!sets.length) return;
    this.run(`UPDATE posts SET ${sets.join(', ')} WHERE project_id = ? AND id = ?`, ...params, projectId, id);
  }

  /** Compared as the JSON it was written as, which is the same string for the same thread. */
  async setThread(projectId: string, id: string, next: Message[], prev: Message[]) {
    const changed = this.run(
      `UPDATE posts SET thread = ? WHERE project_id = ? AND id = ? AND COALESCE(thread, '[]') = ?`,
      next.length ? JSON.stringify(next) : null,
      projectId,
      id,
      JSON.stringify(prev),
    );
    return Number(changed.changes) > 0;
  }

  async deletePost(projectId: string, id: string) {
    this.run('DELETE FROM votes WHERE project_id = ? AND post_id = ?', projectId, id);
    this.run('DELETE FROM shots WHERE project_id = ? AND post_id = ?', projectId, id);
    this.run('DELETE FROM posts WHERE project_id = ? AND id = ?', projectId, id);
  }

  async getShot(projectId: string, postId: string): Promise<StoredShot | null> {
    const row = this.get('SELECT * FROM shots WHERE project_id = ? AND post_id = ?', projectId, postId);
    if (!row) return null;
    const board = Number(row.board) === 1;
    return {
      type: String(row.type) as ShotType,
      data: new Uint8Array(row.data as Uint8Array),
      board,
      for: shotFor(board, Number(row.off) === 1),
    };
  }

  async setShotOff(projectId: string, postId: string, off: boolean) {
    this.run('UPDATE shots SET off = ? WHERE project_id = ? AND post_id = ?', off ? 1 : 0, projectId, postId);
  }

  async deleteShot(projectId: string, postId: string) {
    this.run('DELETE FROM shots WHERE project_id = ? AND post_id = ?', projectId, postId);
  }

  async vote(projectId: string, id: string, voter: string, up: boolean) {
    if (up) {
      this.run(
        'INSERT OR IGNORE INTO votes (project_id, post_id, voter) VALUES (?, ?, ?)',
        projectId,
        id,
        voter,
      );
    } else {
      this.run(
        'DELETE FROM votes WHERE project_id = ? AND post_id = ? AND voter = ?',
        projectId,
        id,
        voter,
      );
    }
    const row = this.get(
      'SELECT COUNT(*) AS n FROM votes WHERE project_id = ? AND post_id = ?',
      projectId,
      id,
    );
    return Number(row?.n ?? 0);
  }

  async countByAuthorSince(projectId: string, author: string, since: number) {
    const row = this.get(
      'SELECT COUNT(*) AS n FROM posts WHERE project_id = ? AND author = ? AND at > ?',
      projectId,
      author,
      since,
    );
    return Number(row?.n ?? 0);
  }

  async countSince(projectId: string, since: number) {
    const row = this.get(
      'SELECT COUNT(*) AS n FROM posts WHERE project_id = ? AND at > ?',
      projectId,
      since,
    );
    return Number(row?.n ?? 0);
  }

  async answersFor(projectId: string, author: string, limit: number): Promise<Answer[]> {
    return this.all(
      `SELECT id, text, answered_at, status, fix_version, fix_link FROM posts
       WHERE project_id = ? AND author = ? AND answered_at IS NOT NULL
       ORDER BY answered_at DESC LIMIT ?`,
      projectId,
      author,
      limit,
    ).map((r) => {
      const fix = toFix(r);
      return {
        id: String(r.id),
        text: String(r.text),
        at: Number(r.answered_at),
        status: String(r.status) as PostStatus,
        ...(fix ? { fix } : {}),
      };
    });
  }

  // ---- Updates ----

  async updates(projectId: string): Promise<Update[]> {
    return this.all('SELECT * FROM updates WHERE project_id = ? ORDER BY at DESC', projectId).map((r) => ({
      id: String(r.id),
      title: String(r.title),
      ...(r.text === null || r.text === undefined ? {} : { text: String(r.text) }),
      ...(r.version === null || r.version === undefined ? {} : { version: String(r.version) }),
      link: String(r.link),
      at: Number(r.at),
      posts: JSON.parse(String(r.posts)) as string[],
    }));
  }

  async createUpdate(projectId: string, u: Update) {
    const inserted = this.run(
      `INSERT OR IGNORE INTO updates (project_id, id, title, text, version, link, at, posts)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      projectId,
      u.id,
      u.title,
      u.text ?? null,
      u.version ?? null,
      u.link,
      u.at,
      JSON.stringify(u.posts),
    );
    return Number(inserted.changes) > 0;
  }

  async deleteUpdate(projectId: string, id: string) {
    return Number(this.run('DELETE FROM updates WHERE project_id = ? AND id = ?', projectId, id).changes) > 0;
  }

  // ---- Names ----

  async names(projectId: string, addresses: string[]) {
    const out = new Map<string, string>();
    if (!addresses.length) return out;
    const marks = addresses.map(() => '?').join(', ');
    for (const r of this.all(
      `SELECT address, name FROM names WHERE project_id = ? AND address IN (${marks})`,
      projectId,
      ...addresses,
    )) {
      out.set(String(r.address), String(r.name));
    }
    return out;
  }

  async setName(projectId: string, address: string, name: string | undefined) {
    if (name) {
      this.run(
        `INSERT INTO names (project_id, address, name) VALUES (?, ?, ?)
         ON CONFLICT(project_id, address) DO UPDATE SET name = excluded.name`,
        projectId,
        address,
        name,
      );
    } else {
      this.run('DELETE FROM names WHERE project_id = ? AND address = ?', projectId, address);
    }
  }

  // ---- Seen ----

  async getSeen(projectId: string, owner: string) {
    const row = this.get('SELECT at FROM seen WHERE project_id = ? AND owner = ?', projectId, owner);
    return Number(row?.at ?? 0);
  }

  async setSeen(projectId: string, owner: string, at: number) {
    this.run(
      `INSERT INTO seen (project_id, owner, at) VALUES (?, ?, ?)
       ON CONFLICT(project_id, owner) DO UPDATE SET at = excluded.at`,
      projectId,
      owner,
      at,
    );
  }
}

/** A database row back into the shape the rest of the server speaks. */
function toRow(r: Record<string, unknown>): PostRow {
  const row: PostRow = {
    projectId: String(r.project_id),
    id: String(r.id),
    author: String(r.author),
    anon: Number(r.anon) === 1,
    kind: String(r.kind) as PostKind,
    text: String(r.text),
    at: Number(r.at),
    status: String(r.status) as PostStatus,
  };
  if (typeof r.thread === 'string') row.thread = JSON.parse(r.thread) as Message[];
  if (Number(r.hidden) === 1) row.hidden = true;
  if (Number(r.pending) === 1) row.pending = true;
  if (Number(r.private) === 1) row.private = true;
  if (typeof r.context === 'string') row.context = JSON.parse(r.context) as PostContext;
  if (r.answered_at !== null && r.answered_at !== undefined) row.answeredAt = Number(r.answered_at);
  if (r.rating !== null && r.rating !== undefined) row.rating = Number(r.rating);
  const fix = toFix(r);
  if (fix) row.fix = fix;
  return row;
}

/** A post's fix from its two columns, or undefined when it has none. */
function toFix(r: Record<string, unknown>): PostFix | undefined {
  const fix: PostFix = {};
  if (typeof r.fix_version === 'string') fix.version = r.fix_version;
  if (typeof r.fix_link === 'string') fix.link = r.fix_link;
  return Object.keys(fix).length ? fix : undefined;
}
