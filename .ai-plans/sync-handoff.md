# Sync engine: handoff (2026-12-06, sync is live)

## Where things stand

- The sync engine is built, released and tested against staging. Stories
  SY-001 to SY-045 are done (their story file is deleted; see git history).
  The plan is `.ai-plans/sync-engine.md`, the wire contract is
  `sync-server/contract/SPEC.md`.
- **Sync is live (2026-12-06).** `main` is released as **v1.2.0** on
  https://budget.fairhursts.net. The `VITE_SYNC_SERVER_URL` repository
  variable holds the production address
  (`https://budgie-sync.mark-fairhurst.workers.dev/`), and `web-deploy.yml`
  passes it to every build (PR, preview and release). Every release since
  v1.1.0 has a GitHub release made from its `CHANGELOG.md` section (see
  `docs/RELEASE_RUNBOOK.md`, step 6).
- Staging server: Worker `budgie-sync-staging`, D1 and R2 in the EU, snapshot
  cron `0 3 * * *`, `ALLOWED_ORIGIN` `https://budget.fairhursts.net`. Deployed
  from `3582061` (free-plan changes below, 200-row pull pages). User
  `staging-test` is **empty** (checked 2026-12-06: no rows, data epoch 6) and
  every device is revoked (the last on 2026-12-04, 16:33 UTC). One device code
  from that day is unused but expired.
- **Production** was created on 2026-12-04 and deployed from `8d3ed86`:
  `https://budgie-sync.mark-fairhurst.workers.dev`, D1 `budgie-sync` and R2
  `budgie-sync-snapshots`, both EU, cron `0 3 * * *`. One user (the
  maintainer). Devices on 2026-12-06: "Mark's Mac mini" (`4d26015b`, Started
  with 1,545 rows) and "Mark's iPhone 17 Pro" (`7f5d1645`, the Home Screen
  app). An earlier iPhone device (`397765fb`, a Safari tab) is revoked: on
  iPhone a Home Screen web app has its own storage, so it is a separate device
  from Safari and must Join on its own. No workflow deploys the sync server;
  deploys are by hand from `sync-server/`. Wrangler commands without `--env`
  act on production.
- From the Budgie root, `bun run sync:add-user "<name>"` and
  `bun run sync:invite "<name>"` act on production (add `--env staging` for
  staging). The user runs them in their own terminal: they print a code.
- CI skips Web Platform (and the Web Deploy PR build) for changes that only
  touch Markdown, `docs/`, `.ai-plans/` or `.changeset/`. A `v*` tag does not
  run the checks again: it waits for the Web Platform run that the push to
  `main` started for the tagged commit and deploys only if it passed
  (`15550e4`, first used by the release after v1.2.0).

## SY-045 staging test (done 2026-12-04)

The iPhone PWA imported a real BudgieMac export and Started (2,894 rows on the
server; live: 3 accounts, 955 transactions, 185 payees, 74 categories). Chrome
on the Mac mini joined; its export matched the server row for row. Adds and
deletes synced both ways. Cloud data was then deleted from the phone. About
1,350 of the uploaded rows were deleted rows: the phone's older copy of the
same data under other ids, replaced by the import and sent as tombstones.

Fixed and released along the way:

| Version | Fix                                                                                                                                                                                |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1.1.0   | First sync release. v1.0.2's import failed with `UNIQUE constraint failed: payees.name` (already fixed on `main`). "Sync now" now shows a failed cycle.                            |
| 1.1.1   | BudgieMac's start page `account:<UUID>` reached the router as an external URL and blanked the app. `src/services/startup-page.ts` maps Mac values on import and guards the router. |
| 1.1.2   | `ErrorBoundary` around the app and, keyed by route, the pages: a crash shows a message instead of a blank page.                                                                    |
| 1.1.3   | Exports write the start page as `account:<public id>` / Mac page names, and the real app version (was hard-coded `0.16.3`).                                                        |
| 1.1.4   | A zero amount (float residue in running balances) showed as a red "-£0.00"; `Amount` now rounds to pence.                                                                          |
| 1.1.5   | Consent wording reviewed (reconciliations, settings stay local, encryption, server copy until deleted, 7-day backups). Free-plan changes (see below).                              |
| 1.1.6   | Start uploads live rows and only the deleted rows they refer to (see below).                                                                                                       |
| 1.1.7   | Start, Join and "Sync now" show a progress panel (spinner, a bar that fills while uploading, items sent or received).                                                              |

## Free plan (decided 2026-12-04: no Workers Paid)

The free plan allows 10 ms of CPU per request. Changes in v1.1.5 and the
staging Worker (`642a900`; details in `sync-server/README.md`, "Measured on
staging"):

- Clients push 50 envelopes per request (was 500) and split a push the server
  cannot finish (5xx, or a network error, since Cloudflare's 1102 page has no
  CORS headers) in half, down to 10. Not for timeouts or `daily_limit`.
- The nightly job stores snapshots **unsealed** (checksum `""`); D1 builds and
  measures the JSON. `get-snapshot` seals them on the operator's machine.
- `GET /v1/devices` returns `lastSnapshotAt`; Settings > Sync shows "Last
  server backup" and warns after 2 days.
- Per-IP limit raised from 120 to 300 requests a minute.
- Pull pages are 200 rows (was 500), deployed to staging after the test
  below; the one request over 10 ms was a 500-row pull page.

Test on 2026-12-04 (v1.1.5, one device Started, a second Joined; the joined
export matched the server row for row):

| Request               | CPU                              |
| --------------------- | -------------------------------- |
| push, 50 rows         | 2 to 6 ms (median 4), none split |
| pull page, 500 rows   | 4 to 10 ms; first page 12 ms     |
| enrol, devices, other | 0 to 5 ms                        |

**Still to check:** an unsealed snapshot. None exists yet: the nightly job skips
users with no rows, and `staging-test` has been empty since 2026-12-04. Once a
staging user holds data again, after the next 03:00 UTC run:
`bun run list-snapshots staging-test --remote --env staging`, then
`get-snapshot` and import the file, and "Last server backup" in Settings.

## Start skips deleted rows (v1.1.6, tested 2026-12-04)

Start sends live rows plus the deleted rows they refer to (closed repeatedly:
`src/services/sync/unsent-references.ts`, SPEC 11.1). Unsent deleted rows
keep `hlc` NULL and `sync_dirty` 0; every push first sends any that a pushed
row refers to. A full BudgieMac export can be imported and Started as it is.

Test with v1.1.7: cloud data deleted, the iPhone Started again, the Mac
joined. The server holds 1,545 rows, none deleted (was 4,267 with 2,722
deleted); the Mac's export matched it row for row. The progress panel showed
on both devices. Pushes caught by the tail: 2 to 9 ms CPU (median 4), no
errors. The Mac's export still lists about 2,700 deleted rows: its own data
that Join replaced, kept locally and never sent.

## BudgieMac sync (M10, done 2026-12-06)

The Swift engine is in `../budgie-mac` (milestone M10, stories S-066 to S-080
in `docs/STORIES.md`; each story's Status line has notes). All are done,
committed and pushed. 271 unit tests and all 136 self-test checks pass, and
the build has no warnings. The installed app (`~/Applications/BudgieMac.app`,
build 100) is built with the production address and signed with "BudgieMac
Local Signing" (in the login keychain), so each build reads the same
Keychain item.

- Every story with logic adds a `SelfTest.swift` check; every word on screen
  comes from `docs/GLOSSARY.md`.
- NSAlert snapshots come out blank (known).

## Go-live (S-080, 2026-12-06)

- The first Start on the real budget was refused, nothing sent: three
  transfer halves pointed at partners deleted in Budgie before the import.
  Fixed in budgie-mac `cf030b2`: Start sends such a half as an ordinary
  transaction (balances unchanged), and Import Budgie Data keeps a transfer
  link only when both halves are imported. `ac22eff` writes amounts exactly
  (`-81.02`, not `-81.02000000000001`) in payloads and exports.
- After Start the server held 1,545 rows; the phone joined and pushed
  nothing; the Mac's later edits took it to 1,556. The user checked edits
  syncing by hand. A Budgie data file from each side was not compared.

Still to do:

- An unsealed staging snapshot check (staging is empty; needs data first).
- BudgieMac is still version 1.2.4; consider 1.3.0 for the sync release.

Useful commands, all from `sync-server/`:

```
bun run new-invite <user> --remote --env staging
bunx wrangler deploy --env staging
bunx wrangler tail --env staging --format json
bunx wrangler d1 execute budgie-sync-staging --env staging --remote --json --command "<sql>"
bun run delete-user-data <user> --remote --env staging
```

`wrangler tail` drops events under load (it caught 15 of about 86 pushes in
the free-plan test): treat its CPU figures as a sample and count rows in D1.

## Rules to keep

- `sync-server/wrangler.jsonc` is committed with the real D1 ids (not
  secrets; decided 2026-12-04). Never put secrets or `DEV_MODE` in it. After
  `bun run version`, still add only `package.json`, `CHANGELOG.md` and
  `.changeset`.
- Commit and push only when asked. (The M10 exception, commit and carry on
  without asking, ended with S-080.)
- Use `workers.dev`; do not move the domain's DNS to Cloudflare. Keep the EU
  jurisdiction.
- The rest is in `CLAUDE.md` (lint and type checks, changesets, no
  `DROP TABLE`, rebuild `public/services.js` and `public/db.js` after service
  or schema changes, `verify:web` and `test:e2e` for web changes).

## Known leftovers

- Join pulls twice (the free-plan test pulled one 500-row page twice).
- A Desktop file in iCloud can fail to open with "Resource deadlock
  avoided"; `cat` it to a local copy first.
- The reconciled-total sum is duplicated in two places.
- The error text for D1's daily limit is unverified.
- `syncNow` still returns `ok: true` for a failed cycle (the scheduler relies
  on it); the UI reads the status instead. Callers must check `status.state`.
- GitGuardian incident 40893200 (a fake token in `e2e/helpers/sync-mock.ts`,
  commit a652f17) is a false positive to mark in the dashboard.
- The staging smoke and load scripts from the first handoff were in a temp
  folder that has since been cleared.
