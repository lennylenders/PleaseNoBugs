# Security

## Supported versions

Security fixes go into the latest release. Update to it with
`npm install pleasenobugs@latest` (and `@pleasenobugs/server@latest`), or
`docker compose pull && docker compose up -d` for the container image.

## Reporting a vulnerability

Please **do not open a public issue** for a security problem.

Report it privately through GitHub instead: on the repository's **Security**
tab, choose **Report a vulnerability**
([direct link](https://github.com/lennylenders/PleaseNoBugs/security/advisories/new)).
Only the maintainer sees it.

Helpful to include:

- what an attacker could do, and what they need for it;
- the steps to reproduce it, or a proof of concept;
- the version or commit you tested.

You can expect a first answer within a week. Once a fix is released, the
advisory is published, with credit to you unless you prefer not to be named.

## What counts

Especially welcome are reports about:

- signing in as somebody else, or posting or voting for them;
- reading what only an owner should see (a screenshot kept for owners, a bug's
  context, a hidden post);
- learning a whole wallet address, or who wrote an anonymous post;
- getting script or markup to run in the widget or on a host app's page.

Not a vulnerability by itself: the telemetry totals being inflatable (they are
a rough count, see the README), and a board being readable without signing in
(reading is public by design).
