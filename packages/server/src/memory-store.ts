import type { Answer, Message, PostKind, Project, Update } from '@pleasenobugs/core';
import { shotFor } from './store.js';
import type { PostPatch, PostRow, PostWithVotes, ProjectStats, Shot, Store, StoredShot, TelemetryRow } from './store.js';

/**
 * Everything in a few maps, gone when the process ends.
 *
 * For tests and for trying the server out. It is also the reference the other
 * stores are checked against: if SQLite and this disagree, the contract test
 * fails, and this one is the easier of the two to read.
 *
 * Atomic for free: every method does its work synchronously before its first
 * (implicit) await, so two requests can never interleave inside one.
 */
export class MemoryStore implements Store {
  private projectMap = new Map<string, Project>();
  /** projectId → postId → row */
  private postRows = new Map<string, Map<string, PostRow>>();
  /** `${projectId}|${postId}` → voters */
  private votes = new Map<string, Set<string>>();
  /** `${projectId}|${postId}` → screenshot */
  private shots = new Map<string, StoredShot>();
  /** `${projectId}|${address}` → name */
  private nameRows = new Map<string, string>();
  /** `${projectId}|${owner}` → at */
  private seen = new Map<string, number>();
  private meta = new Map<string, string>();
  /** `${instance}|${project}` → latest row */
  private telemetryRows = new Map<string, TelemetryRow>();
  /** projectId → updateId → update */
  private updateRows = new Map<string, Map<string, Update>>();

  async projects() {
    return [...this.projectMap.values()].map((p) => structuredClone(p));
  }

  async projectStats(projectId: string): Promise<ProjectStats> {
    const out: ProjectStats = { bugs: 0, ideas: 0, bugsDone: 0, ideasDone: 0, reviews: 0, stars: null };
    let starSum = 0;
    for (const row of this.board(projectId).values()) {
      if (row.hidden || row.pending || row.private) continue;
      const done = row.status === 'done';
      if (row.kind === 'bug') {
        out.bugs++;
        if (done) out.bugsDone++;
      } else if (row.kind === 'idea') {
        out.ideas++;
        if (done) out.ideasDone++;
      } else if (row.kind === 'review' && row.rating != null) {
        out.reviews++;
        starSum += row.rating;
      }
    }
    if (out.reviews) out.stars = Math.round((starSum / out.reviews) * 10) / 10;
    return out;
  }

  async getMeta(key: string) {
    return this.meta.get(key) ?? null;
  }

  async setMeta(key: string, value: string) {
    this.meta.set(key, value);
  }

  async putTelemetry(row: TelemetryRow) {
    this.telemetryRows.set(`${row.instance}|${row.project}`, { ...row });
  }

  async telemetry() {
    return [...this.telemetryRows.values()].map((r) => ({ ...r }));
  }

  async getProject(id: string) {
    const p = this.projectMap.get(id);
    return p ? structuredClone(p) : null;
  }

  async putProject(project: Project) {
    this.projectMap.set(project.id, structuredClone(project));
  }

  async projectsOwnedBy(address: string) {
    return [...this.projectMap.values()]
      .filter((p) => p.owners.includes(address))
      .map((p) => structuredClone(p));
  }

  private board(projectId: string) {
    let b = this.postRows.get(projectId);
    if (!b) this.postRows.set(projectId, (b = new Map()));
    return b;
  }

  async posts(projectId: string, reader: string | null): Promise<PostWithVotes[]> {
    return [...this.board(projectId).values()].map((row) => {
      const voters = this.votes.get(`${projectId}|${row.id}`) ?? new Set<string>();
      const shot = this.shots.get(`${projectId}|${row.id}`);
      return {
        ...structuredClone(row),
        votes: voters.size,
        voted: reader !== null && voters.has(reader),
        ...(shot ? { shot: shot.for } : {}),
      };
    });
  }

  async getPost(projectId: string, id: string) {
    const row = this.board(projectId).get(id);
    return row ? structuredClone(row) : null;
  }

  async createPost(row: PostRow, shot?: Shot) {
    const b = this.board(row.projectId);
    if (b.has(row.id)) return false;
    b.set(row.id, structuredClone(row));
    this.votes.set(`${row.projectId}|${row.id}`, new Set([row.author]));
    if (shot) {
      this.shots.set(`${row.projectId}|${row.id}`, {
        type: shot.type,
        data: shot.data.slice(),
        board: shot.board,
        for: shotFor(shot.board, false),
      });
    }
    return true;
  }

  async updatePost(projectId: string, id: string, patch: PostPatch) {
    const row = this.board(projectId).get(id);
    if (!row) return;
    if (patch.status !== undefined) row.status = patch.status;
    if (patch.fix === null) delete row.fix;
    else if (patch.fix !== undefined) row.fix = { ...patch.fix };
    if (patch.hidden !== undefined) {
      if (patch.hidden) row.hidden = true;
      else delete row.hidden;
    }
    if (patch.pending !== undefined) {
      if (patch.pending) row.pending = true;
      else delete row.pending;
    }
    if (patch.answeredAt !== undefined) row.answeredAt = patch.answeredAt;
  }

  async setThread(projectId: string, id: string, next: Message[], prev: Message[]) {
    const row = this.board(projectId).get(id);
    if (!row || JSON.stringify(row.thread ?? []) !== JSON.stringify(prev)) return false;
    if (next.length) row.thread = structuredClone(next);
    else delete row.thread;
    return true;
  }

  async deletePost(projectId: string, id: string) {
    this.board(projectId).delete(id);
    this.votes.delete(`${projectId}|${id}`);
    this.shots.delete(`${projectId}|${id}`);
  }

  async getShot(projectId: string, postId: string) {
    const shot = this.shots.get(`${projectId}|${postId}`);
    return shot ? { ...shot, data: shot.data.slice() } : null;
  }

  async setShotOff(projectId: string, postId: string, off: boolean) {
    const shot = this.shots.get(`${projectId}|${postId}`);
    if (shot) shot.for = shotFor(shot.board, off);
  }

  async deleteShot(projectId: string, postId: string) {
    this.shots.delete(`${projectId}|${postId}`);
  }

  async hasPostOfKind(projectId: string, author: string, kind: PostKind) {
    for (const row of this.board(projectId).values()) {
      if (row.author === author && row.kind === kind) return true;
    }
    return false;
  }

  async vote(projectId: string, id: string, voter: string, up: boolean) {
    const key = `${projectId}|${id}`;
    let voters = this.votes.get(key);
    if (!voters) this.votes.set(key, (voters = new Set()));
    if (up) voters.add(voter);
    else voters.delete(voter);
    return voters.size;
  }

  async countByAuthorSince(projectId: string, author: string, since: number) {
    let n = 0;
    for (const row of this.board(projectId).values()) {
      if (row.author === author && row.at > since) n++;
    }
    return n;
  }

  async countSince(projectId: string, since: number) {
    let n = 0;
    for (const row of this.board(projectId).values()) if (row.at > since) n++;
    return n;
  }

  async answersFor(projectId: string, author: string, limit: number): Promise<Answer[]> {
    return [...this.board(projectId).values()]
      .filter((r) => r.author === author && r.answeredAt !== undefined)
      .sort((a, b) => (b.answeredAt ?? 0) - (a.answeredAt ?? 0))
      .slice(0, limit)
      .map((r) => ({
        id: r.id,
        text: r.text,
        at: r.answeredAt as number,
        status: r.status,
        ...(r.fix ? { fix: { ...r.fix } } : {}),
      }));
  }

  private updateBoard(projectId: string) {
    let b = this.updateRows.get(projectId);
    if (!b) this.updateRows.set(projectId, (b = new Map()));
    return b;
  }

  async updates(projectId: string) {
    return [...this.updateBoard(projectId).values()].sort((a, b) => b.at - a.at).map((u) => structuredClone(u));
  }

  async createUpdate(projectId: string, update: Update) {
    const b = this.updateBoard(projectId);
    if (b.has(update.id)) return false;
    b.set(update.id, structuredClone(update));
    return true;
  }

  async deleteUpdate(projectId: string, id: string) {
    return this.updateBoard(projectId).delete(id);
  }

  async names(projectId: string, addresses: string[]) {
    const out = new Map<string, string>();
    for (const a of addresses) {
      const name = this.nameRows.get(`${projectId}|${a}`);
      if (name) out.set(a, name);
    }
    return out;
  }

  async setName(projectId: string, address: string, name: string | undefined) {
    const key = `${projectId}|${address}`;
    if (name) this.nameRows.set(key, name);
    else this.nameRows.delete(key);
  }

  async getSeen(projectId: string, owner: string) {
    return this.seen.get(`${projectId}|${owner}`) ?? 0;
  }

  async setSeen(projectId: string, owner: string, at: number) {
    this.seen.set(`${projectId}|${owner}`, at);
  }
}
