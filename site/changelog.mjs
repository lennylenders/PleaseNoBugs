/**
 * The Releases page from CHANGELOG.md, so the page never says something the
 * changelog does not. `files.mjs` puts it in `releases.html` as the site is
 * served or built.
 *
 * It reads the changelog's own shape (Keep a Changelog): a `## [x.y.z] -
 * date` heading per version, a paragraph under it that says in one sentence
 * what the version brings, then `### Added`, `### Changed` or `### Fixed`
 * with a bullet per change. `[Unreleased]` is left out. Items before any
 * `###` (the first release has those) count as Added. A version with an item
 * that starts **Breaking:** gets a Breaking label.
 *
 * A `<details>` block is left out too: what only a developer needs, folded on
 * GitHub, where the page's link goes.
 *
 * Only what the changelog uses is understood: `code`, **bold** and [links].
 * Everything else is plain text, escaped.
 */

const REPO = 'https://github.com/lennylenders/PleaseNoBugs';
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const PARTS = { added: 'Added', changed: 'Changed', fixed: 'Fixed', removed: 'Removed', deprecated: 'Deprecated', security: 'Security' };

/** Every released version, newest first. */
export function parseChangelog(md) {
  const versions = [];
  let current = null;
  let part = null;
  let item = null;
  let skipping = true;
  let folded = false;
  const endItem = () => {
    if (item !== null && current) partFor(current, part ?? 'added').push(item.trim());
    item = null;
  };
  for (const line of md.replace(/\r\n/g, '\n').split('\n')) {
    const version = /^## \[(\d+\.\d+\.\d+)\] - (\d{4}-\d{2}-\d{2})\s*$/.exec(line);
    if (version || line.startsWith('## ')) {
      endItem();
      skipping = !version;
      folded = false;
      current = version ? { version: version[1], date: version[2], summary: '', parts: [] } : null;
      if (current) versions.push(current);
      part = null;
      continue;
    }
    if (skipping || !current) continue;
    if (/^<\/?details>/.test(line)) {
      endItem();
      folded = line.startsWith('<details>');
      continue;
    }
    if (folded) continue;
    if (/^\[[^\]]+\]: /.test(line)) continue; // link references at the end
    const heading = /^### (\w+)/.exec(line);
    if (heading) {
      endItem();
      part = heading[1].toLowerCase();
      continue;
    }
    if (line.startsWith('- ')) {
      endItem();
      item = line.slice(2);
      continue;
    }
    if (item !== null && /^\s+\S/.test(line)) {
      item += ' ' + line.trim();
      continue;
    }
    if (!line.trim()) {
      endItem();
      continue;
    }
    // A paragraph before the first bullet: what the version brings.
    if (!current.parts.length && part === null) current.summary = (current.summary + ' ' + line.trim()).trim();
  }
  endItem();
  return versions;
}

function partFor(version, key) {
  let p = version.parts.find((x) => x.key === key);
  if (!p) version.parts.push((p = { key, items: [] }));
  return p.items;
}

function escape(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** `code`, **bold** and [text](url) inside an escaped line; repo paths become GitHub links. */
export function inline(text) {
  const codes = [];
  let s = escape(text).replace(/`([^`]+)`/g, (_, c) => `\u0000${codes.push(c) - 1}\u0000`);
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, href) => {
    const url = /^https:\/\//.test(href) ? href : /^[\w./-]+$/.test(href) ? `${REPO}/blob/main/${href.replace(/^\.?\//, '')}` : null;
    return url ? `<a href="${url}">${label}</a>` : label;
  });
  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${codes[Number(i)]}</code>`);
}

function longDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

const CHEVRON =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';

/** The timeline's list items: the newest open, the others folded. */
export function renderReleases(md) {
  const versions = parseChangelog(md);
  return versions
    .map((v, i) => {
      const latest = i === 0;
      const first = i === versions.length - 1;
      const breaking = v.parts.some((p) => p.items.some((it) => /^\*\*Breaking:?\*\*/.test(it)));
      const pills = [
        latest ? '<span class="pill pill--latest">Latest</span>' : '',
        breaking ? '<span class="pill pill--breaking">Breaking</span>' : '',
        first ? '<span class="pill">First release</span>' : '',
      ].join('');
      const parts = v.parts
        .map((p) => `<div class="release__part release__part--${p.key}"><h3>${PARTS[p.key] ?? escape(p.key)}</h3><ul>${p.items.map((it) => `<li>${inline(it)}</li>`).join('')}</ul></div>`)
        .join('');
      const link = `<a class="release__link" href="${REPO}/releases/tag/v${v.version}">View ${v.version} on GitHub →</a>`;
      const body = latest
        ? `${parts}${link}`
        : `<details class="release__more"><summary><span class="release__show">Show what changed</span><span class="release__hide">Hide what changed</span>${CHEVRON}</summary>${parts}${link}</details>`;
      return (
        `<li class="release${latest ? ' release--latest' : ''}" id="v${v.version}"><article class="release__card">` +
        `<div class="release__top"><h2>${v.version}</h2>${pills}<time datetime="${v.date}">${longDate(v.date)}</time></div>` +
        (v.summary ? `<p class="release__sum">${inline(v.summary)}</p>` : '') +
        `${body}</article></li>`
      );
    })
    .join('\n');
}
