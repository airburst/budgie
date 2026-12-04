# Sync engine: handoff (2026-12-04)

## Where things stand

- The sync engine is built, released and tested against staging. Stories
  SY-001 to SY-045 are done. The plan is `.ai-plans/sync-engine.md`, the
  stories are `.ai-plans/sync-stories.md`, the wire contract is
  `sync-server/contract/SPEC.md`.
- `main` is at `387a1d5`, released as **v1.1.4** and live on
  https://budget.fairhursts.net. Every release since v1.1.0 has a GitHub
  release made from its `CHANGELOG.md` section (see
  `docs/RELEASE_RUNBOOK.md`, step 6).
- **The production web app points at the staging sync server.** The address
  comes from the `VITE_SYNC_SERVER_URL` repository variable
  (`https://budgie-sync-staging.mark-fairhurst.workers.dev`), which
  `web-deploy.yml` passes to every build (PR, preview and release). Sync is off
  until a user turns it on in Settings > Sync.
- Staging server: Worker `budgie-sync-staging`, D1 and R2 in the EU, snapshot
  cron `0 3 * * *`, `ALLOWED_ORIGIN` `https://budget.fairhursts.net`. User
  `staging-test` exists with **no data** (data epoch 3) and **no active
  devices**; all four devices are revoked and no invite codes are unused.
- Production (`budgie-sync`) has not been created. No workflow deploys the
  sync server; deploys are by hand from `sync-server/`.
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

## Next: go-live

1. **Decide on Workers Paid.** Measured CPU on staging is above the free
   plan's documented 10 ms for larger requests (500-row push 11 to 42 ms;
   20,100-row snapshot 130 to 297 ms). Nothing was refused in testing, but the
   free plan gives no guarantee. Figures are in `sync-server/README.md` under
   "Measured on staging".
2. **Review the consent wording** in Settings > Sync.
3. **Create production:** `wrangler d1 create budgie-sync --jurisdiction eu`,
   the R2 bucket `budgie-sync-snapshots` (EU), apply migrations, deploy. Put the
   real `database_id` in `wrangler.jsonc` locally only (see the rules below).
4. **Point the app at production:** set the `VITE_SYNC_SERVER_URL` repository
   variable to the production Worker's address and cut a release. Devices
   synced to staging will need to connect again with a production code.

Useful commands, all from `sync-server/`:

```
bun run new-invite <user> --remote --env staging
bunx wrangler deploy --env staging
bunx wrangler tail --env staging --format json
bunx wrangler d1 execute budgie-sync-staging --env staging --remote --json --command "<sql>"
bun run delete-user-data <user> --remote --env staging
```

## Rules to keep

- `sync-server/wrangler.jsonc` has an uncommitted local edit holding the real
  staging `database_id`. It is needed for staging commands and must never be
  committed. It slipped into the v1.1.0 bump commit once (caught before the
  push): after `bun run version`, add only `package.json`, `CHANGELOG.md` and
  `.changeset`, never `git add -A` or `git commit -a`. Stash it before
  switching branches.
- Commit and push only when asked.
- Use `workers.dev`; do not move the domain's DNS to Cloudflare. Keep the EU
  jurisdiction.
- Never run prettier on `.ai-plans/sync-stories.md`.
- The rest is in `CLAUDE.md` (lint and type checks, changesets, no
  `DROP TABLE`, rebuild `public/services.js` and `public/db.js` after service
  or schema changes, `verify:web` and `test:e2e` for web changes).

## Known leftovers

- Join pulls twice.
- Start uploads deleted rows, including the 63 seeded deleted categories and,
  after an import, the replaced local rows (about 1,350 in the staging test).
- The reconciled-total sum is duplicated in two places.
- The error text for D1's daily limit is unverified.
- `syncNow` still returns `ok: true` for a failed cycle (the scheduler relies
  on it); the UI reads the status instead. Callers must check `status.state`.
- GitGuardian incident 40893200 (a fake token in `e2e/helpers/sync-mock.ts`,
  commit a652f17) is a false positive to mark in the dashboard.
- The staging smoke and load scripts from the first handoff were in a temp
  folder that has since been cleared.
