# Backlog and open decisions

Not scheduled. Pick items up deliberately; each needs its own change.

## Product decisions

- Mixed-currency totals are summed without exchange rates; review before real
  multi-currency support.
- Credit-card sign convention is unchanged pending clarification.
- Rename "Subscriptions" to "Scheduled payments".
- Web QIF import: hidden on web because there is no file-picker adapter. A
  separate slice if wanted.

## Release and operations

- **Won't do (Electron is frozen):** desktop auto-update fails on the private repo** (anonymous release feed
  returns 404, errors swallowed). Options: make the repo public (audit history
  for secrets/real data first), host the update feed publicly with the `generic`
  provider (e.g. R2 on a custom domain), or keep updates manual and surface a
  visible error plus a Releases link in About. Installed pre-fix apps keep the
  GitHub feed and need one manual install regardless.
- **Won't do (Electron is frozen):** Electron export version is hard-coded: `portable:export` in
  `public/ipc/shared-services.js` stamps `applicationVersion: "0.16.3"`.
- **Won't do (Electron is frozen):** release workflow publishes only after mac
  and Windows both build; consider building both on a pre-tag dry run.

## Quality

- Known gaps in `docs/MANUAL_CHECKS.md` (offline route pass, quota,
  performance baseline, Android/Firefox, accessibility pass).
- WebKit automation cannot run in CI here; Safari behaviour is verified by hand.
- Desktop-only IPC handlers are not covered by the web e2e suite; the
  integration suite drives them (`src/tests/integration/shared-services.test.ts`).

## Sync

- An unsealed server snapshot has not been checked end to end yet.
  Production holds data since 2026-12-06, so after the next 03:00 UTC run:
  `bun run list-snapshots <user> --remote`, `get-snapshot`, import the file
  into a disposable profile, and check "Last server backup" in Settings.
- The error text for D1's daily limit is unverified; check it the first time
  it happens.
- The reconciled-total sum is duplicated in two places.
- Payee name collisions on the Mac (`@Attribute(.unique)`) are not reviewed.
- Before giving sync to users 2 and 3, run it on our own devices for a few
  weeks.
- GitGuardian incident 40893200 (a fake token in `e2e/helpers/sync-mock.ts`)
  is a false positive to mark in the dashboard.
