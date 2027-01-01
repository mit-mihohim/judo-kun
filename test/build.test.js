// index.html が最新のビルドであることと、オフライン用のファイルがそろっていること
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { build } = require('../build.js');
const { FONTS, pageChars, missingChars } = require('../make-fonts.js');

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
  const html = read('index.html');
  const used = [...html.matchAll(/(?:href|src)="(\.\/[^"]+)"/g), ...html.matchAll(/url\(["']?(\.\/[^"')]+)/g)].map(m => m[1]);
  used.push(...JSON.parse(read('manifest.webmanifest')).icons.map(i => i.src));
  assert.equal(used.filter(f => f.endsWith('.woff2')).length, FONTS.length);
  assert.ok(used.length >= 4 + FONTS.length);
  for (const f of used) assert.ok(sw.includes(`'${f}'`), `${f} が sw.js の FILES にある`);
});

test('ページの文字は、すべて同梱のフォントに入っている', async () => {
  const text = pageChars();
  assert.ok(text.includes('あ') && text.includes('道'));
  for (const { name } of FONTS) {
    const font = fs.readFileSync(path.join(root, `fonts/${name}.woff2`));
    assert.equal(await missingChars(font, text), '', `${name} に無い文字がある。README の「フォントを作り直す」を行ってください`);
    assert.equal(await missingChars(font, '龍'), '龍', '入っていない文字を見分けられる');
  }
});

test('3つの太さを同梱のフォントで読み、Google のフォントは読まない', () => {
  const html = read('index.html');
  for (const { weight, name } of FONTS) {
    const face = html.split('\n').find(l => l.startsWith('@font-face') && l.includes(`font-weight:${weight};`));
    assert.ok(face?.includes('font-family:"M PLUS Rounded 1c"') && face.includes(`url("./fonts/${name}.woff2")`), `${weight} の @font-face`);
  }
  for (const f of ['index.html', 'sw.js', 'manifest.webmanifest']) assert.doesNotMatch(read(f), /fonts\.(?:googleapis|gstatic)\.com/);
});

test('フォントのライセンス文があり、Service Worker が保存する', () => {
  const license = read('fonts/OFL.txt');
  assert.ok(license.startsWith('Copyright 2016 The Rounded M+ Project Authors.\n'));
  assert.match(license, /SIL OPEN FONT LICENSE Version 1\.1 - 26 February 2007/);
  assert.ok(read('sw.js').includes("'./fonts/OFL.txt'"));
});
