# pleasenobugs

The [PleaseNoBugs](https://github.com/lennylenders/PleaseNoBugs) widget: a
feedback board in one tag, plus the headless client it is built on. Inside
Nimiq Pay it signs with the user's wallet by itself; everywhere else it reads,
and your app can hand it a signer.

You need a PleaseNoBugs server for it to talk to: see
[Quick start](https://github.com/lennylenders/PleaseNoBugs#quick-start).

## Install

With a script tag, no build step:

```html
<script src="https://unpkg.com/pleasenobugs@0.8"></script>
<please-no-bugs project="YOUR_PROJECT_ID" server="https://YOUR_SERVER" mode="floating"></please-no-bugs>
```

That puts a round button in the corner. `@0.8` brings the fixes for 0.8 by
itself; a new minor version, which may change how the board looks, only when
you change the number. With a bundler:

```bash
npm install pleasenobugs
```

```js
import 'pleasenobugs'; // registers <please-no-bugs>
```

Works in React, Vue, Svelte or plain HTML: it is a custom element, so write
its attributes as they are. TypeScript types are included.

## Three ways to show it

| `mode` | What it does |
|---|---|
| `inline` (default) | Fills the element. Give it a height, or it grows with its posts. |
| `floating` | A round button in the corner. A tap grows it into the panel; closing shrinks it back into the button. Without the motion when the phone asks for less. |
| `overlay` | Over the page, right now. |

Each opens on the tiles (bug, idea, review), with the board one tap under
them. `start="board"` opens on the board instead.

`floating` and `overlay` are a sheet from the bottom on a phone, up to nearly
the top of the screen, with a sliver of your app still in view above it,
dimmed (`--pnb-sheet-top`). The tiles and writing are equally high, so picking
a tile only changes what is in the sheet. It puts the cursor in the field, so
the keyboard opens with it, and the send button stays above the keyboard. A tap on that sliver, a swipe down on the sheet's top or its X
closes it. From 640 pixels wide they are a panel in the bottom-right corner
instead, 375 wide and up to 640 tall, over a dimmed page; a click beside it or
Escape closes it.

From a button of your own:

```js
import { open } from 'pleasenobugs';
menuItem.onclick = () => open({ project: 'YOUR_PROJECT_ID', server: 'https://YOUR_SERVER' });
```

## Attributes, properties and events

| Attribute | |
|---|---|
| `project`, `server` | Required. |
| `mode` | `inline`, `floating` or `overlay`. |
| `start` | `tiles` (default) or `board`: what opens first. A `readonly` board is always the board, and so is the board for somebody not signed in outside Nimiq Pay: they read first, and **Send feedback** (or a vote) asks them to sign in, in a sheet, before the tiles. |
| `theme` | `light` (default): minimal, white with near-black words and buttons. `dark`: the same on near-black. `pleasenobugs`: dark purple with raised turquoise buttons. `nimiq`: the Nimiq Foundation's 2026 brand, navy on white with a gold round button. `nimiq-dark`: the same on navy. `nimiq-pay`: the look of the Nimiq Pay app, for mini apps that live in it (light only; see [Theming](#theming)). |
| `lang` | The language of your `strings`, so dates follow it: `nl` writes "14 sep". English by default. |
| `app-name` | What answers are signed with ("My app says"). Defaults to the project's name. |
| `name` | A display name you already know, filled in when a user who has not chosen one on this board is asked for one on their first post. |
| `logo` | The image before the board's title, and before your app's messages in a conversation. PleaseNoBugs' own little bug when absent; a URL for your app's own logo (about 22px high is how it shows on the title, 18px in a conversation); `none` for no logo. |
| `kinds` | Which kinds to offer, of the ones your project takes: `bug,idea,review` by default. `kinds="bug,idea"` leaves reviews off the tiles and out of the list. |
| `screenshots` | Who sees screenshots on bugs and ideas. On the board for everyone by default, each one only after its author ticks that everyone may see it. `owners` keeps them for your eyes only; `off` leaves the "Add a screenshot" button out. An unknown value counts as `owners`. The project's own rule (`PNB_PROJECT_SCREENSHOTS` on the server) wins when it is stricter. |
| `names` | `off` leaves the name and "Post anonymously" out of Settings and never asks for a name: every post is anonymous, with no name and no identicon. |
| `readonly` | The board to read and scroll through, nothing else: no **Send feedback**, no votes (the count still shows), no "Sign in", and it never asks a wallet or sends a proof, not even inside Nimiq Pay. Every post shows as anonymous and without its screenshot, whatever its author chose, because a read-only board is usually shown somewhere other than the app its authors wrote for. |
| `demo` | A board of sample posts in the page's memory, with no server: `<please-no-bugs demo>`. Voting and writing work, nothing is sent or stored, and a reload starts over. For trying the widget, or showing it off. `demo="owner"` is the same board as its owner sees it: answer, set a status and "Fixed in", write updates. With a `server`, a demo still keeps its posts in the page and asks that server only for the identicons. |
| `screen` | With `demo` only: hold one screen in view, `button`, `tiles`, `board`, `write`, `sent` or `updates`. What the website's Make it yours uses to show each part. |

| Property | |
|---|---|
| `signer` | How to sign outside Nimiq Pay (below). |
| `appLogin` | Your app's own login signature, so nobody signs twice (below). |
| `context` | Sent with every bug report, to owners only: `{ version: '1.4.0' }`. |
| `noise` | Words common in your app, so "said already?" ignores them: `['nim', 'wallet']`. |
| `strings` | Override any text, or put the whole board in your app's language: `{ 'board.title': 'Ideas box' }`. The widget ships in English; the keys and the English are in `src/i18n.ts`. |
| `samples` | With `demo` only: the posts the demo board starts with, instead of its own, and no updates: `[{ kind: 'idea', text: 'Pin my contacts', votes: 12 }]`. |

Events: `pleasenobugs:posted` (`detail: { id, kind }`) and `pleasenobugs:close`.

## What your users see

Tapping **Send feedback**, at the foot of the board, opens three tiles: **Report a bug**, **Share an idea** and
**Write a review**. A review is one to five stars and a few words, shown on the
board with the average on top, so people can see what others like about your
app. Somebody whose mind changed writes a new one: only each person's newest
counts, and the ones before it stay on their page.

A post goes out with **the user's wallet identicon and a name**, never their
whole address. The name is asked for once, as their first post goes up, and
changed any time in **Settings**, behind their identicon in the top right;
changing it changes it on their earlier posts too. Without a name, others see
the address cut short (`NQ12 … AB34`). **"Post anonymously"**, also in
Settings, leaves name and identicon off every post. Tapping somebody's
identicon or name opens **their page**: how many bugs, ideas and reviews they
wrote on this board, since when, and those posts. Only this board, never other
apps', and never their anonymous or private posts. Outside Nimiq Pay,
Settings also has **Log out**. Top or Newest is chosen in the **Filter**
panel, with the kind and the status. The identicon is
drawn by your PleaseNoBugs server (`/v1/identicons/…`), like screenshots, so
the page needs that server in its `img-src`.

A bug or an idea can carry **a screenshot, shown on the board** under the
post, so everybody can see what is meant. Before picking one the user reads
that everyone will see it and should check it for a balance, an address or a
name; after picking, **nothing is sent until they tick "I checked it: everyone
may see this screenshot"** under the picture. The widget redraws it as a JPEG
before sending, which leaves the photo's location and camera details behind.

You see every screenshot on the page where you answer a post, and can **take
one off the board** there while the post stays up, or hide the whole post. A
screenshot is deleted by itself when you mark the post Fixed, Done or Not doing, or
when the post is thrown away. Taking one off stops it being shown; it cannot
take it back from anybody who already saved it.

**Approving first.** On a project made with `PNB_PROJECT_APPROVE=on`, a new
post waits until an owner approves it. Its author sees it on the board marked
"Waiting for approval", and "Feedback sent!" says it shows once approved;
nobody else sees it yet. Owners see it too, and approve it on the page where
they answer it. Your own posts as an owner never wait.

With `screenshots="owners"` they stay yours alone, never the board and not
even their author: the warning says so instead, and there is nothing to tick.
Any screenshot sent without that tick keeps that promise, whatever you change
later.

If your page has a Content Security Policy, screenshots on the board load as
plain images from your server, so `img-src` needs your server next to
`connect-src`.

**Fixed, and where.** When you mark a bug **Fixed** or an idea **Done**, the page asks
for the version it shipped in and a link to the fix, a commit, a pull request
or a release. Both are optional; only github.com and gitlab.com links are
accepted. The card then says "Fixed in 1.4.2 · View on GitHub" (or GitLab)
for everybody,
and whoever reported it gets a note on top of their board, "Your bug is fixed"
with "v1.4.2" beside it, until they have seen it: a tap opens their post. With
more than one fixed, the newest lies on top with the others peeking out under
it, and a tap opens Updates; a built idea gets a note of its own. Which notes
were seen is remembered in the browser, as post ids and nothing else.

**Leaving halfway.** Whatever somebody typed is still there when they come
back, until they send it, log out or close the tab. It stays in their browser.
On a phone the back button goes one screen back inside the widget, and closes
it from the first screen; your app's own address and history are left as they
were.

**Updates.** The megaphone on the board opens the Updates page:
what changed in your app, newest first, each one opening its page on GitHub
or GitLab.
Anybody can read it, signed in or not. You write one with **+** there: a
title, a version, a GitHub or GitLab link, a few lines, and which open bugs and ideas
it fixes. Those you tick are marked Fixed (bugs) or Done (ideas) with that version and link, and their
authors get the note. Until you write the first one, only you see the button,
or with `theme="nimiq-pay"` everybody does, and the page says there are none yet.

## Theming

Pick a theme with the `theme` attribute: `light`, `dark`, `pleasenobugs`,
`nimiq`, `nimiq-dark` or `nimiq-pay`. The same list is exported as `THEMES`,
for a theme picker of your own:

```js
import { THEMES } from 'pleasenobugs'; // ['light', 'dark', ...]
```

**`nimiq-pay`** is more than colours: it draws the board the way Nimiq Pay
draws its own sheets (a centred header with the app's rating, the search with
Filter inside it, flat rows, a bar at the foot with Send feedback). Light only,
like Nimiq Pay. It asks for the fonts **Mulish** and **Fira Mono**, which the
widget does not load itself: most Nimiq apps have Mulish already, and without
them it takes your app's font. Both are free (SIL Open Font License), for
example from [Fontsource](https://fontsource.org/fonts/mulish):

```sh
npm install @fontsource/mulish @fontsource/fira-mono
```

```js
import '@fontsource/mulish/400.css';
import '@fontsource/mulish/600.css';
import '@fontsource/mulish/700.css';
import '@fontsource/fira-mono/500.css';
```

The widget lives in a shadow root, so your CSS cannot break it. These custom
properties cross that boundary on purpose and are the theming API: set any of
them on the element to change one part of the look. The defaults below are the
`light` theme; each other theme sets some of them again
([`src/themes/`](src/themes)).

```css
please-no-bugs {
  --pnb-bg: #fff;                       /* the page */
  --pnb-surface: #f4f4f5;               /* a card */
  --pnb-surface-2: #ececee;             /* a chip or field inside a card */
  --pnb-sunken: #ececee;                /* the Top/New trough */
  --pnb-line: #e4e4e7;
  --pnb-text: #111;
  --pnb-text-quiet: #6b6b72;
  --pnb-accent: #111;
  --pnb-accent-fill: var(--pnb-accent); /* what buttons are painted with; may be a gradient */
  --pnb-on-accent: #fff;
  --pnb-danger: #d23b2f;
  --pnb-on-danger: #fff;                 /* the words on a danger button (Delete) */
  --pnb-bug: #e5484d;  --pnb-idea: #8b5cf6;  --pnb-review: #e9a00b;
  --pnb-planned: #8a8fb8;  --pnb-done: #21bca5;  --pnb-declined: #8a8fb8;
  --pnb-on-dot: #fff;                    /* the glyph on a chip's dot; or per kind and status: */
  --pnb-on-bug: var(--pnb-on-dot);       /* --pnb-on-idea, -review, -planned, -done, -declined */
  --pnb-star: #f5a524;
  --pnb-filter: color-mix(in srgb, var(--pnb-text) 16%, var(--pnb-bg)); /* the chosen filter, and the chosen status in your answer sheet: a state, so grey, not the button black */
  --pnb-on-filter: var(--pnb-text);      /* and its words */
  --pnb-tile-bug: var(--pnb-bug);        /* the three tiles; may be gradients */
  --pnb-tile-idea: var(--pnb-idea);
  --pnb-tile-review: var(--pnb-review);
  --pnb-tile-ink: #fff;                  /* the words on them */
  --pnb-tile-ink-bug: var(--pnb-tile-ink); /* the words on one tile (-idea, -review too) */
  --pnb-tile-dot-bug: transparent;       /* a disc behind each tile's glyph (-idea, -review too) */
  --pnb-tile-glyph-bug: var(--pnb-tile-ink-bug); /* and the glyph's colour (-idea, -review too) */
  --pnb-tile-icon: 44px;                 /* the box the glyph sits in */
  --pnb-choose-title: var(--pnb-text);   /* the title above the tiles */
  --pnb-title-board: var(--pnb-text);    /* the title in the board's bar */
  --pnb-title-write: var(--pnb-text);    /* the title above the form */
  --pnb-card: #fff;                     /* the posts and the rating on the board, */
  --pnb-card-text: var(--pnb-text);      /* their words, */
  --pnb-card-quiet: var(--pnb-text-quiet); /* and their names, dates and counts */
  --pnb-field: var(--pnb-surface);      /* every field you type in (form, search, answer, update), */
  --pnb-field-text: var(--pnb-text);     /* what is typed in it, */
  --pnb-field-quiet: var(--pnb-text-quiet); /* its hint while empty, */
  --pnb-field-line: var(--pnb-line);     /* and the line round it */
  --pnb-field-in-card: var(--pnb-surface); /* a field inside a card: the version and link under "Fixed in" */
  --pnb-news: var(--pnb-surface-2);      /* the note on top of the board ("... answered your idea"), */
  --pnb-news-line: var(--pnb-accent);    /* its line, */
  --pnb-news-text: var(--pnb-text);      /* its words, */
  --pnb-news-link: var(--pnb-accent);    /* its link, */
  --pnb-news-quiet: var(--pnb-text-quiet); /* and its small words and close */
  --pnb-filter-btn: #fff;               /* the Filter button: its ground, */
  --pnb-filter-btn-text: var(--pnb-text); /* its word, */
  --pnb-filter-btn-line: var(--pnb-line); /* and its line */
  --pnb-bar-icon: var(--pnb-text);       /* the icons in every bar: close, back, updates, new post */
  --pnb-vote: var(--pnb-surface-2);      /* the vote button, */
  --pnb-vote-text: var(--pnb-card-text); /* its count, */
  --pnb-vote-on: var(--pnb-accent);      /* a vote you gave, */
  --pnb-on-vote-on: var(--pnb-on-accent); /* and its count */
  --pnb-choose-link: var(--pnb-text-quiet); /* "See the board" under the tiles */
  --pnb-form-quiet: var(--pnb-text-quiet); /* the small words in a form */
  --pnb-switch: var(--pnb-surface-2);    /* a switch when off, */
  --pnb-switch-line: var(--pnb-line);    /* its line, */
  --pnb-switch-knob: var(--pnb-text-quiet); /* its knob, */
  --pnb-switch-on: var(--pnb-accent);    /* the switch when on, */
  --pnb-on-switch-on: var(--pnb-on-accent); /* and its knob */
  --pnb-shot-line: var(--pnb-line);      /* the line round "Add screenshot" */
  --pnb-sent: var(--pnb-bg);             /* behind "Feedback sent!" */
  --pnb-sent-title: var(--pnb-text);     /* its title, */
  --pnb-sent-note: var(--pnb-text-quiet); /* its small words and "Back to the board", */
  --pnb-sent-check: var(--pnb-done);     /* and the disc behind its tick */
  --pnb-on-sent-check: #fff;            /* the tick itself */
  --pnb-raise: none;                    /* a filled button's shadow; `pleasenobugs` raises it */
  --pnb-raise-pressed: none;            /* its shadow while pressed */
  --pnb-raise-sink: 0px;                /* how far it sinks when pressed */
  --pnb-fab: var(--pnb-accent-fill);     /* the round floating button, and Send feedback at the foot of the board */
  --pnb-on-fab: #fff;                   /* its glyph */
  --pnb-fab-shadow: 0 8px 24px rgba(0, 0, 0, 0.16); /* its shadow, */
  --pnb-fab-edge: 0 2px 6px rgba(0, 0, 0, 0.12); /* the crisp edge Send feedback adds to it, */
  --pnb-fab-shadow-pressed: var(--pnb-fab-shadow); /* pressed, */
  --pnb-fab-squeeze: 0.94;              /* and how small it gets pressed */
  --pnb-radius-panel: 16px;              /* the panel on a wide screen */
  --pnb-radius: 10px;
  --pnb-radius-sheet: 16px;              /* the sheet on a phone, and sheets inside */
  --pnb-sheet-top: 12px;                 /* how much of your app stays in view above the sheet on a phone */
  --pnb-radius-pill: 999px;  /* filters, chips, votes, Top/New, buttons */
  --pnb-font: inherit;       /* your app's font */
  --pnb-z: 2147483000;       /* overlay and floating button */
  --pnb-inset-top: env(safe-area-inset-top, 0px);       /* what covers the screen's top */
  --pnb-inset-bottom: env(safe-area-inset-bottom, 0px); /* and its bottom */
}
```

**Inside Nimiq Pay** a page starts under Pay's own bar, and the widget leaves
out the room for the status bar that is already above it. If your app measures
something else that covers the page, set the two insets yourself. Only the
overlay and the floating button use them; an inline board ignores both.

## Reusing your app's own login

If your app already has users sign a fixed login message, hand that signature
to the widget and nobody signs twice:

```js
board.appLogin = { address, publicKey, signature, message: 'Sign in to My app' };
```

The project has to accept that message first: set `PNB_PROJECT_LOGIN_MESSAGE`
on your server (on a server that already runs, set it and restart; with one
project it is added to that one), or use the dashboard or
`create-project --login-message`. If your login message changes every time,
because it carries a date or a random code, give its fixed start followed by
`*`, like `Sign in to My app*` (at least 12 characters before the `*`). Set
`appLogin` to `null` when the user logs out of your app.

This is how a mini app in Nimiq Pay, or a website with its own wallet login,
lets its users post and vote without signing anything again. Without it, the
widget asks the wallet to sign once by itself, at the first vote or post:
inside Nimiq Pay a short confirmation, kept for a month; in a browser through
the Nimiq Hub, kept until the tab closes.

## Signing outside Nimiq Pay

Give the element a function that signs a message and says which address did.
With the Nimiq Hub:

```js
import HubApi from '@nimiq/hub-api';
const hub = new HubApi('https://hub.nimiq.com');
const hex = (b) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');

document.querySelector('please-no-bugs').signer = async (message) => {
  const r = await hub.signMessage({ appName: 'My app', message });
  return { address: r.signer, publicKey: hex(r.signerPublicKey), signature: hex(r.signature) };
};
```

Inside Nimiq Pay, leave the signer off: the widget signs with the user's own
wallet there. `insideNimiqPay()`, from the package (or on `PleaseNoBugs` with
the script tag), says where you are.

With a signer and outside Nimiq Pay, somebody who is not signed in reads the
board first; **Send feedback** or a vote opens a sheet that asks them to sign
in, since signing opens a wallet window there, and then carries on. Without a
signer outside Nimiq Pay, the board is read-only and says "Sign in with your
Nimiq wallet to post and vote" when somebody tries to post.
On a website with its own wallet login, that is the moment to hand the login
over with `appLogin` (above): set it once the user has signed in to your site,
and back to `null` when they sign out.

## Headless

Everything the widget does goes through a client you can use directly, with no
UI and no Preact:

```js
import { createClient, sortPosts, createMatcher } from 'pleasenobugs/client';

const client = createClient({ server: 'https://YOUR_SERVER', project: 'YOUR_PROJECT_ID' });
const board = await client.board();          // never asks the wallet
if (board.ok) render(sortPosts(board.data.posts, 'top'));
await client.post({ id: crypto.randomUUID(), kind: 'idea', text: 'Dark mode' });   // asks once, then remembers
await client.post({ id: crypto.randomUUID(), kind: 'review', text: 'Love it', rating: 5 });
const shot = await client.shot(postId);      // the screenshot as a Blob: on the board, or yours as an owner
const src = client.shotUrl(postId);          // a board screenshot's address, for an <img>
const news = await client.updates();         // what changed in the app; never asks the wallet
// The conversation under a post: the app any time, its author right after the app.
await client.say(postId, { id: crypto.randomUUID(), text: 'A Pixel 7, every time.' });
await client.editMessage(postId, messageId, { text: 'A Pixel 8, every time.' });   // your last, until answered
await client.unsay(postId, messageId);
```

Every call answers `{ ok: true, data }` or `{ ok: false, status, error }`, and
never throws.

## Try it

```bash
npm run build && npm run demo -w pleasenobugs
```

Opens a demo on http://localhost:5180 with a seeded board and three fake
wallets to switch between. The demo server signs for them; nothing in the
package does.
