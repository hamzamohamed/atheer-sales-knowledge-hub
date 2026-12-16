# Deployment, CI/CD and Rollback

## GitHub Pages hosting

- URL: https://hamzamohamed.github.io/atheer-sales-knowledge-hub/
- Workflow: `.github/workflows/pages.yml` runs on every push to `main` (and manually
  via *Run workflow*). It runs `npm run build` (validation + tests) and only if that
  passes publishes `public/` (plus `.nojekyll`) as a new commit on the `gh-pages` branch.
- GitHub Pages source: **Deploy from a branch → `gh-pages` / `(root)`**
  (repo Settings → Pages).
- Do not edit `gh-pages` by hand; it is generated. Its history is kept, so a bad
  release can be rolled back with `git revert` on `gh-pages` or by re-running the
  workflow for an older `main` commit.
- Note: GitHub Pages ignores `vercel.json`, so the custom security headers apply on Vercel only.

## Environments

| Environment | Trigger | URL |
|---|---|---|
| Production (ERP) | API/MCP deployment from `main` (project not Git-linked) | https://atheer-sales-knowledge-hub.vercel.app |
| Preview | push to any other branch / pull request | `atheer-sales-knowledge-<hash>-atheer11.vercel.app` |

Vercel identifiers: team `atheer11` (`team_nLFAhQAHlOq24EXpwzeiAJcZ`),
project `atheer-sales-knowledge-hub` (`prj_kJVwiFRizwz3zy1zgU54jRfyWLmV`).

Deployment protection: Vercel Authentication is enabled for all deployments except
custom/production domains (`all_except_custom_domains`). Preview URLs therefore require
a Vercel login or a share link. Do not change this without owner approval.

## Build settings (from `vercel.json`)

- Framework preset: none (static)
- Build command: `npm run build` (validation + tests — a failing check blocks the deploy)
- Output directory: `public`
- Install command: default (`npm install`; there are no dependencies)
- Environment variables: none required (see `.env.example`)

## CI/CD pipeline

1. Developer pushes a branch → GitHub Actions (`.github/workflows/ci.yml`) runs `npm run build`.
2. Vercel Git integration builds a **preview** deployment for the branch/PR.
3. Review the preview; check build logs and runtime errors.
4. Merge to `main` → Vercel builds and promotes the **production** deployment.
5. Verify production returns HTTP 200 and the search works.

### One-time setup still required (owner action)

The Vercel project was originally deployed by direct upload and is **not yet linked
to a Git repository**, and the Vercel account has no GitHub namespace connected.

1. ~~Create the GitHub repository~~ — done: `hamzamohamed/atheer-sales-knowledge-hub` (public).
   Note: the repo is public, so never commit secrets; the site content is public anyway.
2. ~~Push this codebase to `main`~~ — done.
3. In Vercel → Account Settings → Login Connections / Git, connect GitHub and grant the
   Vercel GitHub App access to the repository.
4. In Vercel → Project `atheer-sales-knowledge-hub` → Settings → Git → Connect the repository,
   production branch `main`.

Until then, deployments are created by uploading files through the Vercel API/MCP
(preview first, then production after validation).

## Rollback & recovery

- **Instant rollback (preferred):** Vercel dashboard → Deployments → choose the previous
  READY production deployment → *Instant Rollback*; or via MCP `request_rollback`.
  Known-good baseline: `dpl_FCW4obcoaHVHfNxPNo4gMefz1oZJ` (original v1.1 release).
- **Git revert:** `git revert <sha>` on `main` and push — creates a new production build.
  Never force-push `main`.
- **Releases:** tag stable production commits `vX.Y.Z` so any release can be rebuilt.
- After rollback, Vercel disables auto-assignment of production; re-enable it by
  promoting the next good deployment.

## Furniture ERP (`erp/`)

The ERP cannot run on GitHub Pages: it needs a Node.js server and PostgreSQL.

**Hosting decision (owner-approved, 2026-12-16).** The Vercel connection used by automation cannot create projects (HTTP 403). The owner therefore approved converting the existing Vercel project `atheer-sales-knowledge-hub` (`prj_kJVwiFRizwz3zy1zgU54jRfyWLmV`) to host the ERP. The static sales hub stays on GitHub Pages.

Project settings (changed through the Vercel API):

| Setting | Before | After |
|---|---|---|
| Root Directory | repository root | `erp` |
| Framework | none (static) | Next.js |
| Install command | default | `npm ci` |
| Build command | from root `vercel.json` | `node scripts/vercel-build.mjs` |
| Node.js | 26.x | 22.x (matches CI) |

To revert to the static site, restore the "Before" column and redeploy, or use Instant Rollback to the last static production deployment `dpl_FCW4obcoaHVHfNxPNo4gMefz1oZJ`.

Deployments are created from GitHub (`gitSource`: `hamzamohamed/atheer-sales-knowledge-hub`, ref `main`) through the Vercel API/MCP. The project is not Git-linked, so pushes do not deploy automatically.

1. **Database.**
   - Neon (free plan, region `iad1`), store `atheer-erp-db`, connected for Production and Preview. Preview deployments get their own Neon branch.
   - The integration injects `DATABASE_URL`, which is pooled and used at runtime, and `DATABASE_URL_UNPOOLED`, which is direct and used for migrations, plus `PG*`/`POSTGRES_*` aliases.
2. **Seed password.**
   - Project → Settings → Environment Variables: add `SEED_PASSWORD`, type Sensitive, at least 12 characters.
   - This becomes the password of the seeded demo accounts. Without it the seed step is skipped and nobody can log in.
3. **Build.** `scripts/vercel-build.mjs` runs `prisma generate`, then `prisma migrate deploy` (additive and forward-only), then the idempotent seed (only when `SEED_PASSWORD` is set), then `next build`.
   - The seed never overwrites role permissions that an administrator edited, unless `SEED_RESET_ROLES=true`.
   - The seed refuses the default demo password on Vercel.
4. **Verify.**
   - `/login` returns 200.
   - Log in, then run `BASE_URL=<preview-url> SEED_PASSWORD=… node e2e/vertical-slice.mjs` against the **preview** environment only.
5. **First sign-in.** Seeded accounts on Vercel (and every account created or reset by an administrator) must change their password at first sign-in (`/account/password`).
6. **Protection.** Keep Vercel Authentication (deployment protection) on while demo data and accounts exist.

Verified:
- Preview `dpl_Fd2sS5mHSFdZiRNG38QjRbnu2XTC` (commit `d5e6bd9`) is READY.
  - The seed created 9 staff accounts and 1 demo customer; the password was not logged.
  - The owner confirmed admin login on the preview.
- **Production `dpl_9PmErtkaGhDGpBhibK6zpWMLKYeJ`** (commit `d5e6bd9`) is READY and serves https://atheer-sales-knowledge-hub.vercel.app.
  - `/login` returns 200, and protected routes redirect to `/login`.
  - The login form reaches the production database.
- Production `.vercel.app` URLs are **not** behind Vercel Authentication (`all_except_custom_domains`). The login page is public, so the demo account passwords must be changed before real data is entered.
- Previous static production deployment, for rollback: `dpl_FCW4obcoaHVHfNxPNo4gMefz1oZJ`.

Rollback: use Vercel Instant Rollback for the application. Migrations are forward-only; take a Neon branch or snapshot before running new migrations.
