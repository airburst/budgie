# Sync engine: handoff (2026-12-04, after BudgieMac S-079)

## Where things stand

- The sync engine is built, released and tested against staging. Stories
  SY-001 to SY-045 are done (their story file is deleted; see git history).
  The plan is `.ai-plans/sync-engine.md`, the wire contract is
  `sync-server/contract/SPEC.md`.
- `main` is at `a7d311a`, released as **v1.1.7** and live on
  https://budget.fairhursts.net. Every release since v1.1.0 has a GitHub
  release made from its `CHANGELOG.md` section (see
  `docs/RELEASE_RUNBOOK.md`, step 6).
- **The production web app points at the staging sync server.** The address
  comes from the `VITE_SYNC_SERVER_URL` repository variable
  (`https://budgie-sync-staging.mark-fairhurst.workers.dev`), which
  `web-deploy.yml` passes to every build (PR, preview and release). Sync is off
  until a user turns it on in Settings > Sync.
- Staging server: Worker `budgie-sync-staging`, D1 and R2 in the EU, snapshot
  cron `0 3 * * *`, `ALLOWED_ORIGIN` `https://budget.fairhursts.net`. Deployed
  from `3582061` (free-plan changes below, 200-row pull pages). User
  `staging-test` is **empty** (checked 2026-12-06: no rows, data epoch 6) and
  every device is revoked (the last on 2026-12-04, 16:33 UTC). One device code
  from that day is unused but expired.
- **Production** was created on 2026-12-04 and deployed from `8d3ed86`:
  `https://budgie-sync.mark-fairhurst.workers.dev`, D1 `budgie-sync` and R2
  `budgie-sync-snapshots`, both EU, cron `0 3 * * *`. Checked: health 200,
  dev admin route 404, a bad code 400, CORS only for
  `https://budget.fairhursts.net`. It has no users yet, and nothing points at
  it. No workflow deploys the sync server; deploys are by hand from
  `sync-server/`. Wrangler commands without `--env` act on production.
- CI skips Web Platform (and the Web Deploy PR build) for changes that only
  touch Markdown, `docs/`, `.ai-plans/` or `.changeset/`. `v*` tags always run
  every check before the production deploy.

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

## BudgieMac sync (M10, done up to S-079 on 2026-12-04)

The Swift engine is in `../budgie-mac` (milestone M10, stories S-066 to S-080
in `docs/STORIES.md`; each story's Status line has notes for later ones).
S-066 to S-079 are done, committed and pushed; `budgie-mac` `main` is at
`8ac2539`, working tree clean. 269 unit tests and all 136 self-test checks
pass, and the build has no warnings.

| Story | Commit    | What                                                                                                        |
| ----- | --------- | ----------------------------------------------------------------------------------------------------------- |
| S-074 | `3769995` | Start Sync uploads this Mac's budget to an empty cloud                                                      |
| S-075 | `759370f` | Join replaces this Mac's budget with the cloud's                                                            |
| S-076 | `b2ec931` | Syncs by itself (`SyncScheduler`), Sync Now (⌃⌘S), the status item, notices                                 |
| S-077 | `6f8c0bf` | Devices list, Remove…, Sign Out…, Add a Device… (code sheet with Copy and expiry)                           |
| S-078 | `ae33708` | Stop Syncing / Turn Sync Back On, Sign Out (offline: "this Mac only"), Delete Cloud Data, Set Up Again      |
| S-079 | `8ac2539` | Restore a backup / Import Budgie Data while synced: confirm, check every row, sync, then replace everywhere |

Code: `Sources/BudgieMacKit/Sync*.swift` (kit) and the app's
`SyncSettings.swift` / `SyncStatusViews.swift`; tests are
`Tests/BudgieMacKitTests/Sync*Tests.swift` (the engine runs against an
in-memory `FakeSyncServer`; the shared contract fixtures all run).

Differences from the web app, on purpose:

- Stop Syncing keeps recording edits (`SyncState.stopped`, `enabled` stays
  on), so changes made while stopped are sent when sync is turned back on.
- Delete Cloud Data records the same state as another device's
  `data_reset`; Set Up Again clears the cursor and leads to Start or Join.
- Restore and Import check the file in an in-memory store first, sync, then
  replace (a delete and re-insert of the same id becomes an edit with a new
  clock, so the file wins everywhere).

**Not yet done:** the Swift engine has never talked to the real server
beyond S-070's live checks. There is no signing identity on the Mac, and
`build.sh` refuses ad-hoc signing once sync is on (an ad-hoc signature
changes every build, so the keychain would stop handing over the sync
token). The installed `~/Applications/BudgieMac.app` is the S-079 build,
ad-hoc signed, with no sync server.

BudgieMac working notes (its `CLAUDE.md` has the full list):

- Never test against the real store in
  `~/Library/Application Support/BudgieMac/`; snapshots, seed data and the
  self-test run with `APP_STORE` in /tmp.
- Tests: `DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer swift test --scratch-path ~/Library/Developer/BudgieMac/test-build`.
- Self-test: `./build.sh --out <scratch dir>` then `tools/selftest.sh <app>`.
  Snapshots: `./build.sh` (installs), then
  `APP_SNAPSHOT_PAGES=settings tools/snap.sh`, then `tools/grid-lint.sh` and
  `swift tools/check-layout.swift /tmp/BudgieMac-shots/*-layout.json`. Look
  at light and dark. The user declined launching scratch builds directly.
- If `build.sh` says "binary is older than …", delete
  `~/Library/Developer/BudgieMac/build/release/BudgieMac`.
- Every story with logic adds a `SelfTest.swift` check; every word on screen
  comes from `docs/GLOSSARY.md`.
- NSAlert snapshots come out blank (known).

## Next: S-080 go live

Needs the user at each marked step; don't do production steps or releases
without their go-ahead, and never print tokens or codes.

1. Done 2026-12-06: "BudgieMac Local Signing" is in the login keychain.
   `build.sh` signs with it, and the signature requirement names the
   certificate, not the build, so each build reads the same Keychain item.
2. **Recommended rehearsal on staging** (store in /tmp, never the real
   budget). **User** makes an invite:
   `bun run new-invite staging-test --remote --env staging` (or a fresh
   user). Then build with
   `SYNC_SERVER_URL=https://budgie-sync-staging.mark-fairhurst.workers.dev`,
   Start or Join, and check an edit each way against the phone. `staging-test` is
   empty, so the Mac can Start; the snapshot check above can follow.
3. **Go live:**
   - **User** backs up in BudgieMac.
   - Build and install with
     `SYNC_SERVER_URL=https://budgie-sync.mark-fairhurst.workers.dev ./build.sh`.
   - **User** runs `bun run add-user <name> --remote` in `sync-server/`
     (invites expire after 7 days: do it on the day), connects in
     Settings > Sync with the code, and Starts.
   - Set the `VITE_SYNC_SERVER_URL` repository variable to the production
     address and cut a web release (**user approves**; see
     `docs/RELEASE_RUNBOOK.md`).
   - **User**: the phone signs out of staging, connects with a code from the
     Mac's Add a Device…, and Joins.
   - Compare a Budgie data file exported from each side; check an edit each
     way shows within a sync. Then mark S-080 done in `STORIES.md`.

Also pending:

- An unsealed staging snapshot (see "Still to check" above; needs data first).
- After M10, the user asked for an explanation of how builds are signed, how
  users are kept apart on the server, and how a device identity is created.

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
- Commit and push only when asked. Exception: the user said to commit, push
  and carry on through the BudgieMac M10 stories without asking.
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
