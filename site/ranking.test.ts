import { describe, expect, it } from 'vitest';
import { tidy } from './src/assets/ranking.js';

const app = (name: string, bugs: number, bugsDone: number, seen: number) => ({
  name,
  bugs,
  bugsDone,
  open: bugs - bugsDone,
  share: bugs ? bugsDone / bugs : null,
  reviews: null,
  stars: null,
  url: null,
  version: '0.6.0',
  seen,
});

describe('tidy, the Apps page before it draws', () => {
  it('keeps one row per app name, its latest report, whatever the case or spaces', () => {
    const list = tidy([app('Quorail', 0, 0, 1), app('Quorail', 4, 1, 3), app(' quorail ', 2, 0, 2), app('Thence', 0, 0, 5)]);
    expect(list.map((a: { name: string; bugs: number }) => [a.name, a.bugs])).toEqual([
      ['Quorail', 4],
      ['Thence', 0],
    ]);
  });

  it('leaves out the makers’ old app', () => {
    expect(tidy([app('Shitti', 2, 0, 9), app('Tip Jar', 1, 1, 1)]).map((a: { name: string }) => a.name)).toEqual(['Tip Jar']);
  });

  it('ranks by share fixed, then how many, apps without bugs last', () => {
    const list = tidy([app('None', 0, 0, 1), app('Half', 4, 2, 1), app('All, few', 1, 1, 1), app('All, many', 14, 14, 1), app('Zero', 3, 0, 1)]);
    expect(list.map((a: { name: string }) => a.name)).toEqual(['All, many', 'All, few', 'Half', 'Zero', 'None']);
  });

  it('skips what is not an app', () => {
    expect(tidy([null, { name: 3 }, app('', 1, 1, 1), app('Ok', 1, 1, 1)]).map((a: { name: string }) => a.name)).toEqual(['Ok']);
  });
});
