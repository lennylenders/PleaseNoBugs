# PleaseNoBugs

**Bugs, ideas and reviews, straight from your users. A free, open-source
feedback board for everyone building on Nimiq.**

[![npm](https://img.shields.io/npm/v/pleasenobugs?label=npm&color=111111)](https://www.npmjs.com/package/pleasenobugs)
[![CI](https://github.com/lennylenders/PleaseNoBugs/actions/workflows/ci.yml/badge.svg)](https://github.com/lennylenders/PleaseNoBugs/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-111111.svg)](LICENSE)

[Website and live demo](https://pleasenobugs.com) ·
[Widget docs](packages/widget) ·
[Server docs](packages/server) ·
[Changelog](CHANGELOG.md)

PleaseNoBugs is a feedback board you drop into your Nimiq mini app or website.
Your users report what is broken and what is missing, vote for each other's
wishes, and you answer them in one place. Nobody needs an account or an email
address: they sign in with the Nimiq wallet they already have.

<p>
  <img src="docs/images/board.png" width="250" alt="The board: ideas and bugs with votes and the app's answers">
  <img src="docs/images/owner-answer.png" width="250" alt="The owner answering a bug: status, a reply, and the app version it came from">
  <img src="docs/images/tiles.png" width="250" alt="The three tiles behind Send feedback: report a bug, share an idea, write a review">
</p>

> **Status: 0.8.0, early.** It runs the board on its own website. This is a
> community project, not an official Nimiq product.

## Features

<img src="docs/images/writing.gif" width="250" align="right" alt="Typing a wish: a post that says the same thing appears under the field">

- **Bugs, ideas and reviews**, picked on three tiles before typing.
- **Reviews with stars**, one per wallet, with the average on top of the board.
- **One vote per wallet**, so the most wanted things rise to the top.
- **Lookalikes while typing**: similar posts appear under the field, so people
  vote for an existing wish instead of writing it again.
- **Your answers on the board**: Planned, Fixed, Done or Not doing, and a
  conversation with the author. "Fixed in 1.4.2 · View on GitHub" tells
  everybody where it shipped, and the reporter gets a note.
- **An Updates page** for what changed in your app, linked to the release on
  GitHub or GitLab.
- **Screenshots on bug reports**, after the user confirms that everyone may
  see them, or for your eyes only. Deleted once the bug is fixed.
- **Private by design**: an identicon and a name, or the address cut short
  (`NQ12 … AB34`), or anonymous. A whole wallet address is never shown.
- **Search and filters** by kind and status.
- **Light and dark themes**, every colour customisable with CSS, and every
  text replaceable for your app's language.
- **Your server, your data**: one small container and one SQLite file.

<br clear="right">

## Quick start

About ten minutes, no command line needed.

### 1. Start your server

[![Deploy on Railway](https://railway.com/button.svg)](https://railway.com/deploy/PdvdtB?referralCode=xm-X6O)

Sign in to Railway and fill in three fields:

| Field | What to put there |
|---|---|
| `PNB_PROJECT_NAME` | Your app's name, as your users know it. Your answers are signed with it. |
| `PNB_PROJECT_ORIGINS` | Where your app runs, like `https://my.app`. Separate several with commas, e.g. `https://my.app,http://localhost:5173` to try it while developing. Forgot one? Add it here later and restart the server. |
| `PNB_PROJECT_OWNER` | The Nimiq address (`NQ…`) you will answer with. Whoever signs in with this wallet is the owner. |

Railway builds the server and gives it a disk and a web address. When it is
up, open **Deploy Logs**: the server prints the two lines to paste, with your
project id and address filled in.

```
[pleasenobugs] created project "My app". Project id: k3v9q2xw7m
[pleasenobugs] paste into your app:
  <script src="https://unpkg.com/pleasenobugs@0.8"></script>
  <please-no-bugs project="k3v9q2xw7m" server="https://pleasenobugs-production-1234.up.railway.app" mode="floating"></please-no-bugs>
```

It prints them again on every start. If it says `no project created`
instead, the line says which variable to fix under **Variables**.

### 2. Add it to your app

Paste those two lines into your app's HTML. That puts a round button in the
corner that opens the board. Inside Nimiq Pay it signs with your user's wallet
by itself.

Using a bundler, opening the board from your own menu, signing in a browser
with the Nimiq Hub, or reusing your app's own wallet login: see
[the widget's README](packages/widget). The
[Make it yours](https://pleasenobugs.com/make-it-yours.html) page also writes a
prompt your AI coding agent can follow.

### 3. Answer

Open your app with your own wallet, open the board and sign in. Every post now
opens when you tap it: set its status, reply, or take it off the board.

## Hosting

You run your own PleaseNoBugs server, so posts stay on infrastructure you
control. Add a link to your app, and its reviews also show on our
[Apps page](https://pleasenobugs.com/apps.html); [Telemetry](#telemetry) says
exactly what is sent.

The server is one container, and everything is in one file,
`pleasenobugs.db`, so moving is copying that file.

| Where | You depend on | Good for |
|---|---|---|
| **Railway**, as above | Railway | No command line. |
| **A Node backend you already have** | Nothing new | `npx @pleasenobugs/server`, or mount it into Express. See [packages/server](packages/server). |
| **A VPS with Docker** (or Coolify) | Whoever rents you the machine | Room for other things, and easy to move. |
| **Your own hardware** (a Raspberry Pi, a NAS) | Your connection and a domain name | Depending on as little as possible. |

### With Docker

The image is `ghcr.io/lennylenders/pleasenobugs`, for amd64 and arm64.
[`docker-compose.yml`](docker-compose.yml) runs it behind
[Caddy](https://caddyserver.com), which gets the HTTPS certificate by itself.
You need a domain name pointing at the machine, and ports 80 and 443 open.

Put the compose file in an empty folder with a `.env` next to it:

```env
PNB_DOMAIN=feedback.my.app
PNB_PROJECT_NAME=My app
PNB_PROJECT_ORIGINS=https://my.app
PNB_PROJECT_OWNER=NQ07 ...
```

```bash
docker compose up -d
docker compose logs pleasenobugs   # shows the project id
```

The server is then `https://` plus your `PNB_DOMAIN`. Update with
`docker compose pull && docker compose up -d`.

If your platform already provides HTTPS (Coolify, a Cloudflare Tunnel), remove
the `caddy` service and point the platform at `pleasenobugs` on port 8787.

Every setting the server reads is listed in
[the server's README](packages/server#run-it-on-its-own).

## Telemetry

Once a day, your server sends each project's **name**, how many **reviews**
it has and their average **stars**. Set `PNB_PROJECT_URL` to your app's https
address and your app gets a card on the
[Apps page](https://pleasenobugs.com/apps.html), for people to try it: then
the server also sends that link, one line, a colour and a logo read from your
app's page, the screenshot at `PNB_PROJECT_IMAGE` if you set one, and each
review's stars, words and date. **All of that is public there.** It never
sends who wrote a review, wallet addresses, names of people, bugs, ideas or
votes. Without a link your app is not on the page. The server prints exactly
this when it starts, and `PNB_TELEMETRY=off` switches it off.

## Packages

| Package | What it is |
|---|---|
| [`pleasenobugs`](packages/widget) | The `<please-no-bugs>` web component, and the headless client it is built on. |
| [`@pleasenobugs/server`](packages/server) | The API, with memory and SQLite storage, as a command or an Express router. |
| [`@pleasenobugs/core`](packages/core) | Types, rules, the login message and the lookalike matcher. No dependencies. |

## Documentation

- [API reference (v1)](docs/api-v1.md)
- [Design decisions](docs/decisions.md): why it works the way it does
- [Adding a widget theme](docs/themes.md)
- [Releasing a version](docs/releasing.md)
- [The Railway template](docs/railway-template.md)

## Development

Needs Node.js 22.13 or newer.

```bash
npm install
npm run build
npm test
npm run demo -w pleasenobugs   # a demo board on http://localhost:5180
```

The demo runs a real server with three test wallets, so every state of the
board can be tried in a desktop browser without a phone.

## Contributing

Bug reports, ideas and pull requests are welcome: see
[CONTRIBUTING.md](CONTRIBUTING.md). Please report security problems privately,
as [SECURITY.md](SECURITY.md) describes. Everybody taking part follows the
[code of conduct](CODE_OF_CONDUCT.md).

## License

[MIT](LICENSE)
