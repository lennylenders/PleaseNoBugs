/**
 * The home page's board, on this machine: a real server with the rules the
 * published one has, in memory, so trying the site never posts on the real
 * board and a restart starts over.
 *
 *   npm run build && node site/board.mjs   →   http://localhost:8790, project "site"
 *
 * Its owner is the widget demo's test wallet, whose key is in this repository
 * on purpose (`packages/widget/demo/serve.mjs`). To answer as the
 * owner in a browser, paste the line this prints into the console of the site
 * and reload: the page signs with that test key instead of the Nimiq Hub (see
 * `dev/testkey.js`). Never on the published site, whose owner is a real wallet.
 */
import { createApp, MemoryStore, newProject } from '@pleasenobugs/server';

const Nimiq = await import('@nimiq/core');
const PORT = Number(process.env.PORT) || 8790;

// The same test key as the demo's owner, as a JWK for dev/testkey.js.
const seed = 'c3'.padStart(64, '0');
const pub = Nimiq.PublicKey.derive(Nimiq.PrivateKey.fromHex(seed));
const b64u = (bytes) => Buffer.from(bytes).toString('base64url');
const jwk = { kty: 'OKP', crv: 'Ed25519', d: b64u(Buffer.from(seed, 'hex')), x: b64u(pub.serialize()) };

const store = new MemoryStore();
await store.putProject(
  newProject({
    id: 'site',
    name: 'PleaseNoBugs',
    // Any local port, since the site's server moves on when 5190 is taken.
    origins: Array.from({ length: 10 }, (_, i) => `http://localhost:${5190 + i}`),
    owner: pub.toAddress().toUserFriendlyAddress(),
    // As the published board: no screenshots, and posts show at once.
    rules: { screenshots: 'off', approve: false },
  }),
);

// Something on the board, as if approved already.
const ago = (h) => Date.now() - h * 3_600_000;
const seeded = [
  { id: 's1', kind: 'idea', text: 'A Svelte example in the README would help.', at: ago(30) },
  { id: 's2', kind: 'review', text: 'Pasted two lines and it worked inside Nimiq Pay.', at: ago(8), rating: 5 },
  { id: 's3', kind: 'bug', text: 'The configurator preview is cut off on my small phone.', at: ago(2) },
];
// Two with a name and an identicon, one anonymous, as people choose.
const names = ['Mira', undefined, 'Sam'];
for (const [i, p] of seeded.entries()) {
  const author = `NQ00SEED${i}`;
  await store.createPost({ projectId: 'site', author, anon: !names[i], status: 'open', ...p });
  if (names[i]) await store.setName('site', author, names[i]);
}

// The Apps page reads its list from a collecting server: locally this one,
// with made-up apps, so the page has something to show without the real
// collector. The same sample as the Figma design ("Apps showcase", B), on
// addresses that lead nowhere (.example).
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const PRAISE = [
  'Works great.', 'Easy to use, and fast.', 'Love it.', 'Does what it says.', 'Nice design.',
  'Useful every day.', 'Simple and clear.', 'My friends use it too.', 'Paying in NIM was smooth.',
  'Great idea, well made.', 'Exactly what I needed.',
];
const DOUBTS = [
  'Good, but it could be faster.', 'Could use a dark mode.', 'A bit slow at times.',
  'It crashed once. It was fixed the next day, though.', 'Nice, but I miss a few things.',
];
const sampleApps = [
  // name, address, line, colour, headline on its screenshot (null: none), reviews, average, newest review, how long ago
  ['Coffee Tab', 'coffeetab', 'Split the bill at the café and settle up in NIM.', '#5b3a29', 'Split a bill', 31, 4.8, 'Splitting the bill took two taps. My friends finally pay me back.', 2 * DAY],
  ['Hexa Run', 'hexarun', 'A running game where every lap earns a little NIM.', '#1f6feb', 'Start a run', 54, 4.6, 'Fun little runs, and the NIM shows up right away.', 5 * HOUR],
  ['Wallet Watch', 'walletwatch', 'Every Nimiq address you care about, in one list.', '#0f766e', 'Addresses', 12, 4.5, 'Clean and fast. I check my addresses every morning.', 7 * DAY],
  ['Quiz Night', 'quiznight', 'Weekly quizzes with friends, a small NIM prize for the winner.', '#7c3aed', 'Tonight, 8 pm', 18, 4.4, 'Great on a Friday night. More music rounds, please!', 3 * DAY],
  ['Tip Jar', 'tipjar', 'Let your readers tip you in NIM with one tap.', '#e9a00b', 'Tip a writer', 9, 4.2, 'My readers tip a lot more now that it’s one tap.', DAY + HOUR],
  ['Swap Corner', 'swapcorner', 'Swap stickers and game items with other players.', '#e5484d', null, 7, 4.0, 'Easy swaps. I wish there were more items.', 14 * DAY],
  ['Pixel Pets', 'pixelpets', 'Raise a pixel pet and swap its toys with friends.', '#db2777', 'Your pets', 2, 5.0, 'Cutest game in Nimiq Pay.', 4 * DAY],
  ['Shop Lane', 'shoplane', 'A small web shop that takes NIM at checkout.', null, null, 0, null, null, 0],
];

/** Each review on its own board: the newest as in the design, the older ones made up around the average. */
function reviewsOf(n, average, newest, ago) {
  const ratings = Array(n).fill(5);
  let short = Math.round(n * (5 - average));
  for (let i = n - 1; short > 0; i = i <= 1 ? n - 1 : i - 1) {
    if (ratings[i] > 1) {
      ratings[i]--;
      short--;
    }
  }
  return ratings.map((rating, i) => {
    const pool = rating >= 5 ? PRAISE : DOUBTS;
    return { rating, text: i ? pool[i % pool.length] : newest, at: Date.now() - ago - i * 1.5 * DAY };
  });
}

/** A made-up screenshot, as the cards in Figma draw one: a browser, a headline, a button, three cards. */
function screenshot(name, colour, headline) {
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="668" height="420" viewBox="0 0 668 420">
  <rect width="668" height="420" fill="#ffffff"/><rect width="668" height="420" fill="${colour}" fill-opacity="0.12"/>
  <rect width="668" height="48" fill="#ffffff"/><circle cx="24" cy="24" r="6" fill="#e4e4e7"/><circle cx="44" cy="24" r="6" fill="#e4e4e7"/><circle cx="64" cy="24" r="6" fill="#e4e4e7"/>
  <text x="96" y="30" font-family="system-ui, sans-serif" font-size="18" font-weight="900" fill="${colour}">${name}</text>
  <rect x="480" y="20" width="40" height="8" rx="4" fill="#d4d4d8"/><rect x="532" y="20" width="40" height="8" rx="4" fill="#d4d4d8"/><rect x="584" y="20" width="44" height="8" rx="4" fill="#d4d4d8"/>
  <text x="40" y="130" font-family="system-ui, sans-serif" font-size="40" font-weight="900" fill="#111111">${headline}</text>
  <rect x="40" y="156" width="280" height="12" rx="6" fill="#d4d4d8"/><rect x="40" y="180" width="220" height="12" rx="6" fill="#d4d4d8"/>
  <rect x="40" y="214" width="140" height="44" rx="22" fill="${colour}"/>
  <rect x="380" y="84" width="248" height="190" rx="20" fill="${colour}" opacity="0.85"/>
  <rect x="40" y="300" width="184" height="84" rx="16" fill="#ffffff"/><rect x="242" y="300" width="184" height="84" rx="16" fill="#ffffff"/><rect x="444" y="300" width="184" height="84" rx="16" fill="#ffffff"/>
</svg>`);
}

for (const [i, [project, host, about, color, headline, n, average, newest, ago]] of sampleApps.entries()) {
  const reviewList = n ? reviewsOf(n, average, newest, ago) : [];
  const stars = n ? Math.round((reviewList.reduce((t, r) => t + r.rating, 0) / n) * 10) / 10 : null;
  const instance = `sample-${i}`;
  await store.putTelemetry({
    instance,
    project,
    version: '0.8.0',
    receivedAt: Date.now() - i * HOUR,
    reviews: n,
    stars,
    url: `https://${host}.example/`,
    about,
    color,
    reviewList,
  });
  if (headline) await store.putTelemetryImage(instance, project, 'image', { type: 'image/svg+xml', data: screenshot(project, color, headline) });
}
// One with a real logo, a drawing as many sites have.
await store.putTelemetryImage('sample-1', 'Hexa Run', 'logo', {
  type: 'image/svg+xml',
  data: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" fill="#1f6feb"/><path d="M14 11h12l6 9-6 9H14l-6-9z" fill="#fff"/></svg>'),
});
// As on the real collector: an app from a server before 0.8 (stars, no
// words), one app from several servers (only the latest counts), one
// without a link (not shown) and the makers' old app, left out.
const older = [
  ['Lotto Hexa', 'lottohexa', 6, 3.8, '0.7.0'],
  ['Hexa Run', 'hexarun', 3, 2.1, '0.7.0'],
  ['Quiet App', null, 4, 4.5, '0.7.0'],
  ['Shitti', 'shitti', 2, 3, '0.7.0'],
];
for (const [i, [project, host, reviews, stars, version]] of older.entries()) {
  await store.putTelemetry({
    instance: `sample-old-${i}`,
    project,
    version,
    receivedAt: Date.now() - (20 + i) * HOUR,
    reviews,
    stars,
    url: host ? `https://${host}.example/` : null,
    about: null,
    color: null,
    reviewList: null,
  });
}

createApp({ store, postsPerIpDay: 20, collect: true }).listen(PORT, () => {
  console.log(`Local board on http://localhost:${PORT}, project "site": screenshots off, posts show at once`);
  console.log('To sign as its owner without a wallet, run this in the site\'s console and reload:');
  // The proof remembered for the old key goes too, or the board would go on
  // seeing the visitor it was before.
  console.log(
    `  localStorage.setItem('pleasenobugs.testkey', ${JSON.stringify(JSON.stringify({ jwk }))}); ` +
      `Object.keys(localStorage).filter((k) => k.startsWith('pleasenobugs.proof.')).forEach((k) => localStorage.removeItem(k))`,
  );
});
