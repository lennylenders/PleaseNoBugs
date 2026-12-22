# Design decisions

Why PleaseNoBugs is built the way it is. Each entry says what was chosen, why,
and what it costs. When a decision changes, its entry is rewritten and the
change is noted in [CHANGELOG.md](../CHANGELOG.md).

## Architecture

### A headless client, with a web component on top

`pleasenobugs/client` is a framework-free client for developers who want their
own UI. `<please-no-bugs>` is a custom element built on it for everybody else.
Mini apps are written in React, Vue, Svelte and plain HTML; a component for one
framework would serve one of the four.

### Preact, bundled, in a shadow root

The widget lives inside other people's apps. A shadow root keeps their CSS
from breaking it and its CSS from leaking out. Preact and `@pleasenobugs/core`
are bundled in, so a host on any framework never has to reconcile a second
copy of anything, and a host's dependency upgrade cannot break the widget.

### Themes are custom properties

Every colour and shape is a `--pnb-*` custom property, and those properties
are the public theming API. They cross the shadow root on purpose, so an app
can change any of them from its own stylesheet. A theme is one CSS file that
sets some of them (see [themes.md](themes.md)); the layout never uses a
literal colour, which a test checks.

### The widget takes the app's font

`--pnb-font` is `inherit`: the board should look like part of the app it is
in, not like a third-party embed.

### Three ways to show it

`floating` (a round button in the corner, the "paste two lines" route),
`inline` (fills its element) and `overlay` (what `open()` uses, from the app's
own menu). On a phone the board opens as a sheet with a strip of the app still
in view; from 640 pixels wide it is a panel in the corner.

### English, with `strings` for any other language

The widget ships in English only. An app passes its own copy with the
`strings` property and says which language it is with `lang`, for dates. One
language in the bundle keeps it small; every app already knows its own.

## Identity and privacy

### Identity is a Nimiq wallet

One vote per wallet, owners are wallet addresses, and there are no accounts or
emails. Inside Nimiq Pay the widget signs through the wallet by itself;
anywhere else the app hands it a `signer` (the Nimiq Hub, or its own wallet
integration). Without one the board is read-only.

### Proofs are scoped to a project and an origin

The signed message names the board and the site it was signed on, so a
signature for one app's board can never be replayed on another's. Cost: a
user signs once more, the first time they post or vote.

### Apps may reuse their own login

A project may list its app's own login message (`PNB_PROJECT_LOGIN_MESSAGE`,
or a fixed start followed by `*` for messages that carry a date or a nonce).
The widget then reuses the signature the app already has, so nobody signs
twice. Off unless the owner sets it: such a proof does not expire, which is
the app's choice to make.

### Reading is public, writing asks for a signature

Anybody can read a board without signing. The wallet is asked when somebody
sends feedback or votes, when they have a reason to agree to it.

### Anonymous unless chosen otherwise, and never a whole address

A post without an `anon` field is anonymous, so a client that forgets the
field fails private. A post that is not anonymous shows its author's identicon
and name, or the address cut short (`NQ12 … AB34`) when there is no name. The
whole address never leaves the server, which a test checks.

### Screenshots are made safe on the phone

A bug or idea may carry one screenshot. In a wallet app a screenshot easily
shows a balance or an address, so the widget warns before the picker opens,
redraws the image as a JPEG (which leaves location and camera metadata
behind), and asks for a tick, "everyone may see this", for every picture. The
server shows a screenshot on the board only when the author agreed, an owner
can take it off again, and it is deleted once the post is marked Done or Not
doing. `screenshots="owners"` keeps them for the owner's eyes only.

### Context is for owners only

What an app sends with a bug (its version, the screen) helps reproduce it and
tells other readers nothing, so only owners see it.

## Data and hosting

### Self-hosted only

There is no hosted instance. A hosted service would hold other apps' feedback
and their users' wallet addresses, with everything that comes with personal
data. Every developer runs their own server and owns their own data. A
"Deploy on Railway" button and a first project made from three environment
variables keep that a few clicks; the Docker image and `docker-compose.yml`
run it anywhere else, from a VPS to a Raspberry Pi.

### SQLite through `node:sqlite`

One file holds a whole server's data, so a backup or a move is a file copy.
`node:sqlite` is built into Node 22.13 and later, so nothing native compiles
on install. Every store passes the same contract tests (`store.test.ts`), which
is what "works" means for the next one, such as Postgres.

### Any origin may call the API

CORS reflects every origin. That is safe because nothing uses cookies: the
proof travels in the `Authorization` header, which no other page can borrow.
Which sites may post on a board is checked on the proof, where a developer
gets a clear `origin_not_allowed` instead of a CORS error.

### Releases are deliberate

The container image and the website are published only from a version tag,
never from a push to `main`: `docker compose pull` on somebody's server should
bring a release, not whatever was merged last. See
[releasing.md](releasing.md).

### The script tag follows fixes, not new versions

Every script tag we hand out (the server's "paste into your app" line, the
website, the READMEs) loads the current minor version, such as
`pleasenobugs@0.5`. A fix release reaches every app by itself, minutes after
it is published. A new minor version, which may change how the board looks
in somebody's app, only arrives when that app's developer changes the number.
The cost: a fix must really be only a fix, because nobody chose to take it.

## The board

### Bugs, ideas and reviews, picked before typing

Send feedback opens three tiles first, because the three want different words
and nobody should type a bug under "Idea". A review carries one to five stars,
one per wallet, and the average shows on top of the board.

### Lookalikes while typing

Posts that resemble what is being typed appear under the field with a "Me
too", so people second the existing wish instead of writing it a fifth time.
The matcher is in core and runs in the browser.

### The owner answers on the board

Planned, Done or Not doing, and a conversation in turns: the app writes when
it likes, the author answers right after the app, and nobody else joins in.
Done can say where it shipped ("Fixed in 1.4.2 · View on GitHub"); links go
to GitHub or GitLab only, because a link on a board is something an app's
users are invited to tap. The author hears about it from a note on their own
board. There are no emails and no push notifications.

### An Updates page

The owner writes what changed in the app, each update linked to its release or
pull request. Ticking the bugs and ideas an update fixes marks them Done in
one go.

Readers see the updates as a plain list, one open at a time: a title is
enough to scan, and the rest is a tap away. Colour goes only where it means
something: New on what came since the last visit, and a tick on the reader's
own post that the update fixed. Counts of other people's posts were dropped;
they made every update look busy and said little.

### Moderation stays simple

Owners can hide a post or a message and put it back. A board may approve
posts before anybody sees them (`rules.approve`), and every wallet has a daily
allowance of posts.

## Telemetry

### Four numbers per project, once a day, on unless switched off

Each server sends every project's name with how many bugs and ideas it has and
how many of each are done, plus a random installation id and the version.
Never post text, wallet addresses, names or votes. The server prints exactly
this when it starts, and `PNB_TELEMETRY=off` switches it off. Opt-in would
produce almost no numbers; never-off would read as hidden collection in an
open-source tool. Anybody can send a report, so the totals are a rough
measure, and nothing depends on them.

### Since 0.6: the apps are public, by name

The Apps page on pleasenobugs.com lists every app whose server reported in
the last 30 days, by project name, with its open and fixed bugs and its
reviews' average stars, ranked by the share of bugs fixed (on a tie, more
fixed first; apps without bugs last). The owner chose to list every app at
once, with no separate opt-out: `PNB_TELEMETRY=off` is the way off the list,
and the start-up line says the names are shown. A link appears only when the
app's maker sets `PNB_PROJECT_URL`, https only. Nothing filters made-up
reports; one that misleads is removed by hand. The page reads the collector's
`GET /telemetry/apps` live in the visitor's browser, so the numbers are
today's and the site stays plain files. Before 0.6 the code promised names
would not be published; that promise ends with 0.6, and the changelog says so
in bold.

Seen live on the first day, the page tidies the list before it draws it:
one row per app name, its latest report (a server that does not keep its
database comes back as a new installation after every restart, and one app
stood on the list seven times); the podium only for apps that fixed at least
one bug, so a 0% app is never first; and Shitti, the makers' own stopped app
whose board still runs on the collector, left out. The collector's list
itself stays as it is.

### Since 0.8: apps to try, with their reviews

The Apps page stopped ranking apps by the share of bugs fixed: the owner
wanted a page of the apps that use the widget, for people to try, and for
developers to see who uses it. Bug and idea counts are no longer sent. A card
shows the app's screenshot (the maker's choice, `PNB_PROJECT_IMAGE`; without
one its logo on its colour), its line, its stars, its newest review and a Try
it button. From 3 reviews an app stands under "Best rated", most stars first;
the others under "New here", the newest first. Only apps with a link are on
it: the page is for trying apps.

The reviews' words are public there, chosen knowingly: they are already
public on each app's own board, and they show whether people like the app.
Never who wrote them. The report sends every review (only a person's newest
counts, as on the board), so the page can open them all; the collector keeps
the words and pictures of the 200 most recent apps with a link and forgets
the rest.

The line, colour and logo are read from the app's page by its own server,
with `PNB_PROJECT_DESCRIPTION` and `PNB_PROJECT_LOGO` to replace them. The
server fetches the pictures and sends them along, and the collector serves
them itself, checked by their first bytes and size, so a visitor's browser
never loads anything from an app's site and the apps learn nothing about who
looks at the page.
