// index.html を jsdom で開いて、画面から操作するための道具
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM, VirtualConsole } = require('jsdom');
const { findProg } = require('./find-prog.js');

const SPEED = 20; // アニメーションの待ち時間を 1/20 にする
const sleep = ms => new Promise(r => setTimeout(r, ms));

function readHtml(url, token) {
  let html = fs.readFileSync(path.join(__dirname, '../../index.html'), 'utf8');
  // 本物の送り先が書いてあっても、テストからは決して送らない
  for (const [name, value] of [['SYNC_URL', url], ['SYNC_TOKEN', token]]) {
    const re = new RegExp(`const ${name} = '[^']*'`, 'g');
    assert.equal(html.match(re)?.length, 1, `${name} の定義が1つある`);
    html = html.replace(re, () => `const ${name} = '${value}'`);
  }
  return html;
}

async function openGame({ url = '', token = '', fetch, storage = {} } = {}) {
  const errors = [];
  const virtualConsole = new VirtualConsole();
  virtualConsole.on('jsdomError', e => errors.push(e.detail?.message || e.message));
  const dom = new JSDOM(readHtml(url, token), {
    runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://example.test/', virtualConsole,
    beforeParse(w) {
      const setTimer = w.setTimeout.bind(w);
      w.setTimeout = (fn, ms = 0) => setTimer(fn, ms / SPEED);
      w.addEventListener('unhandledrejection', e => errors.push(String(e.reason)));
      if (fetch) w.fetch = fetch;
      for (const [k, v] of Object.entries(storage)) w.localStorage.setItem(k, JSON.stringify(v));
    }
  });
  const w = dom.window, d = w.document;
  const $ = id => d.getElementById(id);

  const game = {
    w, d, $, errors, sleep,
    close: () => w.close(),
    stored: key => JSON.parse(w.localStorage.getItem(key) || 'null'),
    click(target) {
      const el = typeof target === 'string' ? d.querySelector(target) : target;
      assert.ok(el, `押すものがある: ${target}`);
      el.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
    },
    put(cards) { for (const c of cards) game.click(`.cardbtn[data-c=${c}]`); },
    modalOpen: () => $('modal').classList.contains('show'),
    async waitModal() {
      for (let i = 0; i < 2000; i++) { if (game.modalOpen()) return; await sleep(5); }
      assert.fail('結果の画面が出ない');
    },
    async run(cards) { game.put(cards); game.click($('go')); await game.waitModal(); },
    readBoard() {
      const g = [...Array(6)].map(() => Array(6).fill('.'));
      [...d.querySelectorAll('#board .cell')].forEach((c, i) => {
        const x = i % 6, y = Math.floor(i / 6);
        if (c.classList.contains('wall')) g[y][x] = '#';
        if (c.classList.contains('goal')) g[y][x] = 'G';
      });
      const at = el => [+el.style.getPropertyValue('--y'), +el.style.getPropertyValue('--x')];
      d.querySelectorAll('.piece.foe').forEach(f => { const [y, x] = at(f); g[y][x] = 'E'; });
      const me = d.querySelector('.piece.me'), [my, mx] = at(me);
      g[my][mx] = 'S';
      const angle = +me.querySelector('.arrow').style.transform.match(/-?\d+/)[0];
      const limit = +$('count').textContent.split('/')[1].trim().split(' ')[0];
      return { map: g.map(r => r.join('')), dir: ((angle / 90) % 4 + 4) % 4, limit };
    },
    solution() {
      const prog = findProg(game.readBoard());
      assert.ok(prog, '解ける配置である');
      return prog;
    },
    async clearStage() { const prog = game.solution(); await game.run(prog); return prog; },
    // 条件が成り立つまで待つ（送信は画面の動きと別に進むため）
    async until(cond, what) {
      for (let i = 0; i < 400; i++) { if (cond()) return; await sleep(5); }
      assert.fail(`待っても成り立たない: ${what}`);
    }
  };
  await sleep(30);
  return game;
}

module.exports = { openGame, sleep };
