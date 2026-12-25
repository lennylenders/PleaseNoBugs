import { afterEach, describe, expect, it, vi } from 'vitest';
import { attemptId, draftPlace, forgetDrafts, keepDraft, landed, readDraft } from './drafts.js';

afterEach(() => {
  vi.useRealTimers();
  forgetDrafts('p');
  forgetDrafts('q');
});

describe('a draft', () => {
  it('waits per board and per kind, with who may see it', () => {
    keepDraft('p', 'bug', { text: 'It breaks', priv: true });
    expect(readDraft('p', 'bug')).toEqual({ text: 'It breaks', priv: true, shot: null });
    expect(readDraft('p', 'idea')).toBeNull();
    expect(readDraft('q', 'bug')).toBeNull();
  });

  it('keeps the picture too, and stars without words', () => {
    const shot = { type: 'image/jpeg' as const, data: 'AA', preview: 'blob:x' };
    keepDraft('p', 'bug', { text: '', shot });
    expect(readDraft('p', 'bug')?.shot).toBe(shot);
    keepDraft('p', 'review', { text: '', rating: 4 });
    expect(readDraft('p', 'review')?.rating).toBe(4);
  });

  it('is gone once it is empty, sent or somebody logs out', () => {
    keepDraft('p', 'bug', { text: 'It breaks' });
    keepDraft('p', 'bug', { text: '  ' });
    expect(readDraft('p', 'bug')).toBeNull();
    keepDraft('p', 'bug', { text: 'It breaks' });
    keepDraft('p', 'bug', null);
    expect(readDraft('p', 'bug')).toBeNull();
    keepDraft('p', 'idea', { text: 'Dark mode' });
    keepDraft('q', 'idea', { text: 'Light mode' });
    forgetDrafts('p');
    expect(readDraft('p', 'idea')).toBeNull();
    expect(readDraft('q', 'idea')?.text).toBe('Light mode');
  });

  it('is never kept on the demo board', () => {
    keepDraft('demo', 'bug', { text: 'It breaks' });
    expect(readDraft('demo', 'bug')).toBeNull();
    expect(draftPlace('demo', 'talk.x')).toBeUndefined();
  });
});

describe('sending again', () => {
  it('keeps the id for the same words, and takes a new one for others', () => {
    const id = attemptId('p', 'Dark mode');
    expect(attemptId('p', 'Dark mode')).toBe(id);
    expect(attemptId('p', 'Dark mode, please')).not.toBe(id);
    expect(attemptId('q', 'Dark mode')).not.toBe(id);
  });

  it('counts the same words as new again a while after they landed', () => {
    vi.useFakeTimers();
    const id = attemptId('p', 'Great');
    landed('p', 'Great');
    expect(attemptId('p', 'Great')).toBe(id);
    vi.advanceTimersByTime(121_000);
    expect(attemptId('p', 'Great')).not.toBe(id);
  });
});
