# Sync engine: handoff (2026-11-23)

## Where things stand

- The sync engine is built and merged. Stories SY-001 to SY-044 are done, and
  so is the automated part of SY-045. The plan is `.ai-plans/sync-engine.md`,
  the stories are `.ai-plans/sync-stories.md`, the wire contract is
  `sync-server/contract/SPEC.md`.
- `main` is at `0ed5a17` and CI is green. PRs #28 (sync engine), #29 (test
  clock fix) and #30 (Bun pinned to 1.4.5 via `packageManager`) are merged.
- Staging server is deployed:
  `https://budgie-sync-staging.mark-fairhurst.workers.dev` (Worker
  `budgie-sync-staging`, D1 and R2 in the EU, snapshot cron `0 3 * * *`).
  User `staging-test` exists with one active device and no data.
- Production (`budgie-sync`) has not been created. No workflow deploys the
  sync server; deploys are by hand from `sync-server/`.
- No agent worktrees remain. Local branches `sync-engine` and
  `fix-sync-import-test-clock` are merged and can be deleted.

## Next: staging tests (SY-045, manual part)

1. On a phone, import a real BudgieMac export into the installed PWA, Start
   sync against staging, and confirm the row counts on the server.
2. Join from a second browser and check it matches.
3. Delete the staging test data before go-live.

Two things have to be settled first:

- **The PWA needs a build that points at staging.** The server address is
  baked in at build time as `VITE_SYNC_SERVER_URL`, and
  `.github/workflows/web-deploy.yml` does not set it yet (see the comment at
  line 41). No deployed build has sync turned on.
- **The origin has to match.** Staging only accepts requests from
  `ALLOWED_ORIGIN`, currently `https://budget.fairhursts.net`. A preview
  deploy on a Pages address will be refused unless `ALLOWED_ORIGIN` is changed
  in `sync-server/wrangler.jsonc` and staging is redeployed.

Useful commands, all from `sync-server/`:

```
bun run new-invite staging-test --remote --env staging
bunx wrangler deploy --env staging
bunx wrangler tail --env staging --format json
bun run delete-user-data staging-test --remote --env staging
```

Check the arguments of `delete-user-data` in `sync-server/README.md` ("Admin
scripts") before running it; I have not run it against staging.

## Rules to keep

- `sync-server/wrangler.jsonc` has an uncommitted local edit holding the real
  staging `database_id`. It is needed for staging commands and must never be
  committed. Stash it before switching branches.
- Commit and push only when asked.
- Use `workers.dev`; do not move the domain's DNS to Cloudflare. Keep the EU
  jurisdiction.
- Never run prettier on `.ai-plans/sync-stories.md`.
- The rest is in `CLAUDE.md` (lint and type checks, changesets, no
  `DROP TABLE`, rebuild `public/services.js` and `public/db.js` after service
  or schema changes, `verify:web` and `test:e2e` for web changes).

## Open decisions

- **Workers Paid.** Measured CPU on staging is above the free plan's
  documented 10 ms for larger requests: pushing 500 rows took 11 to 42 ms and
  a snapshot of 20,100 rows took 130 to 297 ms. Nothing was refused in
  testing, but the free plan gives no guarantee. Figures are in
  `sync-server/README.md` under "Measured on staging".
- **Consent wording** in Settings > Sync needs your review.

## Known leftovers

- `syncNow` returns `ok: true` even when the cycle fails, and
  `SyncStatusPanel` only checks `!result.ok`, so a failed manual sync may not
  show an error there. Worth fixing before the phone test.
- Join pulls twice.
- Start uploads the 63 seeded deleted categories.
- The reconciled-total sum is duplicated in two places.
- The error text for D1's daily limit is unverified.
- SY-045's status line in `sync-stories.md` still says `todo`.
- GitGuardian incident 40893200 (a fake token in `e2e/helpers/sync-mock.ts`,
  commit a652f17) is a false positive to mark in the dashboard.

## Scratch files

Staging smoke and load scripts, test tokens and a downloaded snapshot are in
`/private/tmp/claude-501/-Users-mark-dev-budgie/e601ef0c-abf7-4626-99ed-91b112b72a51/scratchpad/staging/`.
That is a temp folder and may not survive a restart. `smoke.ts` and `load.ts`
are the ones worth copying out if you want them.
