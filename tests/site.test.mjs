import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadSite } from '../scripts/site.mjs';

const site = loadSite();

test('knowledge base exposes 32 sections with unique ids', () => {
  assert.equal(site.DATA.length, 32);
  assert.equal(new Set(site.DATA.map((x) => x.id)).size, 32);
});

test('category list starts with "الكل" and has no duplicates', () => {
  assert.equal(site.cats[0], 'الكل');
  assert.equal(new Set(site.cats).size, site.cats.length);
});

test('norm() unifies Arabic letter variants and strips diacritics', () => {
  assert.equal(site.norm('أإآ'), 'ااا');
  assert.equal(site.norm('مدة'), 'مده');
  assert.equal(site.norm('على'), 'علي');
  assert.equal(site.norm('مُتابَعة'), 'متابعه');
});

test('tokens() expands known aliases', () => {
  const t = site.tokens('رقم');
  assert.ok(t.includes(site.norm('هاتف')));
});

test('phone verification question ranks the phone section first', () => {
  const q = 'كيف أتحقق من رقم الهاتف؟';
  const best = [...site.DATA].sort((a, b) => site.score(b, q) - site.score(a, q))[0];
  assert.equal(best.id, '05');
});

test('render() fills the results and answer panels', () => {
  site.elements('search').value = 'خصم';
  site.render();
  assert.match(site.elements('entries').innerHTML, /article class="entry"/);
  assert.match(site.elements('answer').innerHTML, /أقرب إجابة/);
  site.elements('search').value = '';
  site.render();
  assert.equal(site.elements('count').textContent, '32 قسم');
});
