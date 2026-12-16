# Changelog

All notable changes to this project are documented here.
Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions follow SemVer.

## [Unreleased]

### Added
- GitHub Pages hosting: `pages.yml` workflow builds, tests and publishes `public/` to `gh-pages`.
- GitHub repository `hamzamohamed/atheer-sales-knowledge-hub` as the source of truth.
- Version-controlled repository bootstrapped from the live production deployment
  `dpl_FCW4obcoaHVHfNxPNo4gMefz1oZJ`; `public/index.html` is byte-identical to the
  deployed file (SHA1 `e96018d4f4f3c7a3bb16695c680a63ecdb343de0`).
- Build-time validation (`scripts/validate.mjs`): RTL/lang attributes, required
  elements, DATA integrity, HTML-injection guard, secret scan.
- `node:test` suite covering Arabic normalization, alias expansion, ranking and rendering.
- `vercel.json` with explicit build/output settings and baseline security headers.
- GitHub Actions CI running `npm run build`.
- Project documentation: `README.md`, `CLAUDE.md`, `DEPLOYMENT.md`, `CHANGELOG.md`,
  `.env.example`, `.gitignore`.

## [1.1.0] — before version control

- Initial "نسخة تجوال" release deployed directly to Vercel production (32 sections,
  offline client-side search). Recorded here for history; not previously in Git.
