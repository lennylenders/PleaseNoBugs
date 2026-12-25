# Changelog

All notable changes to the three packages (`pleasenobugs`,
`@pleasenobugs/server` and `@pleasenobugs/core`), which share one version
number. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and versions follow [Semantic Versioning](https://semver.org/); before 1.0, a
minor version may break things, and says so here. Each version starts with
one sentence on what it brings, which the Releases page on pleasenobugs.com
shows above the list.

## [Unreleased]

## [0.8.0] - 2026-12-25

A Nimiq Pay look for the widget, a page for every person, and an Apps page
full of apps to try.

### Added

- **Nimiq Pay style.** The whole widget in the look of Nimiq Pay, for mini
  apps that live in it. Set `theme="nimiq-pay"`.
- **A page for every person.** Tap somebody's name to see what they posted on
  your board.
- **Your app on the Apps page.** Add a link and a screenshot, and your app
  gets its own card.

### Changed

- **Write another review.** Changed your mind? Write a new one. Only your
  newest review counts.
- **The Apps page shows apps to try,** best rated first, with their stars and
  newest review.
- **Reviews of apps on that page are public there:** the stars, the words and
  the date, never who wrote them. Without a link to your app, no words are
  shared.
- **Bugs and ideas are no longer counted** in the daily report.
- **More room on a phone.** The widget now comes up to nearly the top of the
  screen.
- **Start typing right away.** Pick bug, idea or review and the keyboard is
  there, with the send button right above it. The sheet, the field and the
  button get there in one movement.
- **Smooth from screen to screen.** The tiles and writing are equally high, so
  the sheet stays put when you pick one. The next screen comes in from the
  right, and going back brings the last one in from the left. Small windows,
  like Filter, go down again when you close them. With the keyboard only the
  send button moves.
- **A vote you can feel.** The button springs back when you vote, with a short
  tick on Android.
- **Nothing you typed is lost.** Go back or close the widget, and your words
  are still there when you return.
- **The phone's back button works.** It goes one screen back, and closes the
  widget from the first one.
- **See all reviews.** Tap the rating above the list to read only the reviews.

### Fixed

- **No more posting twice** when the connection drops while you send.
- **No more endless waiting.** Without an answer, the widget says so after 15
  seconds.
- "Save and post" no longer drops off the bottom of a short panel on a
  computer.
- **Signing in to vote now votes.** The sign-in used to come back instead.
- **Nimiq Pay:** the widget finds the wallet when it comes a moment later,
  and just looking at a board never brings up a question from the wallet.
- **Installing with npm:** the widget no longer goes missing from an app
  built with Vite, and it loads in Nuxt and Next.
- **Forgot your app's address?** The board now says so, and you can add it
  later on your server.
- "Save and post" and "Skip" are in view above a phone's keyboard, and "Send
  privately" stays on one line.
- The widget no longer centres its text when your app does.
- With a phone's keyboard open, the title and the close button stay in view.

<details>
<summary>For developers: every change in full</summary>

**Added**

- `theme="nimiq-pay"`: the widget in the look of the Nimiq Pay app, for mini
  apps that live in it. Light only. Not just its colours: the board is laid
  out the way Nimiq Pay draws its own screens, with the rating in the header,
  flat rows, a bar at the foot and Nimiq Pay's sheets, in every part of the
  widget: reading and voting, search and filter, signing in, writing, the
  "Your bug is fixed" note and Updates, settings, and the owner's side. The
  tiles take the red, green and gold of Nimiq's own style, and Fixed its
  blue. It wants Mulish and Fira Mono on the page (the README says how) and
  takes the app's own font without them.
- A person's page: tap somebody's identicon or name to see their posts on
  this board, newest first, with how many of each kind and since when.
- `PNB_PROJECT_IMAGE`, a screenshot of your app for its card on the Apps page;
  `PNB_PROJECT_DESCRIPTION` and `PNB_PROJECT_LOGO` to replace the line and
  logo read from your page.
- On the collector: `GET /telemetry/apps/:id/reviews`, `/logo` and `/image`,
  so the Apps page loads every picture from pleasenobugs and none from the
  apps' own sites.

**Changed**

- Anyone may write a review again, within the daily allowance; a review is
  never edited. Only each person's newest review counts in the average and
  stands on the board; the ones before it stay on that person's page,
  marked Older (`older: true` in the API). A named review is only replaced
  by a newer named one and an anonymous one by a newer anonymous one, so
  nothing ties an anonymous review to a name. The review tile is never
  greyed out any more.
- **The Apps page on pleasenobugs.com shows apps to try, no longer a ranking
  of fixed bugs.** Each app gets a card: its screenshot (or its logo), one
  line, its stars, its newest review and a Try it button, best rated first
  from 3 reviews; a tap on the review opens all of them. Only apps whose
  server sends `PNB_PROJECT_URL` are on it.
- **What the daily telemetry report carries.** No bug or idea counts any more.
  With `PNB_PROJECT_URL` set it now carries, for the app's card, one line, a
  colour and a logo read from that page, the screenshot at
  `PNB_PROJECT_IMAGE`, and **each review's stars, words and date. They are
  public on the Apps page**, without who wrote them. Without a link it sends
  only the name, the number of reviews and their stars (each person's newest
  review), as before.
- The collector's `GET /telemetry/summary` answers `{ installations, projects,
  listed }`, and `GET /telemetry/apps` gives each app's card and newest review
  instead of bug counts. The SQLite database moves to schema 9; what servers
  reported before is kept.

- On a phone the sheet comes up to 12 px under the top of the screen, in every
  style (`--pnb-sheet-top`, was 48 px). Inside Nimiq Pay on Android the height
  of the status bar is left out, as Pay's own bar is already above the page.
- Picking a kind puts the focus in the field, within the tap, so an iPhone
  opens its keyboard as well. Only on a trusted click: a page that clicks the
  widget by itself opens nobody's keyboard. A tap on a star leaves it open.
- On a phone the writing screen is laid out for the keyboard from the tap on,
  not once more when it arrives (`ui/phone.ts`). Its height is the last one
  seen on that phone (`pleasenobugs.keyboard` in `localStorage`: the screen's
  size and a number of pixels), or 43% of the screen; when none comes within
  900 ms the button goes back to the foot.
- The sheet keeps its height while the keyboard comes and goes; the keyboard
  just covers its foot. Writing looks the same with one as without, in every
  style, so only its foot moves: who sees it beside the button, and what there
  is to say over them. Add screenshot is the small button everywhere now.
- The tiles and writing share one height and one title line, in every style.
  On a phone that is the whole sheet; on a computer the panel is at least
  420 px high for both, and the field takes the room. In the Nimiq Pay style
  the title is 20 px on both, and the question under the title of the writing
  screen is gone: the empty field asks it.
- A change of screen takes 240 ms: the old one fades within 90 ms, the new one
  comes in over 24 px, from the right or, going back, from the left. On a
  computer the panel grows or shrinks along. Every sheet goes down again when
  it closes, in 220 ms, also on an inline board (`ui/leave.ts`); what is under
  it can be used at once. Not with `prefers-reduced-motion`.
- In the Nimiq Pay style the title of the writing screen carries the mark of
  what you write, as in the standard layout.
- The tiles have one title, "Share your feedback" (`board.chooseTitle`), in
  every style, where two stood under each other. `board.composeTitle` is gone.
- A vote springs its button and calls `navigator.vibrate(12)` where there is
  one; taking it back slides the count down. Not with
  `prefers-reduced-motion`.
- `theme="nimiq-pay"` opens on the tiles alone, with "See the board" under
  them. The board is not behind them until it has been opened. While writing on a phone, the button stays right above the
  keyboard and the field takes the room between. It keeps that height once
  the keyboard is gone.
- `theme="nimiq-pay"` always has the megaphone at the board's foot. Before the
  first update its page says "No updates yet" and what will be there.
- The field grows with what is written in it, in every style.
- On a phone, a tap on the field brings it up under the title when the form is
  longer than the screen, as with a screenshot under it. It gets there in one
  movement, from the tap on, and a phone that scrolls to the field by itself
  no longer moves it.
- A review no longer says "Everyone using {app} can see this." above the field.
  "Only your newest review counts." stands by the button.
- What to look out for in a screenshot is said once it is there, no longer
  under Add screenshot before.
- The writing screen of the standard layout has the kind as its title, with its
  mark ("Report a bug", "Share an idea", "Write a review"), instead of "Your
  feedback" with the kind on a line of its own under it.
- The standard layout counts the letters left from the last 20 on, in the
  field's own corner.
- The standard layout's rating is a button that shows only the reviews, as "2
  reviews" already was in `theme="nimiq-pay"`. Not where the board takes
  reviews only, or while a kind is already picked in the filter.
- What is typed and not sent is kept, one draft per kind and per conversation:
  the words, the stars and who may see it in `sessionStorage` (gone with the
  tab), a screenshot in memory only. Sending, "Me too" and logging out clear
  it. Nothing of it goes to the server, and `project="demo"` keeps nothing.
- On a touch screen, an open widget puts one entry per screen in the page's
  history, at the same address and with the page's own `history.state` copied,
  so back goes one screen back and closes the widget from the first. They are
  gone once it is closed. Not in `mode="inline"`, and not when the page has
  not been touched yet.

**Fixed**

- A post, message or update sent again with the same content after its answer
  got lost keeps its id, so it lands once; after no answer the widget looks on
  the board first whether it is there. `POST /posts` says `409 duplicate`
  before it counts the daily allowance, so the last post of the day sent again
  is no longer `too_many`.
- The client gives up on a request after 15 seconds, or 60 with a screenshot,
  and answers `network`. New text: `board.failedNetwork`.
- On a computer, the question "How should others see you?" before a first
  post no longer hides its "Save and post" button below a short panel: the
  panel grows to hold it.
- Outside Nimiq Pay, a vote by somebody not signed in is cast once they have
  signed in. The sheet used to open again, for ever.
- `insideNimiqPay()` is true as soon as Nimiq Pay says who it is
  (`window.nimiqPay`), not only once its wallet (`window.nimiq`) is there,
  and the wallet is waited for as long as Nimiq's own SDK does (10 seconds).
  A widget drawn before that could not sign in for the whole visit, or used
  the Hub inside Nimiq Pay.
- Inside Nimiq Pay, reading no longer calls `listAccounts()`, which may ask
  the user and held the board back until they answered. The first vote or
  post does, and notices another account then.
- `import 'pleasenobugs'` kept working in development but was dropped from a
  production build by Vite: the file that registers the element is now listed
  under `sideEffects`. The package also loads where there is no
  `HTMLElement`, as when Nuxt or Next draws a page on the server.
- From an address that is not among the project's origins the board still
  reads, also with a login remembered, a vote or post says which address is
  unknown, and the console says how to add it.
- On a server with one project, addresses in `PNB_PROJECT_ORIGINS` that it
  does not list yet are added on the next start. None is ever taken off.
- How the page sets its own text (`text-align`, `text-transform`,
  `letter-spacing` and such) no longer reaches into the widget. Its font and
  size still do.
- With a phone's keyboard open, a sheet shorter than 320 px scrolled as a whole
  and took its header out of sight. On an iPhone, where the keyboard lies over
  the page, the sheet now ends where the keyboard starts.

</details>

## [0.7.0] - 2026-12-04

Private posts for what is nobody else's business, a calm Updates list, a
calm card when your bug is fixed, and Send feedback in the corner.

### Added

- Private posts: a bug or an idea can go to the app's owners alone instead
  of the board, for what is nobody else's business (an order number, an
  email address). Beside the send button sits who will see it, "Everyone" or
  "Only {app}"; tap it to choose. Typing something that looks personal brings
  a nudge to make it private. Only the author and the owners see a private
  post, its conversation and its screenshot, and it is marked Private for
  both. The API takes `private: true` on a new post and says `private: true`
  on one; SQLite files move to schema 8 by themselves.

### Changed

- The send button says "Post to board" (was "Put it on the board"). On a
  bug or an idea, the line "Everyone using {app} can see this." above the
  field gives way to the Everyone chip beside the button; a review, always
  public, keeps the line.
- Send feedback floats bottom right, 16px in from the edge and lined up with
  the cards, instead of in the middle; folded into a round + while you
  scroll, it stays in that corner.
- The Updates page is a calm list instead of a stack of cards: version and
  date on the left, the title beside them, and one update open at a time
  (the newest, when the page opens). Tap a row for what changed, the link to
  it, and, when it fixed or built one of yours, "Your bug is fixed" or "Your
  idea is built" with your post. Updates that came since you last looked say
  New. The counts of bugs and ideas from the board are gone.
- **Breaking** for an app that sets `strings`: the keys `updates.intro`,
  `updates.bugOne`, `updates.bugMany`, `updates.ideaOne`, `updates.ideaMany`
  and `updates.fromBoard` are gone; `updates.newOne` ("New") and
  `updates.yourPost` (your post's words in quotes) are new.
- The "Your bug is fixed" note is a calm card in the kind's colour: a big
  tick, the title and the version ("v1.4.2"), and no close or link of its
  own. The whole card opens your post, and it goes away once you have seen
  it, also when you opened that post from the list. With more than one bug
  fixed, the newest lies on top, "+2 more" beside its version and the others
  peeking out under it, and a tap opens Updates. A built idea gets its own
  purple note, "Your idea is built".
- **Breaking** for an app that sets `strings`: the keys `news.bugIn`,
  `news.ideaIn` and `news.see` are gone; `news.version` ("v{version}"),
  `news.more` ("+{n} more"), `news.toPost` and `news.toUpdates` (what a tap
  does, for screen readers) are new.

## [0.6.0] - 2026-12-02

Apps that report show up on pleasenobugs.com with their stars and link,
Send feedback gets a plus, and a conversation shows who said what.

### Added

- `THEMES` and the `Theme` type are exported from `pleasenobugs`, listing
  every theme the widget has.
- `--pnb-on-danger`, the colour of the words on a danger button (Delete).
- Contributor docs: CONTRIBUTING.md, SECURITY.md, a code of conduct, issue
  and pull request templates, and a guide to adding a theme
  ([docs/themes.md](docs/themes.md)).
- Continuous integration: every pull request is built, type-checked and
  tested.
- In a conversation, each message shows who said it as a picture before the
  name: the app's logo before the app's (the same one as the board's title,
  from `logo`), and the author's identicon before the author's. An anonymous
  author has no identicon, so nothing stands there.
- `--pnb-fab-edge`, the crisp edge of the shadow under Send feedback.
- The daily telemetry also sends each project's number of reviews and their
  average stars, and the app's https address when `PNB_PROJECT_URL` is set
  (on a server with one project).
- A collecting server answers `GET /telemetry/apps`: every app heard from in
  the last 30 days, by name, with its open and fixed bugs, share fixed, stars
  and link, ranked by share fixed. Any origin may read it; the Apps page on
  pleasenobugs.com does.

### Changed

- **The names of apps that send telemetry are now public**, with their
  numbers, on pleasenobugs.com's Apps page. The line a server prints at start
  says so. `PNB_TELEMETRY=off` keeps an app off the list.

- Send feedback is 48 high with a plus before the words, and a crisp shadow
  sets it off instead of a fade at the foot of the board. Scrolling down folds
  it into a round + rather than hiding it; scrolling up, or stopping, brings
  the words back.
- Your identicon top right is a little smaller (26px).
- Each widget theme is its own CSS file in `packages/widget/src/themes/`. The
  look is unchanged; a test checks every theme against the tokens it may set.
- The line under "Put it on the board" no longer counts down every post. It
  stays empty until one post is left ("1 post left today"), and once none are
  left it says "You’ve sent your maximum for today. Come back tomorrow."
- Every script tag we hand out loads the same thing: the current minor
  version, such as `pleasenobugs@0.5`. The server's "paste into your app" line
  loaded the newest version, so a new minor version could change an app's
  board by itself; the website's code named one exact version, so even a fix
  never reached the app. Fix releases now reach apps by themselves, a new
  minor version only when the developer changes the number.

## [0.5.0] - 2026-11-28

A calmer board in light and dark, your settings behind your identicon, and a
sheet on phones.

### Added

- Minimal `light` (now the default) and `dark` themes. `pleasenobugs` is back.
- Settings behind your identicon: your name, "Post anonymously", and Log out
  outside Nimiq Pay.
- A post without a name shows the address cut short (`NQ12 … AB34`); the API
  has `Post.short` and `Me.short`.
- The first post asks once for a name.
- `logo` attribute: PleaseNoBugs' logo by default, your app's with a URL, or
  `none`.
- A dot on the Updates button while there is an update you have not seen.
- On a phone the board opens as a sheet, with a strip of the app still in
  view; swipe down or tap the strip to close it. `--pnb-sheet-top` sets the
  strip.
- `PNB_PROJECT_SCREENSHOTS` and `PNB_PROJECT_APPROVE` also apply on later
  starts of a server.

### Changed

- One compact **Send feedback** button at the foot of the board. Top/Newest
  moved into the Filter sheet.
- Outside Nimiq Pay, somebody not signed in opens on the board, and a sign-in
  sheet appears when they send feedback or vote.
- The writing screen no longer has a name field or an anonymity switch: both
  are in Settings.

## [0.4.0] - 2026-11-24

Posts show who wrote them, with an identicon and a name, unless they post
anonymously.

### Added

- Posts show the author's identicon and name by default, drawn by the server;
  "Post anonymously" is a switch.
- App login messages may end in `*` to accept any message with that fixed
  start, for logins that carry a date or a nonce.
- `PNB_PROJECT_LOGIN_MESSAGE` is also read on a server that is already
  running.

### Changed

- Outside Nimiq Pay a sign-in lasts until the tab closes. Inside Nimiq Pay a
  proof follows the account the wallet is on.
- Without a way to sign, the widget says "Sign in with your Nimiq wallet to
  post and vote."

## [0.3.0] - 2026-11-20

Mark a bug fixed with a version and a link, write Updates, and talk under a
post.

### Added

- Done can say where it shipped: a version and a GitHub or GitLab link
  ("Fixed in 1.4.2 · View on GitHub"), and the author sees a note on their
  board.
- An Updates page, written by the owner in the widget. Ticking the posts an
  update fixes marks them Done.
- A conversation under a post: the author can answer the app, in turns.
- Search, and a Filter panel by kind, status and "only my posts".
- An answering page of its own for owners.

### Changed

- **Breaking:** English only. Use the `strings` property for your app's
  language, and `lang` for dates.
- **Breaking:** the themes are `nimiq` (default) and `nimiq-dark`. The
  `accent` attribute is gone; the `--pnb-*` properties still change any
  colour.
- A done bug is called Fixed; Done stays for ideas.

## [0.2.0] - 2026-10-29

Reviews with stars, screenshots on bugs, and three tiles to start with.

### Added

- Reviews with one to five stars, one per wallet, and the average on the
  board.
- Screenshots on bugs and ideas: on the board after the author ticks that
  everyone may see it, or for owners only with `screenshots="owners"`.
  Deleted once the post is Done or Not doing.
- Three tiles to pick bug, idea or review before typing, and a "Feedback
  sent!" screen.
- A panel in the corner on wide screens, and a round floating button.
- A read-only board (`readonly`), and boards that approve posts first
  (`rules.approve`).
- A `demo` attribute: sample posts in the page's memory, no server.

## [0.1.1] - 2026-10-26

A clearer message when a server setting is missing or wrong.

### Changed

- A clearer log line when a `PNB_PROJECT_*` variable is missing, misspelled or
  wrong.

## [0.1.0] - 2026-10-23

The first release: a board of bugs and ideas with votes, on your own server.

- `<please-no-bugs>`: a board of bugs and ideas with votes, inline, floating
  or as an overlay, in a shadow root and themed with `--pnb-*` properties.
- A headless client, `pleasenobugs/client`.
- Lookalike posts while typing.
- Owner answers: Planned, Done or Not doing, and a reply.
- Signing with Nimiq Pay by itself, any other wallet through `signer`, and
  reuse of an app's own login.
- `@pleasenobugs/server` with memory and SQLite stores, a first project made
  from `PNB_PROJECT_*` variables, a Docker image and a Railway template.
- Daily telemetry of four numbers per project, `PNB_TELEMETRY=off` to stop
  it.

[Unreleased]: https://github.com/lennylenders/PleaseNoBugs/compare/v0.8.0...HEAD
[0.8.0]: https://github.com/lennylenders/PleaseNoBugs/compare/v0.7.0...v0.8.0
[0.7.0]: https://github.com/lennylenders/PleaseNoBugs/compare/v0.6.0...v0.7.0
[0.6.0]: https://github.com/lennylenders/PleaseNoBugs/compare/v0.5.0...v0.6.0
[0.5.0]: https://github.com/lennylenders/PleaseNoBugs/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/lennylenders/PleaseNoBugs/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/lennylenders/PleaseNoBugs/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/lennylenders/PleaseNoBugs/compare/v0.1.0...v0.2.0
[0.1.1]: https://github.com/lennylenders/PleaseNoBugs/commit/7c7267c
[0.1.0]: https://github.com/lennylenders/PleaseNoBugs/releases/tag/v0.1.0
