/**
 * What somebody typed and has not sent, and what they sent without hearing
 * back.
 *
 * **Nothing typed is lost by leaving.** Back to the tiles, the X, a click
 * beside the panel, the phone's back button: the words wait where they were
 * written, one draft per kind and one per conversation, and are there again
 * the next time. Sending clears them, and so does logging out.
 *
 * **Nothing lands twice.** A post whose answer got lost may be on the board
 * already. Sent again with the same words it keeps its id, and the server
 * says `duplicate` instead of taking it a second time.
 *
 * In `sessionStorage`: gone with the tab, because a browser may be shared and
 * a draft is somebody's own words. A picture stays in memory only, it is too
 * big to store. Nothing goes anywhere until it is sent. The demo board keeps
 * nothing (see `prefs.ts`).
 */
import { useState } from 'preact/hooks';
import type { PostKind, ShotType } from '@pleasenobugs/core';

/** A screenshot ready to send, plus a URL to show it with. */
export interface Picture {
  type: ShotType;
  /** Base64, as the API takes it. */
  data: string;
  preview: string;
}

export interface KeptDraft {
  text: string;
  rating?: number;
  /** For the owners alone. Kept with the words, or they would come back public. */
  priv?: boolean;
  shot?: Picture | null;
}

const PREFIX = 'pleasenobugs.draft.';
const memory = new Map<string, string>();
const pictures = new Map<string, Picture>();

const tab = () => {
  try {
    return globalThis.sessionStorage ?? null;
  } catch {
    // A sandboxed frame: remembered until the page goes.
    return null;
  }
};

function get(key: string): string | null {
  return memory.get(key) ?? tab()?.getItem(key) ?? null;
}

function set(key: string, value: string | null) {
  if (value === null) memory.delete(key);
  else memory.set(key, value);
  try {
    if (value === null) tab()?.removeItem(key);
    else tab()?.setItem(key, value);
  } catch {
    // Full or off: in memory, then.
  }
}

function parse<T>(raw: string | null): T | null {
  try {
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

/** Where one draft is kept, or undefined on a board that keeps nothing. */
export const draftPlace = (project: string, what: string): string | undefined =>
  project === 'demo' ? undefined : `${PREFIX}${project}.${what}`;

export function readDraft(project: string, kind: PostKind): KeptDraft | null {
  const place = draftPlace(project, kind);
  if (!place) return null;
  const words = parse<KeptDraft>(get(place));
  const shot = pictures.get(place);
  return words || shot ? { text: '', ...words, shot: shot ?? null } : null;
}

/** Keep a draft as it is now. One with nothing in it, or null, is no draft. */
export function keepDraft(project: string, kind: PostKind, draft: KeptDraft | null) {
  const place = draftPlace(project, kind);
  if (!place) return;
  const { shot, ...words } = draft ?? { text: '' };
  if (shot) pictures.set(place, shot);
  else pictures.delete(place);
  set(place, words.text.trim() || words.rating || shot ? JSON.stringify(words) : null);
}

/** Whether a draft still holds this picture, so its preview has to stay. */
export const holdsPicture = (shot: Picture) => [...pictures.values()].includes(shot);

/** Everything typed on this board, gone: whoever comes next is somebody else. */
export function forgetDrafts(project: string) {
  const mine = `${PREFIX}${project}.`;
  const store = tab();
  const keys = new Set([...memory.keys()]);
  for (let i = 0; store && i < store.length; i++) keys.add(store.key(i) ?? '');
  for (const key of keys) if (key.startsWith(mine)) set(key, null);
  for (const [key, shot] of pictures) {
    if (!key.startsWith(mine)) continue;
    pictures.delete(key);
    URL.revokeObjectURL(shot.preview);
  }
}

/** A text field that keeps what is typed in it, at a {@link draftPlace}. Without one it is a plain field. */
export function useKeptText(place: string | undefined, initial = ''): [string, (text: string) => void] {
  const [text, setText] = useState(() => (place && get(place)) || initial);
  return [
    text,
    (value) => {
      setText(value);
      if (place) set(place, value || null);
    },
  ];
}

/** After this long the same words are said again on purpose, not sent twice by accident. */
const AGAIN_MS = 2 * 60_000;
/** Attempts remembered per board: the last few are the only ones anybody repeats. */
const ATTEMPTS_MAX = 10;

interface Attempt {
  what: string;
  id: string;
  /** When it landed; absent while nobody knows. */
  landed?: number;
}

const attemptsKey = (project: string) => `${PREFIX}${project}.sent`;
const attempts = (project: string) => parse<Attempt[]>(get(attemptsKey(project))) ?? [];

/** The id for sending exactly this: a new one, or the one it was sent with before. */
export function attemptId(project: string, what: string): string {
  const before = attempts(project).filter((a) => !a.landed || Date.now() - a.landed < AGAIN_MS);
  const same = before.find((a) => a.what === what);
  if (same) return same.id;
  const id = newId();
  set(attemptsKey(project), JSON.stringify([...before, { what, id }].slice(-ATTEMPTS_MAX)));
  return id;
}

/** It arrived. A second tap right after is still the same one. */
export function landed(project: string, what: string) {
  const all = attempts(project).map((a) => (a.what === what ? { ...a, landed: Date.now() } : a));
  set(attemptsKey(project), JSON.stringify(all));
}

/** A post id. Random enough that two phones never mint the same one. */
export function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
