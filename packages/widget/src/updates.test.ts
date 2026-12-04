import { describe, expect, it } from 'vitest';
import type { Post, Update } from '@pleasenobugs/core';
import { freshCount, yoursIn } from './updates.js';

const post = (id: string, kind: Post['kind'], mine: boolean): Post => ({
  id,
  kind,
  text: `post ${id}`,
  at: 0,
  status: 'done',
  votes: 1,
  voted: false,
  mine,
});

const update = (posts: string[]): Update => ({ id: 'u', title: 'An update', link: 'https://github.com/a/b', at: 0, posts });

describe('yoursIn', () => {
  it("finds the reader's own bugs and ideas in an update, in its order", () => {
    const posts = [post('a', 'bug', true), post('b', 'idea', true), post('c', 'bug', false)];
    expect(yoursIn(update(['b', 'c', 'a']), posts).map((p) => p.id)).toEqual(['b', 'a']);
  });

  it('skips posts the board no longer has, and reviews', () => {
    const posts = [post('a', 'review', true)];
    expect(yoursIn(update(['a', 'gone']), posts)).toEqual([]);
  });

  it('finds nothing in an update that fixed nothing', () => {
    expect(yoursIn(update([]), [post('a', 'bug', true)])).toEqual([]);
  });
});

describe('freshCount', () => {
  it('counts the updates since the page was last opened', () => {
    expect(freshCount(5, 3, false)).toBe(2);
    expect(freshCount(3, 3, false)).toBe(0);
  });

  it('never goes below none, when updates were deleted since', () => {
    expect(freshCount(2, 4, false)).toBe(0);
  });

  it('shows an owner nothing as new', () => {
    expect(freshCount(5, 0, true)).toBe(0);
  });
});
