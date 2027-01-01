// solve() を、simulate だけを使う別の探索と突き合わせる
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../logic.js');
const { findProg } = require('./helpers/find-prog.js');

for (let s = 0; s < 5; s++) test(`別の実装との突き合わせ ステージ${s + 1}`, () => {
  for (let i = 0; i < 150; i++) {
    const lv = L.generate(s), where = lv.map.join('/'), prog = findProg(lv);
    assert.ok(prog, `解ける: ${where}`);
    assert.equal(prog.length, L.solve(lv, true), `最短が同じ: ${where}`);
    assert.ok(prog.length <= lv.limit, `上限に収まる: ${where}`);
    if (s >= 2) assert.equal(L.simulate(lv, [...prog].filter(c => c !== 'T')).ok, false, `投げずには通れない: ${where}`);
  }
});
