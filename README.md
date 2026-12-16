# ATHEER Sales Knowledge Hub

مركز معرفة المبيعات والاستهداف — an interactive, offline-capable Arabic (RTL) sales
playbook for the ATHEER sales team. Employees can browse 32 policy sections by
category and ask free-text questions; search runs entirely in the browser and never
sends queries to a server.

- **Production (Vercel):** https://atheer-sales-knowledge-hub.vercel.app
- **GitHub Pages:** https://hamzamohamed.github.io/atheer-sales-knowledge-hub/
- **Repository:** https://github.com/hamzamohamed/atheer-sales-knowledge-hub
- **Hosting:** Vercel (team `atheer11`, project `atheer-sales-knowledge-hub`)

## Furniture ERP (`erp/`)

The repository also contains **ATHEER Furniture ERP**. It is a separate Next.js + PostgreSQL application covering CRM, the pricing calculator, measurements, quotations, customer finance, projects, HR, RBAC and a customer portal.

- It lives in `erp/` and is fully independent of the static site. See [`erp/README.md`](erp/README.md).
- It is not deployed yet, because it needs a hosted PostgreSQL database. See [`DEPLOYMENT.md`](DEPLOYMENT.md#furniture-erp-erp).

## Architecture

```
public/index.html      Single self-contained page: HTML + inline CSS + inline JS + DATA
scripts/site.mjs       Loads the page script in a Node VM with a tiny DOM stub
scripts/validate.mjs   Build gate: RTL/HTML structure, DATA integrity, secret scan
tests/site.test.mjs    node:test suite for normalization, ranking and rendering
vercel.json            Build command, output dir (public/), security headers
.github/workflows/ci.yml     Runs `npm run build` on every push / PR
.github/workflows/pages.yml  Builds and publishes public/ to the gh-pages branch (GitHub Pages)
```

**Runtime design**

- `DATA` — array of `{id, title, category, body}` sections embedded in the page.
- `norm()` — Arabic normalization (removes diacritics, unifies أ/إ/آ→ا, ة→ه, ى→ي).
- `tokens()` / `aliases` — expands colloquial queries (e.g. "فلوس" → التحصيل/الحساب).
- `score()` — weighted match: title ×8, category ×4, body ×1; best match shown as the answer.
- Responsive layout (≤810px collapses), print stylesheet hides navigation/search.
- No backend, no cookies, no analytics, no environment variables.

## Local development

Requirements: Node.js ≥ 20 (no npm dependencies).

```bash
npm run build   # validation + tests
npm run dev     # serve public/ on http://localhost:3000
```

## Editing content

Edit the `DATA` array inside `public/index.html`. Rules enforced by the build:
unique `id`, non-empty fields, no `<` or `>` characters (content is rendered with
`innerHTML`). Keep text Arabic and RTL-friendly. Run `npm run build` before committing.

See `DEPLOYMENT.md` for CI/CD and rollback, `CHANGELOG.md` for history and
`CLAUDE.md` for the mandatory workflow.
