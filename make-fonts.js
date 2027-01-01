// 元のフォント（TTF）から index.html に出てくる文字だけを抜き出し、fonts/ に woff2 を作る
// 使い方: node make-fonts.js <元の TTF を置いたフォルダ>
// 元の TTF: https://github.com/google/fonts の ofl/mplusrounded1c/（コミット bc0a790ea62a542b47a4ba2478249c0625057ae4）
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const subsetFont = require('subset-font');

const FONTS = [
  { weight: 500, name: 'MPLUSRounded1c-Medium', sha256: '8c4bf1b2b3ec7eb1956b0603197a95dafa5981e4b17053f7948d149ecc37972d' },
  { weight: 700, name: 'MPLUSRounded1c-Bold', sha256: 'c698330e24aadd0da80cab1f321eee9c052d41b66ef84e7e5379e81fb084a890' },
  { weight: 800, name: 'MPLUSRounded1c-ExtraBold', sha256: '990f04475a93ef0c7a3fadbaa3307d449172c75ca7c0f9bd754c614b93190e15' }
];
const LICENSE_NAMES = [13, 14]; // フォントの中のライセンスの記載と URL。指定しないと消える
const file = name => path.join(__dirname, name);

// ページに出てくる文字（改行などの制御文字は除く）
const pageChars = () => [...new Set(fs.readFileSync(file('index.html'), 'utf8'))].filter(c => c >= ' ').sort().join('');

// フォントに入っている文字の番号を、文字の対応表（cmap の形式 4 と 12）から読む
async function fontChars(font) {
  const b = await subsetFont(font, '', { targetFormat: 'truetype', keepAllGlyphs: true });
  const tables = Array.from({ length: b.readUInt16BE(4) }, (_, i) => 12 + i * 16);
  const cmap = b.readUInt32BE(tables.find(t => b.toString('latin1', t, t + 4) === 'cmap') + 8);
  const chars = new Set();
  for (let i = 0; i < b.readUInt16BE(cmap + 2); i++) {
    const t = cmap + b.readUInt32BE(cmap + 4 + i * 8 + 4);
    const format = b.readUInt16BE(t);
    if (format === 12) {
      for (let g = 0; g < b.readUInt32BE(t + 12); g++) {
        const at = t + 16 + g * 12, first = b.readUInt32BE(at), glyph = b.readUInt32BE(at + 8);
        for (let c = first; c <= b.readUInt32BE(at + 4); c++) if (glyph + c - first) chars.add(c);
      }
    } else if (format === 4) {
      const size = b.readUInt16BE(t + 6); // 区間の数 × 2
      for (let s = 0; s < size; s += 2) {
        const last = b.readUInt16BE(t + 14 + s), first = b.readUInt16BE(t + 16 + size + s);
        const delta = b.readUInt16BE(t + 16 + size * 2 + s), at = t + 16 + size * 3 + s, offset = b.readUInt16BE(at);
        for (let c = first; c <= last && c < 0xffff; c++) {
          const glyph = offset ? b.readUInt16BE(at + offset + (c - first) * 2) : c;
          if (glyph && (glyph + delta) & 0xffff) chars.add(c);
        }
      }
    }
  }
  return chars;
}

// text のうち、フォントに入っていない文字
async function missingChars(font, text) {
  const has = await fontChars(font);
  return [...text].filter(c => !has.has(c.codePointAt(0))).join('');
}

async function main(dir) {
  if (!dir) throw new Error('元の TTF を置いたフォルダを指定してください: node make-fonts.js <フォルダ>');
  const text = pageChars(), made = [];
  for (const { name, sha256 } of FONTS) {
    const ttf = fs.readFileSync(path.join(dir, name + '.ttf'));
    if (crypto.createHash('sha256').update(ttf).digest('hex') !== sha256) throw new Error(`${name}.ttf が、決めた版と違います`);
    const font = await subsetFont(ttf, text, { targetFormat: 'woff2', preserveNameIds: LICENSE_NAMES });
    const missing = await missingChars(font, text);
    if (missing) throw new Error(`${name}.ttf に無い文字があります: ${missing}`);
    made.push([`fonts/${name}.woff2`, font]);
  }
  // 3本ともそろってから書く
  fs.mkdirSync(file('fonts'), { recursive: true });
  for (const [name, font] of made) {
    fs.writeFileSync(file(name), font);
    console.log(`${name} を作りました（${[...text].length} 文字、${font.length} バイト）`);
  }
}

module.exports = { FONTS, pageChars, missingChars };
if (require.main === module) main(process.argv[2]).catch(e => { console.error(e.message); process.exitCode = 1; });
