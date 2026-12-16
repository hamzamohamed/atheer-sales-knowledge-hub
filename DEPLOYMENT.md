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
| Production | push/merge to `main` (once Git integration is connected) | https://atheer-sales-knowledge-hub.vercel.app |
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
