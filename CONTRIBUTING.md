# Contributing

Thanks for helping make PleaseNoBugs better. Bug reports, ideas and pull
requests are all welcome.

## Before you start

- **Found a bug or have an idea?** Search the
  [issues](https://github.com/lennylenders/PleaseNoBugs/issues) first, then
  open one with the matching form.
- **A security problem?** Please do not open an issue. See
  [SECURITY.md](SECURITY.md).
- **A bigger change?** Open an issue first, so we can agree on the approach
  before you spend time on it. [docs/decisions.md](docs/decisions.md)
  explains why things are the way they are, which often answers "why not
  just…?".
- **A new theme?** Themes are designed by the maintainer, so the widget's
  looks stay consistent. Suggest one in an issue.

## Set up

You need Node.js 22.13 or newer (the server uses the built-in `node:sqlite`).

```bash
git clone https://github.com/lennylenders/PleaseNoBugs.git
cd PleaseNoBugs
npm install
npm run build
npm test
```

To try the widget against a real server with three test wallets, in a desktop
browser:

```bash
npm run demo -w pleasenobugs   # http://localhost:5180
```

Pick Alice, Bob or the Owner at the top to see the board as each of them.

## Where things are

| Folder | What it is |
|---|---|
| `packages/core` | Types, rules, the login message and the lookalike matcher. No dependencies. |
| `packages/server` | The API (Express), its stores (memory, SQLite) and the `pleasenobugs-server` command. |
| `packages/widget` | The `<please-no-bugs>` element (Preact in a shadow root), the headless client and the themes. |
| `site` | The website, pleasenobugs.com: plain HTML, CSS and JavaScript, no build step besides copying. |
| `docs` | The API reference, design decisions, releasing and adding themes. |

## Making a change

1. Create a branch from `main`.
2. Make your change, with tests where it changes behaviour. Tests sit next to
   the code they test (`*.test.ts`) and run with [Vitest](https://vitest.dev).
3. Run `npm run build` and `npm test`. Both run again on your pull request.
4. If users will notice the change, add a line under **Unreleased** in
   [CHANGELOG.md](CHANGELOG.md).
5. Open a pull request and fill in the template.

### Style

- TypeScript in strict mode; the build fails on unused code.
- Two spaces, single quotes, semicolons, lines up to about 120 characters.
  Follow the file you are in.
- Comments say *why*, not *what*. Public functions and every `--pnb-*` token
  have one.
- Commit messages are a short sentence in the imperative ("Add search to the
  board"), with more detail in the body when it helps.
- The widget's text is English and goes through `i18n.ts`, so apps can
  replace it with the `strings` property.
- The widget's layout (`styles.css`) never uses a literal colour: add a
  `--pnb-*` token in `themes/light.css` instead.

### Things that need extra care

- **The API** ([docs/api-v1.md](docs/api-v1.md)) is used by widgets already in
  apps. Add fields, but do not rename or remove them.
- **Privacy**: a whole wallet address never leaves the server, and a post
  without an `anon` field is anonymous. Tests check both; keep it that way.
- **Telemetry** sends exactly what the README and the server's start-up log
  say. Changing what it sends is a change for every server out there, so
  discuss it in an issue first.

## Code of conduct

Everybody taking part agrees to the [code of conduct](CODE_OF_CONDUCT.md).

## License

By contributing you agree that your contribution is licensed under the
[MIT License](LICENSE).
