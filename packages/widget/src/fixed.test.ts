import { describe, expect, it } from 'vitest';
import type { Post } from '@pleasenobugs/core';
import { bareVersion, fixedNotes } from './fixed.js';

const post = (id: string, kind: Post['kind'], at: number, over: Partial<Post> = {}): Post => ({
  id,
  kind,
  text: `post ${id}`,
  at,
  status: 'done',
  votes: 1,
  voted: false,
  mine: true,
  ...over,
});

describe('fixedNotes', () => {
  it('makes one note for fixed bugs and one for built ideas, bugs first, newest on top', () => {
    const notes = fixedNotes([post('i', 'idea', 5), post('a', 'bug', 1), post('b', 'bug', 3)], []);
    expect(notes.map((n) => [n.kind, n.newest.id, n.posts.map((p) => p.id)])).toEqual([
      ['bug', 'b', ['b', 'a']],
      ['idea', 'i', ['i']],
    ]);
  });

  it("leaves out other people's posts, posts not done yet and reviews", () => {
    const posts = [
      post('theirs', 'bug', 1, { mine: false }),
      post('open', 'bug', 2, { status: 'open' }),
      post('planned', 'idea', 3, { status: 'planned' }),
      post('review', 'review', 4),
    ];
    expect(fixedNotes(posts, [])).toEqual([]);
  });

  it('leaves out the ones already seen, so the next one comes up', () => {
    const notes = fixedNotes([post('a', 'bug', 1), post('b', 'bug', 3)], ['b']);
    expect(notes.map((n) => n.posts.map((p) => p.id))).toEqual([['a']]);
    expect(fixedNotes([post('a', 'bug', 1)], ['a'])).toEqual([]);
  });
});

describe('bareVersion', () => {
  it('drops a "v" the developer typed, so the note never says "vv"', () => {
    expect(bareVersion('v1.4.2')).toBe('1.4.2');
    expect(bareVersion('V2')).toBe('2');
    expect(bareVersion('1.4.2')).toBe('1.4.2');
  });

  it('keeps a version that only starts with a v-word', () => {
    expect(bareVersion('vista')).toBe('vista');
  });
});
