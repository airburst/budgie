# Release Runbook

Production web origin: **https://budget.fairhursts.net** (Cloudflare Pages
project `budgie-web`, production branch `main`). The hostname is permanent:
browser data (OPFS) is bound to the origin, so changing it strands every
user's local database. `budgie-web.pages.dev` is a different origin; never use
or install from it.

## Pipelines

| Trigger                                      | Workflow     | Result                                                                             |
| -------------------------------------------- | ------------ | ---------------------------------------------------------------------------------- |
| Pull request                                 | Web Deploy   | Build + verify only (no deploy)                                                    |
| Manual (Actions → Web Deploy → Run workflow) | Web Deploy   | Build the selected branch, deploy preview alias (defaults to the branch name)      |
| `v*` tag                                     | Web Deploy   | Tag-on-main check, wait for `main`'s checks, build + verify, **production** deploy |
| Manual (Release workflow)                    | Release      | Frozen Electron build; not part of releases, never runs on tags                    |
| PR / push to `main`                          | Web Platform | lint, types, unit, e2e                                                             |

Rules enforced by the workflows:

- A `v*` tag must be an ancestor of `origin/main`, before production deploy.
- Production Pages deploys only after lint, check-types, unit and e2e passed
  on `main` for the tagged commit.
- Manual preview refuses `project=budgie-web` with alias `main`.
- Releases are web-only. Electron is frozen and no longer built or published on
  tags; the web build reads the version from `package.json`.

## Cutting a release

1. Land work on `main` (fix forward; `main` is always releasable).
2. On `main`: `bun run version` (consumes changesets), then commit
   `package.json`, `CHANGELOG.md`, `.changeset` as "Bump version" and push.
3. `bun run release` tags `v<version>` and pushes it.
4. Watch **Web Deploy**. It builds the production bundle, waits for the
   **Web Platform** checks that the push to `main` started for the same commit
   (they are not run again), then deploys. Tag a commit those checks ran on:
   a docs-only commit skips them and the deploy refuses it.
5. Verify https://budget.fairhursts.net: response headers (COOP/COEP/CSP),
   offline reload, service-worker update prompt on the next release, install
   to home screen (see `MANUAL_CHECKS.md`, "Home screen icon and name").
6. Create the GitHub release from the version's `CHANGELOG.md` section (no
   assets; releases are web-only):

   ```
   awk '/^## <version>/{f=1;next} /^## /{f=0} f' CHANGELOG.md > notes.md
   gh release create v<version> --title v<version> --verify-tag --latest --notes-file notes.md
   ```

## Release history

- `v1.0.0` (2026-10-18): web deployed; the Windows build failed (a Windows-only
  path bug in the web-artifact plugin), so the GitHub release was never
  published and was deleted. The tag remains.
- `v1.0.1`: first complete release (web + macOS + Windows). Later releases are
  web-only.
- `v1.1.0` (2026-12-04): first web-only release with a GitHub release (notes
  from `CHANGELOG.md`, no assets). Builds point at the staging sync server via
  the `VITE_SYNC_SERVER_URL` repository variable.
- `v1.2.0` (2026-12-06): builds point at the production sync server; sync went
  live with BudgieMac (`docs/SYNC.md`). The last release whose tag re-ran the
  checks.

Electron releases stopped after the web-only switch; the last Electron build is
`v1.0.2`.

## Previews

Run the Web Deploy workflow manually, choosing the branch in "Use workflow
from". Optional `alias` overrides the preview name; optional `project` targets
another Pages project (rehearsals). Previews are behind Cloudflare Access.
A preview has its own origin, so its data is separate and disposable.

## Rollback (web)

Cloudflare dashboard → Workers & Pages → `budgie-web` → Deployments →
pick the previous production deployment → **Rollback to this deployment**.
The origin does not change, so local data is unaffected. Alternatively, re-run
the Web Deploy workflow for the previous tag.

**Migration caveat:** database migrations only move forward. Rolling code back
is safe only when the release being rolled back **added no migration**. If it
did, fix forward instead. Clients pick up the rolled-back build through the
normal service-worker update prompt.

## Rehearsal (no tags)

1. Create a Pages project `budgie-web-rehearsal` from the terminal; the
   dashboard now creates a Worker instead, which the workflow cannot deploy to:
   `bunx wrangler pages project create budgie-web-rehearsal --production-branch=main`.
2. Run Web Deploy manually with `project=budgie-web-rehearsal`, `alias=main`,
   twice from two different commits (artifact A, then B).
3. Check headers, offline, the update prompt, then roll back to A from the
   dashboard and confirm A is served on the same URL with data intact.
4. Delete the rehearsal project.

Last rehearsed 2026-10-18: headers, offline, update prompt, upgrade and
rollback (same URL, data intact) all passed.

## Cloudflare settings that must stay as they are

- DNS for `fairhursts.net` is at GoDaddy; `budget` is a CNAME to
  `budgie-web.pages.dev`. There is no Cloudflare zone, so Rocket Loader, Web
  Analytics/Zaraz injection and email obfuscation do not apply. If DNS ever
  moves to Cloudflare, turn those off (they break the strict CSP and the "no
  analytics" rule) and keep Always Use HTTPS on. Pages already redirects
  http to https.
- No cache rules overriding `sw.js` or `index.html` (they ship `no-cache`).
- Cloudflare Access: previews (`*.budgie-web.pages.dev`) only; production is
  public.
- API token: Pages Edit scope only, stored as the `CLOUDFLARE_API_TOKEN`
  repository secret (with `CLOUDFLARE_ACCOUNT_ID`).
