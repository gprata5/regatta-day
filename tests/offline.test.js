const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const V = require('../tools/version.js'), read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('the offline copy is stamped with the current files (if not, run: node tools/version.js)', () => {
  assert.equal(V.current(), V.fingerprint());
});
test('everything the page loads is in the offline copy', () => {
  const html = read('index.html'), css = read('css/style.css'), kept = V.files();
  const used = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map(m => m[1])
    .concat([...css.matchAll(/url\(\.\.\/([^)]+)\)/g)].map(m => m[1]), JSON.parse(read('manifest.webmanifest')).icons.map(i => i.src));
  assert.ok(used.length > 8);
  for (const f of used) assert.ok(kept.includes(f), f + ' would be missing offline');
});
