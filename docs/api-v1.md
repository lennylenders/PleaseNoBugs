# PleaseNoBugs API, version 1

This is the contract between the server and everything that talks to it: the
widget, the headless client, the dashboard, and anybody writing their own. The
types named here live in [`@pleasenobugs/core`](../packages/core/src/types.ts),
which is the single source of truth; this document explains them.

## Compatibility, which is the point of the `/v1`

Everything in this file may **grow** inside v1 and nothing may **break**:

- New routes, new optional request fields and new response fields can be added
  at any time. **A client must ignore fields it does not know.**
- No field changes type or meaning, no route disappears, no error code is
  renamed. Anything that has to do one of those things is a `/v2`, and `/v1`
  keeps answering alongside it.

That is what lets the board keep improving without breaking an app somebody
shipped months ago and never touched again.

## Concepts

**Project.** One app using the board. Its `id` is public and sits in the
widget's markup. It has a name, one or more **owners** (wallet addresses), the
**origins** the widget may run on, and its **rules**.

**Post.** A `bug`, an `idea` or a `review`. Bugs and ideas have a status the
owners set; a review has 1 to 5 stars instead (`rating`) and stays `open`,
since nothing about an opinion gets planned or fixed.

**Conversation** *(0.3.0)*. Under a post, the app (any owner, speaking for
it) and the post's author write in turns: the app whenever it likes, the
author **only right after a message from the app**, and only on a bug or an
idea that is not `done` or `declined`. So an owner can ask what they need to
know to fix something, and the author can answer, without the board becoming
a chat between strangers: nobody else writes there. A review gets one answer
from the app and none back. Before 0.3.0 a post had at most one reply; that
reply is now the app's first message.

**`kind` grows.** `review` came after 0.1.1, and a client must expect kinds it
does not know: skip the post rather than fail on it. A project only receives
kinds listed in its `rules.kinds`.

**Rules that came with 0.2.0**, both absent on older projects:
`rules.screenshots` (`board`, `owners` or `off`: what the server lets a
screenshot be on this board, whatever a client asks; absent means `board`) and
`rules.approve` (new posts wait for an owner before anybody else sees them;
absent means no). A client should read them, as the widget does, and not offer
what the server will refuse.

**Proof.** A Nimiq wallet signature that says who is asking. See below.

## What never leaves the server

- **The author's wallet address**, named or anonymous. A reader gets `mine:
  true` on their own posts and nothing about anybody else's. A post that is
  not anonymous shows the author's identicon instead (`face`, *0.4.0*): a
  code for the picture their wallet shows, which cannot be turned back into
  the address.
- **Who voted.** A post carries a count and whether *you* voted, never the list.
- **The context of a post** (version, platform), except to its project's owners.
- **A screenshot its author did not put on the board**, except to its
  project's owners. Not even the author gets it back: on a wallet app a
  screenshot can show a balance or an address, and it was sent for the people
  fixing the bug. One its author *did* put on the board is as public as the
  post's text, until an owner takes it off.

Anonymous means "not shown", never "not known": the daily limit and one vote
per wallet are both questions about who, so the address is stored.

## Authentication

Reading a board needs no proof. Writing, voting and anything an owner does
needs one, sent as a single header:

```
Authorization: Nimiq <base64url(JSON.stringify(proof))>
```

where `proof` is a `LoginProof`:

```ts
{ address: string; publicKey: string; signature: string; origin: string; issued: number }
```

`origin` and `issued` are in the proof because they are in the signed message
and the server has to rebuild that message byte for byte. The project is not:
it is the one in the URL, which is what makes the proof useless on any other
board. A request that carries a header which is not a valid proof answers
`401`, even on a route that would work without one, so the client knows to ask
the wallet again rather than silently reading as a stranger.

### The message that is signed

The wallet signs exactly the string `loginMessage()` in core produces:

```
PleaseNoBugs login
Project: <project id>
Origin: <origin the widget runs on>
Issued: <ISO 8601 timestamp>
```

The server rebuilds those bytes from the proof and the project in the URL, and
checks the signature the way the Nimiq Keyguard makes it: Ed25519 over
`SHA256("\x16Nimiq Signed Message:\n" + message.length + message)`. Both Nimiq
Pay and the Nimiq Hub sign through the Keyguard, so both produce valid proofs.

**Why the message names a project and an origin.** One server serves many
apps. If every app had its users sign the same sentence, any app could collect
those signatures and post as its users on every other app's board. Naming the
project and the origin makes a proof useless anywhere but where it was given.

### What the server checks

1. The signature is valid for the rebuilt message and `publicKey`.
2. `publicKey` derives to `address`.
3. The proof's origin matches the request's `Origin` header when there is
   one, and is one of the project's `origins`. The second failing answers
   `403 origin_not_allowed` rather than `401`, because it is almost always a
   developer who has not added their domain yet, and telling them so is kinder
   than a login that mysteriously never works.
4. `issued` is no more than 5 minutes in the future and no more than
   `LOGIN_TTL_MS` (30 days) in the past. After that the widget asks again.

Any other failure answers `401 unauthorized`, without saying which check
failed.

### App logins

An app that already has a wallet login has its users sign a fixed sentence of
its own ("Sign in to My app"). Asking them to sign a second one for the board
is friction, and in a browser it can mean a Hub popup that strands people on
phones. So a project may list its own login messages (`loginMessages`, set by
an owner), and a proof over one of those is accepted **on that project and no
other**:

```ts
{ address, publicKey, signature, origin, issued: 0, message: 'Sign in to My app' }
```

- The server verifies the signature over `message` itself, and only if the
  project lists that exact string, byte for byte.
- **A listed message ending in `*` means "starts with"** *(0.4.0)*: for an app
  whose login message carries something that changes every time (a date, a
  nonce), the owner lists the fixed start, like `Sign in to My app*`, and any
  message that begins with it is accepted, up to 1000 characters. The fixed
  start must be at least 12 characters, so it can only ever mean that app's
  own sentence; a bare `*` or `Sign in*` is refused. Our own `PleaseNoBugs
  login` messages never match, whatever is listed.
- **It does not expire**, because the message has no timestamp. That is what
  the owner accepts by listing it, and why the feature is off by default.
- The origin rules apply exactly as for a scoped proof.
- What it costs: anything that can get a user to sign "Sign in to My app" can
  post on My app's board as them. It can already use My app itself as them with
  that signature, so the board adds nothing to that risk.
- Never accepted on the dashboard, and our own `PleaseNoBugs login` format can
  never be listed, so a scoped proof cannot be made permanent this way.

### Dashboard proofs

The dashboard manages several projects at once, so it signs with
`Project: dashboard`. Such a proof is accepted **only** on the project
management routes (marked *dashboard* below) and only from an origin the
server lists as a dashboard (`PNB_DASHBOARD_ORIGINS`). It can never post, vote
or manage a post inside a widget. A server with no dashboard origins accepts no
dashboard proofs at all; self-hosters create projects with the CLI instead.

## Routes

Every route is under `/v1`. Bodies are JSON. `:pid` is a project id, `:id` a
post id.

### Reading

#### `GET /v1/projects/:pid`

The project as anybody may see it: `PublicProject` (`id`, `name`, `rules`).

#### `GET /v1/projects/:pid/posts`

The whole board: a `BoardRead`.

```ts
{
  project: PublicProject;
  posts: Post[];
  me?: Me;          // present only when a valid proof was sent
  updates?: number; // how many updates the project wrote, when it wrote any (0.3.0)
}
```

- **No order is promised.** Sort on the client with `sortPosts()` from core;
  the two orders (`top`, `new`) are a view of one list, not two lists.
- Posts an owner has hidden are left out, except for owners, who get them with
  `hidden: true` so hiding can be undone.
- On a board with `rules.approve`, a post waiting for approval reaches only
  the owners and its own author, with `pending: true`. Everybody else gets the
  board without it.
- A private post *(0.7.0)* reaches only the owners and its own author, always,
  with `private: true`. It is never on the board, and neither is anything
  under it.
- Without a proof every post reads `voted: false, mine: false` and `me` is
  absent.
- A review carries `rating`. A review whose author wrote a newer one since
  carries `older: true` *(0.8.0)*: only each person's newest review counts,
  and the widget shows the older ones only on that person's page. "Each
  person" as others see them: a named review is replaced only by a newer named
  one, an anonymous one only by a newer anonymous one, and only by one that is
  on the board (not hidden, not waiting). An anonymous review that was
  replaced reaches only its author and the owners, so nobody can line it up
  with the one after it.
- A post whose screenshot is on the board carries
  `shot: true` for everybody, read from its `/shot` route. Owners get
  `shot: true` on every post with a screenshot, plus `shotFor`: `board` (on
  the board), `off` (an owner took it off) or `owners` (its author never put it
  on the board, so it can never go there).
- A done bug or idea may carry `fix: { version?, link? }`: the version it
  shipped in and a page on github.com or gitlab.com, both set by an owner (see `manage`).
  Sent to everybody. Never on a post that is not done.
- A post somebody wrote under carries `thread` *(0.3.0)*, oldest first:
  `{ id, from: 'app' | 'author', text, at, edited?, hidden? }[]`. A message
  an owner took off the board is left out for everybody but owners, who get
  it with `hidden: true`. `reply: { text, at }` is the app's latest message,
  kept for clients from before conversations.
- A post that is not anonymous carries `face` *(0.4.0)*: its author's
  identicon, as the twelve digits `identiconCode()` in core makes from their
  address, and `who`, their name, when they have one. `GET
  /v1/identicons/:code.svg` draws it. An anonymous post carries neither.
- A post that is not anonymous and whose author has no name carries `short`
  *(0.5.0)* instead of `who`: the address cut to its first and last four
  characters, `NQ12 … AB34` (`shortAddress()` in core), so people who chose no
  name can still be told apart. Never the whole address, and never on an
  anonymous post.
- Paging may be added later as an optional `cursor` parameter, which is an
  addition rather than a change.

`Me` is what the reader needs before they type anything:

```ts
{ owner: boolean; name?: string; face?: string; short?: string; left: number }
```

`face` *(0.4.0)* is this wallet's own identicon code, so a client can show it
beside the name before anything is posted. `short` *(0.5.0)* is this wallet's
address cut short, what others see on its posts while it has no name.

`left` is how many posts remain in this wallet's rolling day. The allowance
itself is `project.rules.perDay`: **read it from here, never from a copy**, or
the client will say one number while the server refuses at another.

#### `GET /v1/projects/:pid/me` *(proof)*

The same `Me` on its own, for a widget that wants it without the board.

#### `GET /v1/projects/:pid/posts/:id/shot` *(proof for any but a board screenshot)*

The post's screenshot, as the image itself (`image/jpeg`, `image/png` or
`image/webp`). One on the board (`shotFor: 'board'`, under a post that is not
hidden, waiting or private) needs no proof, so a page can show it with a plain `<img>`. Any other
is for owners only. Everybody else gets `404 no_post`, the author included,
the same answer as when there is none: nothing says a screenshot is there that
they may not see.

Sent with `cache-control: no-store`, so taking one off the board takes it off
for the next person who looks, `x-robots-tag: noindex`, `nosniff` and a CSP
that allows nothing.

#### `GET /v1/identicons/:code.svg` *(0.4.0)*

A wallet's identicon, drawn by the server from the code a post carries in
`face`: the same picture Nimiq's wallets show for that address, made with
`@nimiq/identicons`. Belongs to no project and needs no proof. The same code
always draws the same picture, so it is sent with `cache-control: public,
max-age=31536000, immutable`. Anything that is not twelve digits is `404
not_found`.

Drawn here rather than in the widget because the drawings weigh about 88 kB,
more than the whole widget, and a widget should not fetch them from a third
party either. A page showing the board needs this server in its `img-src`,
as it does for screenshots.

#### `GET /v1/projects/:pid/answers` *(proof)*

Your own posts that an owner has answered, newest first, at most 10:

```ts
{ answers: { id: string; text: string; at: number; status?: PostStatus; fix?: PostFix }[] }
```

`at` is when it was answered. `status` and `fix` (0.3.0) say what happened,
so an app can say "fixed in 1.4.2" rather than only that there is news. A status change is an answer too: marking a post
Done is a reply in one word. Hiding a post is **not**, since telling somebody
their post was taken down starts an argument the board has nowhere to hold.
How long to keep showing an answer is the client's decision.

#### `GET /v1/projects/:pid/updates` *(0.3.0)*

What changed in the app, written by its owners, newest first. Anybody may
read it, like the board; a proof is not needed, but one that is sent has to
hold up.

```ts
{
  updates: {
    id: string;
    title: string;
    text?: string;
    version?: string;
    link: string;       // a page on github.com or gitlab.com: every update has one
    at: number;
    posts: string[];    // the bugs and ideas it fixed, of those anybody can see on the board
  }[];
}
```

`posts` leaves out a post that was since hidden, deleted, is waiting for
approval or is private, so an update never names something the board does not
show.

### Writing

#### `POST /v1/projects/:pid/posts` *(proof)*

```ts
{
  id: string;                         // minted by the client, at most 128 chars
  kind: 'bug' | 'idea' | 'review';    // must be in project.rules.kinds
  text: string;                       // trimmed, 1..rules.textMax chars
  anon?: boolean;                     // default true; false shows the author's identicon and name
  context?: Record<string, string>;   // at most 10 keys, values at most 100 chars
  rating?: number;                    // reviews only, and required on one: a whole 1..5
  private?: boolean;                  // 0.7.0, bugs and ideas only: for the owners alone
  shot?: {                            // bugs and ideas only
    type: 'image/jpeg' | 'image/png' | 'image/webp';
    data: string;                     // base64, at most 1 MB decoded
    board?: boolean;                  // true: its author agreed to everyone seeing it
  };
}
```

Answers `{ ok: true, left: number, pending?: true }`. `pending` says the post
is waiting for an owner's approval (`rules.approve`); an owner's own post never
waits.

- The id is the client's so a post can appear on the board in the same frame as
  the tap. A second write with the same id is `409 duplicate`, also once the
  daily allowance is used up. So after no answer, send it again with the same
  id: `duplicate` means it had arrived.
- **Anonymous unless asked otherwise.** Leaving `anon` out keeps the name and
  identicon off: getting it wrong in that direction costs a name on a card,
  the other direction puts somebody's name where they did not want it. The
  widget asks, and since 0.4.0 its answer starts at "not anonymous".
- **Text over the limit is refused, not cut.** A server that trims quietly
  loses the end of somebody's sentence; the widget holds the field to the
  limit, so only a broken client ever sees this.
- The author's own vote is counted from the start: the number means "how many
  people want this", and the author is one of them.
- `context` is for whatever helps the owners reproduce a bug (an app version, a
  screen). The widget adds `host` (`nimiq-pay` or `browser`) by itself. It is
  shown to owners only.
- Over the daily allowance: `429 too_many`, with `perDay` in the body.
- **A review may be written again** *(0.8.0)*, within the daily allowance. None
  is ever edited: the newest is the one that counts, the ones before it are
  marked `older` (see reading the board), so the average still counts people.
  Servers before 0.8.0 took one review per wallet and answered a second with
  `409 reviewed`.
- **A screenshot has to be the image it says it is**: its first bytes are
  checked against `type`, and SVG is not accepted, since it can carry script.
  The widget redraws a picked image as a JPEG of at most 1600 pixels a side
  before sending it, which also drops the photo's metadata. This is the one
  route that reads more than 32 kB.
- **A screenshot goes on the board only with `board: true`**, which a client
  sends only after its user said yes to that picture. Leaving it out keeps it
  for the owners, for good: no owner can put it on the board later. A client
  that never asked its user, an older one or a script, sends nothing and so
  fails private.
- **The board's rule beats the client.** With `rules.screenshots` set to `off`
  any screenshot is `400 bad_request`; with `owners`, one sent with
  `board: true` is kept for the owners all the same.
- A post waiting for approval counts against the daily allowance like any
  other, so waiting is no way around it.
- **`private: true` sends it to the owners alone** *(0.7.0)*: for what is
  nobody else's business, an order number or an email address. Only its
  author and the owners ever see it, its conversation and its screenshot, and
  it never waits for approval, since it never goes on the board. Its
  screenshot is the owners' whatever `board` says. It is decided once, when
  the post is sent: nothing turns a private post public or back. A review
  cannot be private (`400 bad_request`): it is a public word on the app.
  Private posts are not counted in telemetry.

#### `POST /v1/projects/:pid/posts/:id/vote` *(proof)*

```ts
{ up: boolean }
```

Answers `{ ok: true, votes: number, voted: boolean }`. The direction is stated
rather than toggled, so a retry lands where the tap meant it to.

#### `DELETE /v1/projects/:pid/posts/:id` *(proof)*

Your own post, or any post if you own the project. `{ ok: true }`, or
`403 not_yours`.

#### `PUT /v1/projects/:pid/me` *(proof)*

```ts
{ name: string }   // trimmed, at most NAME_MAX (24) chars; empty clears it
```

Answers `{ ok: true, name?: string }`. The name is per wallet per project, and
is read when the board is read, so changing it renames your earlier posts too.
The widget may prefill it with a name the host app already knows; the user can
always change it.

### Owners

#### `POST /v1/projects/:pid/posts/:id/manage` *(proof, owner)*

```ts
{
  status?: PostStatus;
  reply?: string;
  hidden?: boolean;
  shotOff?: boolean;
  approved?: boolean;
  fix?: { version?: string; link?: string } | null;   // 0.3.0
}
```

Every field is optional and only those present are written. `{ ok: true }`,
or `403 not_owner`.

- `reply` is how clients from before conversations answer, and still works:
  the same words as the app's latest message change nothing (such a client
  sends them with every save); other words change the app's last message
  while nobody has answered it, or add a new one after the author's answer;
  empty takes the app's last message back. New clients use the messages
  routes below.

- `fix` says where the fix is, on a bug or an idea that is `done` once the
  call is through: `version` as the app numbers its releases (letters, digits
  and `. + _ -`, at most 24), `link` a page on **github.com or gitlab.com
  and nowhere else**, not even a GitLab on somebody's own server (at most 300
  chars). A link without `https://` gets it, `http://` and `www.` are tidied
  away; anything else, a bare `github.com` included, is
  `400 bad_request`. `null`, or both parts empty, removes it. A fix on a
  review, or on a post that will not be done, is `400`. Moving a post away
  from done removes its fix by itself. A changed fix is an answer, like a
  status: the author hears it on `/answers`.

- `shotOff: true` takes the post's screenshot off the board and leaves the post
  on it; `false` puts it back. Putting back does nothing to a screenshot whose
  author kept it for the owners. Hiding the post takes its screenshot off the
  board too.

- `approved: true` lets a waiting post onto the board; `false` sends it back
  to waiting. Like hiding, it is not an answer: the author sees it arrive.

### The conversation under a post *(0.3.0)*

Which side a wallet writes on is decided by who signed: an owner is the app,
the post's author is the author, and anybody else gets `403 not_yours`. A
post hidden from you, or waiting or private and not yours, is `404 no_post`. Every change
is written only if the conversation is still what the server read, so two
answers sent at once never both land after the same question: the second is
`409 not_your_turn`.

#### `POST /v1/projects/:pid/posts/:id/messages` *(proof)*

```ts
{ id: string; text: string }   // id minted by the client, at most 128; text 1..rules.replyMax
```

Answers `{ ok: true, message }`.

- The author: only on a bug or an idea that is not `done` or `declined`
  (`409 closed` otherwise, and always on a review), and only when the last
  message everybody sees is the app's (`409 not_your_turn`).
- The app: whenever it likes, except a second answer on a review
  (`409 not_your_turn`: change the first one instead).
- The app writing is an answer: the author hears it on `/answers`. The author
  writing is not news to anybody on that route.
- An id already in the conversation is `409 duplicate`.

#### `PATCH /v1/projects/:pid/posts/:id/messages/:mid` *(proof)*

```ts
{ text?: string; hidden?: boolean }
```

- `text` changes your own message, and only while it is the last one
  everybody sees: once it was answered, `409 not_your_turn`. It then carries
  `edited`. An author's, on a post that closed since, is `409 closed`.
- `hidden` is for owners, on an author's message only: `true` takes it off
  the board, `false` puts it back. A hidden message does not count for turns,
  so its author may write again.

Answers `{ ok: true, message }`, or `404 not_found` for a message that is not there.

#### `DELETE /v1/projects/:pid/posts/:id/messages/:mid` *(proof)*

Takes your own last message back, under the same conditions as changing it.
`{ ok: true }`.

#### `POST /v1/projects/:pid/updates` *(proof, owner, 0.3.0)*

```ts
{
  id: string;          // minted by the client, at most 128 chars
  title: string;       // trimmed, 1..80 chars
  text?: string;       // at most 300 chars
  version?: string;    // as on `fix`
  link: string;        // a page on github.com or gitlab.com, as on `fix`: required
  posts?: string[];    // at most 50: the bugs and ideas it fixed
}
```

Answers `{ ok: true, update }`, the update as it was stored.

- **Every post named goes to done**, with this update's version and link as
  its fix, and its author is told on `/answers` like any other answer. That is
  the point of naming it: one write, and everybody whose report shipped
  hears so. An id that is not on the board, or is a review, is skipped and
  left out of `update.posts`.
- Its screenshot goes, as with any post marked done.
- A second write with the same id is `409 duplicate`, and touches no post.

#### `DELETE /v1/projects/:pid/updates/:id` *(proof, owner, 0.3.0)*

Takes it off the Updates page. The posts it fixed stay done, with their fix:
taking a page off a list does not un-ship anything. `{ ok: true }`, or
`404 no_update`.
- A review takes no `status` other than `open` (`400 bad_request`).
- Setting `done` or `declined` deletes the post's screenshot: it was there to
  get something fixed, and once that is settled nobody needs a picture of
  somebody's screen.

### Projects *(dashboard)*

#### `POST /v1/projects`

```ts
{ name: string; origins: string[] }
```

Creates a project with the signing wallet as its only owner and the default
rules. Answers the full `Project`.

#### `GET /v1/projects`

Every project the signing wallet owns, each with `unseen`: how many posts
arrived since this owner last marked the project seen.

```ts
{ projects: (Project & { unseen: number })[] }
```

There are no notifications in v1. This count is how an owner finds out.

#### `PATCH /v1/projects/:pid`

```ts
{ name?: string; origins?: string[]; owners?: string[]; rules?: Partial<Rules>; loginMessages?: string[] }
```

`loginMessages` takes at most 3, each at most 200 characters, stored exactly
as given; one ending in `*` accepts any message that starts with the rest (at
least 12 characters). An empty array turns app logins off. See "App logins".

Owner only. `owners` may never be emptied: a project nobody owns is a project
nobody can answer.

#### `POST /v1/projects/:pid/seen`

Marks everything up to now as seen for this owner. `{ ok: true }`.

## Errors

Every error is `{ error: ErrorCode }`, sometimes with extra fields.

| Status | `error` | Meaning |
|---|---|---|
| 400 | `bad_request` | A field is missing, too long or the wrong type. |
| 401 | `unauthorized` | No proof where one is needed, or the proof failed a check. |
| 403 | `not_yours` | Deleting somebody else's post, or writing under a post you neither wrote nor own. |
| 403 | `not_owner` | An owner route, called by a non-owner. |
| 403 | `origin_not_allowed` | The request comes from an origin the project does not list. |
| 404 | `no_project` | No such project. |
| 404 | `no_post` | No such post, or one hidden from you, still waiting for approval or private to its author and the owners. |
| 404 | `no_update` | No such update. |
| 409 | `duplicate` | A post, or an update, with this id exists. |
| 409 | `reviewed` | Servers before 0.8.0 only: this wallet has a review on this board already. |
| 409 | `not_your_turn` | The conversation is not yours to write in now: wait for the app, or what you meant to change was answered already. |
| 409 | `closed` | The post is done, not being done, or a review: its author no longer writes under it. |
| 429 | `too_many` | The day's posts are used up. Carries `perDay`. |
| 429 | `rate_limited` | Too many requests. Carries `retryAfter` in seconds. |
| 404 | `not_found` | No such route. |
| 500 | `internal` | Our fault. Logged on the server, never explained in the answer. |

## Limits

| What | Default | Where |
|---|---|---|
| Posts per wallet per rolling 24 hours | 5 | `rules.perDay` |
| Post text | 200 chars | `rules.textMax` |
| A message under a post, either side | 300 chars | `rules.replyMax` |
| Display name | 24 chars | `NAME_MAX` |
| Context | 10 keys, 100 chars per value | `CONTEXT_MAX_KEYS`, `CONTEXT_VALUE_MAX` |
| Review | 1 per wallet, 1 to 5 stars | `RATING_MIN`, `RATING_MAX` |
| Screenshot | 1 per bug or idea, 1 MB, JPEG, PNG or WebP | `SHOT_MAX_BYTES`, `SHOT_TYPES` |
| Fix | a version of 24 chars, a github.com or gitlab.com link of 300 | `VERSION_MAX`, `LINK_MAX` |
| Update | title 80 chars, text 300, at most 50 posts fixed | `UPDATE_TITLE_MAX`, `UPDATE_TEXT_MAX`, `UPDATE_POSTS_MAX` |
| Proof lifetime | 30 days | `LOGIN_TTL_MS` |
| Writing posts | 10 per 15 minutes per wallet | server |
| Writing posts per IP address | none; a server may set one a day, over all its boards | `PNB_POSTS_PER_IP_DAY` |
