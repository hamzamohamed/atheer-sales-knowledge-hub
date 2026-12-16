# Changelog

All notable changes to this project are documented here.
Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions follow SemVer.

## [Unreleased]

### Security
- Passwords:
  - Self-service password change for staff and customers at `/account/password`. It requires the current password, signs out the user's other sessions and is throttled after 5 wrong attempts.
  - Passwords set by an administrator or the hosted seed (new employees, portal logins, resets) are temporary: the user must choose their own at the next sign-in. Pages, prints and staff actions are blocked until then.
  - New password policy: at least 10 characters, letters and numbers, and not containing the email name.
  - Only role administrators can reset a super-admin's password.
  - New portal password reset on the customer page.
- Migration `20261217000000_password_policy` marks all existing accounts for a forced change, because every account had a shared seed or admin-set password.

### Changed
- ERP rebranded to **دكان مون (Dokan Moon)**:
  - Logo on the sidebar, login, customer portal, printed quotations and the browser icon.
  - New light navy, teal and mint palette with rounded cards, pill navigation and a featured KPI card.
  - Dark mode updated to match.
- Vercel project `atheer-sales-knowledge-hub` now builds the ERP (`erp/`) with a Neon PostgreSQL database. The owner approved this because the automation connection cannot create new projects. The static sales hub remains on GitHub Pages. First ERP production deployment: `dpl_9PmErtkaGhDGpBhibK6zpWMLKYeJ`.

### Added
- ERP: permanent deletion of leads/prospects (`customers.delete`, granted to admins and sales managers).
  It needs a confirmation dialog with a required checkbox.
  The server refuses customers with quotations, visits, invoices, payments, projects or a portal login.
  A snapshot of the deleted customer is written to the audit log.
- ERP data fix (migration `20261218000000_rename_demo_customer`): customer CUS-DEMO-002 is renamed to «نورة صالح السبيعي».
  The rename is audited and applied only while the record still has its original name.
- **Furniture ERP (`erp/`)**: Next.js 16 + Prisma 7 + PostgreSQL application, delivering the vertical slice from customer registration through preliminary pricing, measurement (paid, dispatched, completed), final quotation, customer financial account and project management.
  - Pricing engine:
    - Deterministic calculation from material library prices, parametric product templates (safe expression parser) and settings.
    - Board sheets or area, edge banding, hardware, cutting, labour, installation, waste, overhead, markup or margin, discount and VAT.
    - Saved quotations keep snapshot breakdowns.
    - The calculator labels its output as an estimate, separate from verified cutting lists.
  - Finance:
    - Measurement fee (150 SAR) invoices.
    - Payments require evidence and are allocated to invoices (the selected one first, then oldest first).
    - Refunds are limited to unapplied credit.
    - 70% deposit invoices credit the paid measurement fee.
    - Customer statements carry a running balance.
  - Projects:
    - A manufacturing gate requires both design approval and the collected deposit.
    - Kanban task board and timeline.
  - RBAC:
    - Roles, department grants and per-employee GRANT/DENY overrides.
    - Sensitive permissions for internal costs and salaries.
    - Record-level customer scope.
    - Every check is enforced server-side.
  - Customer portal with strict data isolation and no internal costs.
  - Executive dashboard (charts), audit log, settings, employees and attendance, organisation chart, and an honest module-status page.
  - Arabic (RTL) and English (LTR), dark mode and mobile layout.
  - Tests: Vitest unit tests (28) and a Playwright end-to-end vertical-slice script (19 steps).
  - `ERP CI` GitHub Actions workflow running against a PostgreSQL service.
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
