# Sync

Budgie's optional cloud sync keeps one person's budget the same on BudgieMac
and the web PWA. It went live on 2026-12-06: BudgieMac Started with the real
budget and the iPhone PWA Joined.

The wire and merge rules are in the contract,
`sync-server/contract/SPEC.md` (cited below as "SPEC 8.10"). Where this page
and the contract differ, the contract wins.

## At a glance

- **Clients:** the web PWA (TypeScript engine, `src/services/sync/`) and
  BudgieMac (Swift engine, `../budgie-mac/Sources/BudgieMacKit/Sync*.swift`).
  Electron is frozen and has no sync.
- **Server:** one Cloudflare Worker with one D1 database and one R2 bucket,
  all in the EU jurisdiction (`sync-server/`).
- **Off by default.** Each app opts in separately after a consent screen. Until
  then it sends nothing to the sync server.
- **Not end-to-end encrypted.** HTTPS in transit, Cloudflare encryption at
  rest. The server operator can read the data; the consent screen says so.
- **Per user.** Each user's rows are kept apart on the server. There are no
  shared books.

## Servers

| Server     | Address                                                  | D1 / R2                                                 |
| ---------- | -------------------------------------------------------- | ------------------------------------------------------- |
| Production | `https://budgie-sync.mark-fairhurst.workers.dev`         | `budgie-sync` / `budgie-sync-snapshots`                 |
| Staging    | `https://budgie-sync-staging.mark-fairhurst.workers.dev` | `budgie-sync-staging` / `budgie-sync-snapshots-staging` |

- Both use the `workers.dev` address: `fairhursts.net` stays on GoDaddy's name
  servers, and a Worker custom domain needs a Cloudflare zone. The address is
  build configuration in both apps, never hard-coded, so a custom domain can
  come later without a data change.
- **Web:** the `VITE_SYNC_SERVER_URL` repository variable (production since
  v1.2.0) is passed to every build by `web-deploy.yml`. Its origin is added to
  the CSP's `connect-src`, and the service worker never touches it. A build
  without it has no sync at all. See the README, "Sync server build setting".
- **BudgieMac:** `SYNC_SERVER_URL=<address> ./build.sh` writes the address
  into Info.plist (`BudgieSyncServer`). A build without one says sync isn't
  available.
- The server answers CORS only for `https://budget.fairhursts.net`
  (`ALLOWED_ORIGIN`). BudgieMac is a native client, so CORS does not apply.
- The server is deployed by hand from `sync-server/`; no workflow deploys it.
  Wrangler commands without `--env` act on production.

## How it works

### Rows and clocks

- The 10 synced tables are accounts, categories, transactions, account
  reconciliations, scheduled transactions, payees, envelopes, envelope
  categories, budget allocations and budget transfers (`contract/tables.json`).
- Every row has a UUID public id. Payloads reuse the portable export row
  shapes (SPEC 5).
- Each row carries a hybrid logical clock (HLC):
  `<wall ms>:<counter>:<device id>`, sortable as a string (SPEC 7). A changed
  row is marked dirty and stamped ("sealed") just before it is sent.
- **Whole-row, pure last-write-wins:** the highest HLC wins, and `deleted` is
  just another field, so a later undelete beats an earlier delete (SPEC 8.1).
- A clock more than 5 minutes ahead of the server is refused (`drift`). A
  clock far behind loses conflicts it should have won.

### One sync

`POST /v1/sync` with the device token (SPEC 9.3, 10):

1. Seal the dirty rows and push them, 50 per request. A push the server
   can't finish is split in half, down to 10.
2. Pull what other devices wrote since the stored cursor, 200 rows a page,
   buffering every page.
3. Apply the whole pull in one local transaction, in table order, with a
   second pass for category parents and transfer links. Store the new cursor
   in the same transaction.
4. Clear the dirty flag on pushed rows not edited again meanwhile, and repeat
   while dirty rows remain.

On the server one request is a single D1 batch: bump the user's `seq`, upsert
the pushed rows that win, select the page after the cursor written by other
devices. The `changes` table holds one entry per row (latest version only), so
it never grows with edits and needs no compaction. The server never parses a
payload except to build snapshots.

### Merge rules beyond last-write-wins

- **Transfer pairs** (SPEC 8.8): both halves go together; when one is deleted
  the other is too. Every non-null reference must resolve, and a missing one
  is never replaced with null (SPEC 8.6).
- **Auto-post** (SPEC 8.9): a posted occurrence gets a deterministic id from
  the schedule and the due date, so two devices posting it merge into one row.
  Apps sync before auto-posting on launch.
- **Natural keys** (SPEC 8.10): payee names, a category's envelope and an
  envelope's month allocation. Among live rows claiming one key the lowest
  public id keeps it, the highest HLC supplies the content, and the other
  claimants are deleted.
- **Reconciliation:** after a pull each account's reconciled total is checked
  against its last reconciliation. A mismatch shows "review reconciliation";
  nothing is repaired automatically.

### What is never sent

Preferences, a reconciliation in progress (`pendingReconcileBalance`,
`pendingReconcileDate`), and BudgieMac's bank text, import rules and account
order (SPEC 5.4). A device keeps its own values when it applies a row.

### When apps sync

- **Web:** on start, on focus, when back online, 5 seconds after a local write
  and every 5 minutes while open, backing off from 30 seconds to 15 minutes
  after failures (`src/services/sync/scheduler.ts`). Only the tab holding the
  instance lock syncs.
- **BudgieMac:** on launch, when the app becomes active, after edits and every
  5 minutes (`SyncScheduler.swift`), plus Sync Now in the menu and in
  Settings > Sync.

## Users, devices and codes

- **New user:** the operator runs `bun run sync:add-user "<name>"` from the
  Budgie root. It prints a one-time invite code (12 characters, 7 days).
- **First app:** the user turns sync on, enters the invite and chooses
  **Start**, which uploads their budget.
- **Further apps:** an enrolled app's **Add a Device** asks the server for a
  short code (8 characters, 10 minutes). The new app enters it and chooses
  **Join**, which replaces its data with the server copy. Having an enrolled
  device is the proof of identity.
- **All devices lost:** `bun run sync:invite "<name>"` makes a new invite for
  the same user.
- **Device token:** 32 random bytes, kept in the Keychain on the Mac and in the
  OPFS database on the web. The server stores only its SHA-256 and takes the
  user from the token's device, never from the request. Codes are also stored
  hashed and work once.
- **On iPhone a Home Screen web app has its own storage,** so it is a
  different device from a Safari tab. Add it to the Home Screen first, then
  Join from there; remove the Safari device if it joined.
- **BudgieMac signing:** the Keychain ties the token to the app's code
  signature. `build.sh` signs with the local "BudgieMac Local Signing"
  identity (`tools/make-signing-identity.sh`), whose requirement names the
  certificate, so every build reads the same item.

Add `--env staging` to either script for staging. Run them in your own
terminal: they print a code.

## Start, Join and stopping

- **Start** (SPEC 11.1) is refused when the server already holds data. It
  sends every live row plus only the deleted rows a sent row refers to,
  repeated until nothing more is added. Other deleted rows stay unsent.
  BudgieMac also sends a transfer half whose other half is gone as an ordinary
  transaction, so the balance stays the same.
- **Join** (SPEC 11.2) offers a backup first, then replaces local data with
  the server copy. BudgieMac keeps bank text and import rules for rows whose
  ids survive.
- **Turn off on this device:** stop syncing; keep local data and the cloud
  copy.
- **Sign out:** turn off and revoke this device's token.
- **Delete my cloud data:** removes the user's rows and snapshots on the
  server and bumps their data epoch, so other devices stop with "Cloud data
  was deleted". Local data stays. D1 Time Travel may hold it for up to 7 days.
- Settings > Sync lists the user's devices and can remove any of them.
- **Importing or restoring while synced** is allowed after a warning: the
  imported rows go out to every device as ordinary changes.

## Backups

| Copy                  | Made by                     | Holds                          |
| --------------------- | --------------------------- | ------------------------------ |
| Web "Download backup" | the user, in Settings       | everything on that device      |
| BudgieMac backups     | on quit                     | everything, with Mac-only data |
| Server snapshot (R2)  | the Worker, daily 03:00 UTC | synced rows only               |

- All three are portable data packages and import on the web or the Mac.
- Snapshots are kept 30 days, at `snapshots/<user>/<date>.json`. A user with
  no rows gets none. They are stored unsealed (checksum `""`) to stay within
  the free plan's CPU limit; `get-snapshot` seals them when downloaded.
  Settings > Sync shows "Last server backup" and warns after 2 days.
- The `changes` table is a replica, not a history: a bad delete syncs. The
  snapshots are the history, and D1 Time Travel (7 days) is a second line.

## Free plan limits

The Worker runs on Cloudflare's free plan (decided 2026-12-04): 10 ms of CPU
per request, 100,000 D1 row writes a day. Measured on staging: a 50-row push
takes 2 to 9 ms of CPU (median 4); a 500-row pull page reached 12 ms, so pages
are 200 rows. D1's daily limit returns `503 daily_limit` until 00:00 UTC (its
exact error text is unverified). Rate limits and body caps are in
`sync-server/README.md`.

## Operating it

From the Budgie root:

```
bun run sync:add-user "<name>"     # new user and first invite (production)
bun run sync:invite "<name>"       # another invite
```

From `sync-server/` (add `--env staging` for staging):

```
bunx wrangler deploy
bunx wrangler d1 migrations apply budgie-sync --remote
bunx wrangler d1 execute budgie-sync --remote --json --command "<sql>"
bunx wrangler tail --format json
bun run revoke-device <deviceId> --remote
bun run delete-user-data <user> --remote
bun run list-snapshots <user> --remote
bun run get-snapshot <user> <YYYY-MM-DD> --remote
```

`wrangler tail` drops events under load: treat its CPU figures as a sample and
count rows in D1. Local development and e2e run the Worker on celld; see
`sync-server/README.md`.

## Tests

- **Contract fixtures** (`sync-server/contract/fixtures/`) run in Vitest and
  in BudgieMac's `swift test`, which copies them with the contract version so
  a stale copy fails. Every merge bug becomes a fixture first.
- **Web:** unit and multi-device tests with several in-memory clients and the
  in-memory server, the server handler against better-sqlite3, and Playwright
  specs against the real Worker on celld (`e2e/sync-*.spec.ts`).
- **BudgieMac:** unit tests, a self-test check per story, and snapshots of the
  Sync screens.

## Known limits

- Whole-row last-write-wins drops a concurrent edit to a different field of
  the same row, and a stale offline edit with a later clock can bring back a
  row deleted elsewhere.
- Two engines can drift; the fixtures are the only guard.
- A Mac rebuilt from the server alone loses bank text and import rules; only
  its own backups hold them.
- iOS can clear a non-installed PWA's storage after about a week unused,
  taking unsynced edits with it.
- Payee names that collide on the Mac (`@Attribute(.unique)`) are not yet
  reviewed.
- Join pulls twice (a staging test pulled one page twice).
- `syncNow` returns `ok: true` for a failed cycle (the scheduler relies on
  it); callers read `status.state`.

## History

- 2026-11-22: design settled (Cloudflare D1 over PowerSync or a Durable
  Object; celld for local runs).
- 2026-12-04: web sync released (v1.1.0 to v1.1.7, stories SY-001 to SY-045)
  and tested on staging; production server deployed.
- 2026-12-06: BudgieMac sync (M10, stories S-066 to S-080) went live with
  web v1.2.0. The plan and story files are deleted; see git history.
