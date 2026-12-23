import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { inline, parseChangelog, renderReleases } from './changelog.mjs';

const SAMPLE = `# Changelog

Intro text.

## [Unreleased]

### Added

- Not out yet.

## [0.2.0] - 2026-10-29

Reviews, and a fix.

### Added

- Reviews with \`stars\`, one per
  wallet.

### Changed

- **Breaking:** English only.

## [0.1.0] - 2026-10-23

The first release.

- A board.
- Votes, see [the docs](docs/api.md).

[Unreleased]: https://github.com/x/y/compare/v0.2.0...HEAD
[0.2.0]: https://github.com/x/y/compare/v0.1.0...v0.2.0
`;

describe('parseChangelog', () => {
  it('reads the released versions, newest first, with their one sentence and their changes', () => {
    const v = parseChangelog(SAMPLE);
    expect(v.map((x: { version: string }) => x.version)).toEqual(['0.2.0', '0.1.0']);
    expect(v[0]).toEqual({
      version: '0.2.0',
      date: '2026-10-29',
      summary: 'Reviews, and a fix.',
      parts: [
        { key: 'added', items: ['Reviews with `stars`, one per wallet.'] },
        { key: 'changed', items: ['**Breaking:** English only.'] },
      ],
    });
    // The first release has no heading over its list: all of it was added.
    expect(v[1].parts).toEqual([{ key: 'added', items: ['A board.', 'Votes, see [the docs](docs/api.md).'] }]);
  });

  it('leaves out what is folded for developers', () => {
    const folded = SAMPLE.replace('## [0.1.0]', '<details>\n<summary>For developers</summary>\n\n**Changed**\n\n- Every detail, in\n  full.\n\n</details>\n\n## [0.1.0]');
    expect(parseChangelog(folded)).toEqual(parseChangelog(SAMPLE));
    expect(renderReleases(folded)).not.toContain('For developers');
  });
});

describe('renderReleases', () => {
  it('opens the newest, folds the rest, and labels latest, breaking and first', () => {
    const html = renderReleases(SAMPLE);
    expect(html).not.toContain('Not out yet');
    expect(html.indexOf('0.2.0')).toBeLessThan(html.indexOf('0.1.0'));
    const [newest, first] = html.split('\n');
    expect(newest).toContain('release--latest');
    expect(newest).toContain('pill--latest');
    expect(newest).toContain('pill--breaking');
    expect(newest).not.toContain('<details');
    expect(newest).toContain('29 October 2026');
    expect(newest).toContain('releases/tag/v0.2.0');
    expect(first).toContain('<details');
    expect(first).toContain('First release');
    expect(first).not.toContain('pill--breaking');
  });

  it('turns code, bold and repo links into markup and escapes everything else', () => {
    expect(inline('Use `<b>` and **this**')).toBe('Use <code>&lt;b&gt;</code> and <strong>this</strong>');
    expect(inline('[docs](docs/api.md)')).toBe('<a href="https://github.com/lennylenders/PleaseNoBugs/blob/main/docs/api.md">docs</a>');
    expect(inline('[x](javascript:alert(1))')).not.toContain('href');
  });

  it('has a sentence for every version in the real changelog', () => {
    const versions = parseChangelog(readFileSync(new URL('../CHANGELOG.md', import.meta.url), 'utf8'));
    expect(versions.length).toBeGreaterThanOrEqual(6);
    for (const v of versions) expect(v.summary, `version ${v.version} needs a one-sentence summary`).not.toBe('');
  });
});
