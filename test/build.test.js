// index.html が最新のビルドであることと、オフライン用のファイルがそろっていること
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { build } = require('../build.js');

const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const pngSize = f => { const b = fs.readFileSync(path.join(root, f)); return `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`; };

test('index.html は template.html と logic.js から作ったもの', () => {
  assert.ok(read('index.html') === build(), 'node build.js をやり直してください');
});

test('manifest のアイコンがあり、大きさが合う', () => {
  const m = JSON.parse(read('manifest.webmanifest'));
  assert.equal(m.display, 'standalone');
  for (const icon of m.icons) assert.equal(pngSize(icon.src), icon.sizes);
  assert.equal(pngSize('icons/icon-180.png'), '180x180');
});

test('ページが使う手元のファイルは、すべて Service Worker が保存する', () => {
  const sw = read('sw.js');
  const used = [...read('index.html').matchAll(/(?:href|src)="(\.\/[^"]+)"/g)].map(m => m[1]);
  used.push(...JSON.parse(read('manifest.webmanifest')).icons.map(i => i.src));
  assert.ok(used.length >= 4);
  for (const f of used) assert.ok(sw.includes(`'${f}'`), `${f} が sw.js の FILES にある`);
});
