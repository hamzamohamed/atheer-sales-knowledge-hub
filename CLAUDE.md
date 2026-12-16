# CLAUDE.md — Permanent Project Instructions

These instructions apply to every Claude Code session working on this repository.
Communicate with the project owner in **Arabic**; keep code, commit messages and
technical docs in **English**. All user-facing content is Arabic and must stay
RTL-ready (`lang="ar"`, `dir="rtl"`, `direction: rtl; text-align: right`).

## Project facts

| Item | Value |
|---|---|
| App | ATHEER Sales Knowledge Hub (static Arabic sales playbook) |
| GitHub repo | https://github.com/hamzamohamed/atheer-sales-knowledge-hub (public, default branch `main`) |
| Source of the site | `public/index.html` (single self-contained page, inline CSS/JS) |
| Vercel team | `atheer11` (`team_nLFAhQAHlOq24EXpwzeiAJcZ`) |
| Vercel project | `atheer-sales-knowledge-hub` (`prj_kJVwiFRizwz3zy1zgU54jRfyWLmV`) |
| Production URL | https://atheer-sales-knowledge-hub.vercel.app |
| GitHub Pages URL | https://hamzamohamed.github.io/atheer-sales-knowledge-hub/ (built by `.github/workflows/pages.yml` → `gh-pages` branch) |
| Production branch | `main` |
| Build | `npm run build` → validation + tests; output dir `public/` (see `vercel.json`) |

Never guess IDs; re-read them from this table, `.vercel/project.json` (local only,
git-ignored) or the Vercel API.

## Mandatory development workflow (every change)

1. **Sync** with the latest remote: `git fetch origin && git pull --ff-only` on the working branch.
2. **Analyze** the existing code, data and dependencies before editing.
3. **Implement** the change. Use a dedicated branch (`feature/…`, `fix/…`, `chore/…`)
   for major or experimental work; small doc fixes may go to `main` via PR.
4. **Validate**: `npm run build` (HTML/RTL/data validation + `node:test` suite) must pass.
   Add or update tests in `tests/` when behavior changes.
5. **Review** for security (no secrets, no unsafe HTML injection — content is
   rendered via `innerHTML`, so `<`/`>` are rejected in data), performance and
   RTL/mobile/print compatibility.
6. **Commit** with a descriptive Conventional Commit message (`feat:`, `fix:`, `docs:`, `chore:`…).
7. **Push** to GitHub: `git push -u origin <branch>` (retry network errors with backoff).
8. **Preview**: verify the Vercel preview deployment for the branch/commit (Git integration
   builds it automatically; otherwise create one through the Vercel MCP tools).
9. **Inspect** build logs and runtime errors; fix anything failing before continuing.
10. **Production**: only stable, validated and approved changes reach `main` → production.
11. **Verify** the production URL responds 200 and the page renders/searches correctly.
12. **Report** to the owner (in Arabic): changes, files, repo, branch, commit SHA,
    push status, Vercel deployment status, preview/production URL, test/build results,
    remaining issues.
13. Update `CHANGELOG.md` for every significant change.

Never leave completed work only in the local environment. Never claim a commit,
push or deployment succeeded without verifying its actual status.

## Version control & safety rules

- Never force-push, delete branches, rewrite published history, or overwrite existing
  work without the owner's explicit approval.
- Never deploy untested or failing code to production.
- Keep production recoverable: use Vercel **Instant Rollback** to the previous READY
  production deployment (see `DEPLOYMENT.md`), and tag releases (`vX.Y.Z`).
- Never commit or print credentials, tokens, API keys or `.env` files. Use `.env.example`
  for documentation only; real values live in Vercel project settings.
- Do not change domains, DNS, deployment protection or production env vars without approval.
- Ask before creating new GitHub repos, Vercel projects or other billable resources.

## Commands

```bash
npm run validate   # structural + data + secret checks on public/index.html
npm test           # node:test suite (search logic, rendering)
npm run build      # validate + test (this is what Vercel runs)
npm run dev        # local static server on http://localhost:3000
```
