# @pleasenobugs/server

The [PleaseNoBugs](https://github.com/lennylenders/PleaseNoBugs) API. Run it on its own, or mount it into an
Express app you already have. Needs Node 22.13 or newer.

## Run it on its own

```bash
npx @pleasenobugs/server create-project --name "My app" --origin https://my.app --owner "NQ07 ..."
npx @pleasenobugs/server
```

`create-project` also takes `--screenshots board|owners|off` and `--approve`.

The first command prints a project id; put that in the widget. The second
starts the API on port 8787 with its data in `./pleasenobugs.db`.

| Variable | Default | What it does |
|---|---|---|
| `PORT` | `8787` | Where to listen. |
| `PNB_DB` | `./pleasenobugs.db` | The SQLite file. Back it up by copying it. |
| `PNB_DASHBOARD_ORIGINS` | none | Comma-separated origins allowed to run the dashboard. None means no dashboard; use `create-project`. |
| `PNB_TRUST_PROXY` | `0` | Proxies in front of the server. `1` behind Railway, Fly or a load balancer. |
| `PNB_PROJECT_NAME`, `PNB_PROJECT_ORIGINS`, `PNB_PROJECT_OWNER` | none | On an empty server, make the first project from these. Once a project exists, the name and the owner are ignored; on a server with one project, an address added to `PNB_PROJECT_ORIGINS` is added to it on the next start (never taken off). Every start prints each project's id and rules, and on Railway the line to paste. `PNB_PROJECT_LOGIN_MESSAGE` optionally adds an app login: your app's own login sentence, or its fixed start followed by `*` when the rest changes every time. Like the origins it is also read later: on a server with one project, setting it and restarting adds it to that project. `PNB_PROJECT_SCREENSHOTS` (`board`, `owners`, `off`) and `PNB_PROJECT_APPROVE` (`on`, `off`) are read later in the same way, and when set they win over a change made elsewhere. |
| `PNB_PROJECT_SCREENSHOTS` | `board` | With the variables above: `owners` keeps every screenshot for the owners, `off` refuses them. The server enforces it, whatever a widget sends. On a server with one project, also applied on every later start. |
| `PNB_PROJECT_APPROVE` | `off` | With the variables above: `on` makes new posts wait until an owner approves them. For a board on a public page. On a server with one project, also applied on every later start. |
| `PNB_POSTS_PER_IP_DAY` | none | How many posts one IP address may send a day, over every board. Counted in memory, as a hash, never stored or logged. Off by default: on a phone network many people share one address. |
| `PNB_PROJECT_URL` | none | Your app's https address. Puts your app on the [Apps page](https://pleasenobugs.com/apps.html) with a card: its line, colour and logo are read from this page, and the daily report then carries its reviews' stars, words and dates (never who wrote them). Only on a server with one project. |
| `PNB_PROJECT_IMAGE` | none | With `PNB_PROJECT_URL`: an https address of a screenshot of your app (PNG, JPEG, WebP, GIF or SVG, up to 1 MB), shown on its card. Without one the card shows your logo. |
| `PNB_PROJECT_DESCRIPTION` | your page's description | With `PNB_PROJECT_URL`: the card's one line, when the one your page gives is not the one you want. Up to 140 characters. |
| `PNB_PROJECT_LOGO` | your page's icon | With `PNB_PROJECT_URL`: an https address of your logo (up to 100 kB), when the icon your page gives is not the one you want. |
| `PNB_TELEMETRY` | on | `off` stops the daily report, and keeps your app off the public Apps page (see the main README). |
| `PNB_TELEMETRY_URL` | the PleaseNoBugs collector | Where the daily report goes. |
| `PNB_COLLECT` | off | `on` receives other servers' reports and answers `GET /telemetry/summary`, the public list `GET /telemetry/apps`, and each listed app's `GET /telemetry/apps/:id/reviews`, `/logo` and `/image`. Only the makers' server needs it. |

Node prints one `ExperimentalWarning` about SQLite at start. That is Node's
label for `node:sqlite`, which ships inside Node; nothing is wrong.

## Mount it in your own app

```ts
import express from 'express';
import { createRouter } from '@pleasenobugs/server';
import { SqliteStore } from '@pleasenobugs/server/sqlite';

const app = express();
app.use('/feedback', createRouter({ store: new SqliteStore('./feedback.db') }));
// → /feedback/v1/projects/:pid/posts, ...
```

The router brings its own CORS and JSON parsing.

## Another database

Implement the `Store` interface (`src/store.ts`) and add it to the list at the
top of `src/store.test.ts`. When that suite passes, it works.

## The API

[docs/api-v1.md](../../docs/api-v1.md).
