import { describe, expect, it } from 'vitest';
import { address, ago, perStar, readAll, reviewCount, tidy } from './src/assets/showcase.js';

type App = { name: string; reviews: number | null; stars: number | null; url: string | null; seen: number; firstSeen: number };
const app = (name: string, reviews: number | null, stars: number | null, over: Partial<App> = {}): App => ({
  name,
  reviews,
  stars,
  url: `https://${name.replace(/\W/g, '').toLowerCase()}.app/`,
  seen: 10,
  firstSeen: 1,
  ...over,
});
const names = (list: App[]) => list.map((a) => a.name);

describe('tidy, the Apps page before it draws', () => {
  it('ranks apps from 3 reviews by stars, then more reviews, then name; the others newest first', () => {
    const { rated, fresh } = tidy([
      app('Good', 10, 4.5),
      app('Good, more', 30, 4.5),
      app('Best', 3, 4.9),
      app('Two', 2, 5, { firstSeen: 5 }),
      app('None', 0, null, { firstSeen: 9 }),
      app('Old', null, null, { firstSeen: 7 }),
    ]);
    expect(names(rated)).toEqual(['Best', 'Good, more', 'Good']);
    expect(names(fresh)).toEqual(['None', 'Old', 'Two']);
  });

  it('keeps one card per app name, its latest report, whatever the case or spaces', () => {
    const { rated, fresh } = tidy([app('Quorail', 5, 4, { seen: 1 }), app('Quorail', 1, 5, { seen: 3 }), app(' quorail ', 9, 3, { seen: 2 })]);
    expect(rated).toEqual([]);
    expect(fresh.map((a) => [a.name, a.reviews])).toEqual([['Quorail', 1]]);
  });

  it('leaves out the makers’ old app, apps without an https link, and what is not an app', () => {
    const { rated, fresh } = tidy([
      app('Shitti', 9, 5),
      app('Plain', 9, 5, { url: 'http://plain.app/' }),
      app('Sneaky', 9, 5, { url: 'javascript:alert(1)' }),
      app('No link', 9, 5, { url: null }),
      null,
      { name: 3 },
      app('', 9, 5),
      app('Ok', 9, 5),
    ] as App[]);
    expect(names([...rated, ...fresh])).toEqual(['Ok']);
  });
});

describe('the words on a card', () => {
  it('says how long ago', () => {
    const now = 100 * 86_400_000;
    expect(ago(now - 30_000, now)).toBe('just now');
    expect(ago(now - 5 * 3_600_000, now)).toBe('5 hours ago');
    expect(ago(now - 86_400_000 - 3_600_000, now)).toBe('yesterday');
    expect(ago(now - 2 * 86_400_000, now)).toBe('2 days ago');
    expect(ago(now - 7 * 86_400_000, now)).toBe('last week');
    expect(ago(now - 21 * 86_400_000, now)).toBe('3 weeks ago');
    expect(ago(now + 5000, now)).toBe('just now');
  });

  it('counts reviews, and offers all of them only when there is more than one', () => {
    expect(reviewCount(1)).toBe('1 review');
    expect(reviewCount(31)).toBe('31 reviews');
    expect(readAll(1)).toBeNull();
    expect(readAll(2)).toBe('Read both reviews →');
    expect(readAll(31)).toBe('Read all 31 reviews →');
  });

  it('shows an address without https and www', () => {
    expect(address('https://www.coffeetab.app/start?x=1')).toBe('coffeetab.app');
    expect(address('nonsense')).toBe('');
  });

  it('counts the reviews per number of stars, 5 first', () => {
    expect(perStar([{ rating: 5 }, { rating: 5 }, { rating: 4 }, { rating: 2 }, { rating: 9 }])).toEqual([2, 1, 0, 1, 0]);
  });
});
