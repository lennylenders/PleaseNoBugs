# Releasing a version

For maintainers. The three packages always share one version number.

## 1. Prepare

1. Raise `version` in `packages/core`, `packages/server` and
   `packages/widget`'s `package.json` together, and the `@pleasenobugs/core`
   (and, for the widget, `@pleasenobugs/server`) dependency with it. Then run
   `npm install` so `package-lock.json` follows.

   The script tag everybody pastes loads the minor version (`@0.8`), so a
   fix release (0.8.1) reaches every app by itself. Anything that changes
   how the board looks or behaves is a new minor version (0.9.0). On a new
   minor version, change `@0.8` in `README.md`, `packages/widget/README.md`
   and `packages/widget/vite.iife.config.ts`; the server and the website
   work it out from `version` themselves.
2. Move the entries under **Unreleased** in [CHANGELOG.md](../CHANGELOG.md)
   to a new heading for the version, with today's date.
   Keep them to short, plain sentences: the website's Releases page shows
   them. What only a developer needs goes in a `<details>` block under them,
   which GitHub folds and the website leaves out.
3. Check that `site/board.json` names the home page's board: the website's
   build stops without it.
4. Run the checks:

   ```bash
   npm ci
   npm run build
   npm test
   ```

5. Merge the release commit into `main` through a pull request.

## 2. Publish to npm

From `main`, in this order, because each package depends on the one before:

```bash
npm publish -w @pleasenobugs/core
npm publish -w @pleasenobugs/server
npm publish -w pleasenobugs
```

Each asks for a two-factor confirmation. A new version shows as
`0.0.0-stage` for a few minutes while npm checks it, and unpkg and jsDelivr
follow a few minutes later.

npm prints the publishing account's email in every version's metadata, which
anybody can read, so check which address the account uses before publishing.

## 3. Tag

```bash
git tag vX.Y.Z
git push origin vX.Y.Z
```

The tag starts two workflows:

- **Container image** builds `ghcr.io/lennylenders/pleasenobugs` for amd64 and
  arm64, tagged `X.Y.Z`, `X.Y` and `latest`.
- **Website** builds `site/` and publishes it on GitHub Pages, now handing out
  the new version. That is why it waits for the tag: the code the site gives
  away loads that version from npm.

## 4. Announce

Create a GitHub release for the tag. Copy the version's section of
[CHANGELOG.md](../CHANGELOG.md) into a file, `notes.md`, and:

```bash
gh release create vX.Y.Z --title vX.Y.Z --notes-file notes.md
```

Or on GitHub: Releases → Draft a new release, pick the tag, and paste the
section as the description.

## The website without a release

A change to the site alone can go out by hand: Actions → Website → Run
workflow. It then hands out the version already on npm.

To work on the site locally:

```bash
npm run build
npm run site:board   # a local board in memory, on :8790
npm run site         # the site, on http://localhost:5190
```

It shows this checkout's widget, not npm's, on the local board, so trying the
site never posts on the real one.
