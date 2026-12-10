'use strict';
// Guards against broken file references (e.g. a moved font, icon or script).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const external = p => /^(https?:|mailto:|data:|#|\.\.\/)/.test(p);
const missing = (from, refs, base = '') => refs.filter(p => !external(p))
  .map(p => p.split('#')[0].split('?')[0]).filter(Boolean)
  .filter(p => !fs.existsSync(path.join(root, base, p))).map(p => `${from}: ${p}`);

test('index.html references exist', () => {
  const refs = [...read('index.html').matchAll(/(?:href|src)="([^"]+\.(?:css|js|json|png|woff2))"/g)].map(m => m[1]);
  assert.deepEqual(missing('index.html', refs), []);
});
test('manifest icons exist', () => {
  assert.deepEqual(missing('manifest.json', JSON.parse(read('manifest.json')).icons.map(i => i.src)), []);
});
test('service worker shell and optional files exist', () => {
  const refs = [...read('sw.js').matchAll(/'\.\/([^']+)'/g)].map(m => m[1]);
  assert.deepEqual(missing('sw.js', refs), []);
});
test('CSS font urls exist', () => {
  const refs = [...read('css/styles.css').matchAll(/url\('([^')]+)'\)/g)].map(m => m[1]);
  assert.deepEqual(missing('styles.css', refs, 'css'), []);
});
test('README images exist', () => {
  const refs = [...read('README.md').matchAll(/src="([^"]+)"|\]\(((?:assets|js|css)[^)]+)\)/g)].map(m => m[1] || m[2]);
  assert.deepEqual(missing('README.md', refs), []);
});
test('no third-party requests are wired into the page', () => {
  const html = read('index.html'), css = read('css/styles.css');
  assert.ok(!/fonts\.googleapis|fonts\.gstatic/.test(html + css));
});
