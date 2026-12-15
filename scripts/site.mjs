// Shared helpers that load the static site and expose its embedded data and
// search logic to the validation script and the test suite (no dependencies).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import vm from 'node:vm';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export const INDEX_PATH = join(root, 'public', 'index.html');

export function readIndex() {
  return readFileSync(INDEX_PATH, 'utf8');
}

export function extractScript(html) {
  const match = html.match(/<script>([\s\S]*?)<\/script>/);
  if (!match) throw new Error('Inline <script> block not found in public/index.html');
  return match[1];
}

// Evaluates the page script against a minimal DOM stub and returns the
// globals the search UI relies on (DATA, norm, tokens, score).
export function loadSite(html = readIndex()) {
  const elements = new Map();
  const el = (id) => {
    if (!elements.has(id)) {
      elements.set(id, {
        id, value: '', textContent: '', innerHTML: '', dataset: {},
        onclick: null, addEventListener() {},
        classList: { toggle() {} },
      });
    }
    return elements.get(id);
  };
  const document = {
    getElementById: el,
    querySelectorAll: () => [],
  };
  const code = extractScript(html) +
    ';globalThis.__site={DATA,norm,tokens,score,render,cats};';
  const context = vm.createContext({ document });
  vm.runInContext(code, context, { filename: 'public/index.html<script>' });
  return { ...context.__site, elements: el };
}
