// Build-time validation gate. Vercel runs `npm run build`, which runs this
// script; any failure stops the deployment before it reaches users.
import { readIndex, loadSite } from './site.mjs';

const html = readIndex();
const errors = [];
const check = (ok, msg) => { if (!ok) errors.push(msg); };

check(html.startsWith('<!DOCTYPE html>'), 'Missing <!DOCTYPE html> at start of file');
check(/<html[^>]*\blang="ar"/.test(html), '<html> must declare lang="ar"');
check(/<html[^>]*\bdir="rtl"/.test(html), '<html> must declare dir="rtl"');
check(/<meta charset="utf-8">/i.test(html), 'Missing <meta charset="utf-8">');
check(/<meta name="viewport"/.test(html), 'Missing viewport meta tag');
check(/<title>[^<]+<\/title>/.test(html), 'Missing or empty <title>');
for (const id of ['search', 'clear', 'count', 'answer', 'categories', 'entries']) {
  check(html.includes(`id="${id}"`), `Missing required element #${id}`);
}

// Guard against accidentally committed secrets in the public bundle.
const secretPatterns = [
  /sk-[A-Za-z0-9]{20,}/, /ghp_[A-Za-z0-9]{20,}/, /github_pat_[A-Za-z0-9_]{20,}/,
  /AKIA[0-9A-Z]{16}/, /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
];
for (const re of secretPatterns) check(!re.test(html), `Possible secret matched ${re}`);

let site;
try {
  site = loadSite(html);
} catch (err) {
  errors.push(`Inline script failed to execute: ${err.message}`);
}

if (site) {
  const { DATA } = site;
  check(Array.isArray(DATA) && DATA.length > 0, 'DATA must be a non-empty array');
  const ids = new Set();
  for (const [i, entry] of (DATA || []).entries()) {
    for (const key of ['id', 'title', 'category', 'body']) {
      check(typeof entry[key] === 'string' && entry[key].trim() !== '',
        `DATA[${i}] has missing/empty "${key}"`);
    }
    check(!ids.has(entry.id), `Duplicate entry id "${entry.id}"`);
    ids.add(entry.id);
    check(!/[<>]/.test(`${entry.title}${entry.body}${entry.category}`),
      `DATA[${i}] contains "<" or ">" (content is injected via innerHTML)`);
  }
}

if (errors.length) {
  console.error(`Validation failed (${errors.length}):`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}
console.log(`Validation passed: ${site.DATA.length} entries, ${html.length} chars.`);
