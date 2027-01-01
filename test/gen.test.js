// ランダム生成: 400回×5面で、解ける・上限に収まる・投げる必要がある
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../logic.js');

for (let s = 0; s < 5; s++) test(`ランダム生成 ステージ${s + 1}`, t => {
  const n = 400, maps = new Set();
  let fallback = 0;
  for (let i = 0; i < n; i++) {
    const lv = L.generate(s);
    if (lv === L.LEVELS[s]) fallback++;
    maps.add(lv.map.join('/') + lv.dir);
    assert.ok(L.solve(lv, true) <= lv.limit, `上限で解ける: ${lv.map.join('/')}`);
    if (s >= 2) assert.ok(L.solve(lv, false) > lv.limit, `投げないと通れない: ${lv.map.join('/')}`);
  }
  t.diagnostic(`ちがう配置 ${maps.size}/${n}、固定面に戻った回数 ${fallback}`);
  assert.ok(maps.size > n / 4, '配置が毎回かわる');
  assert.ok(fallback < n / 20, '固定面にほとんど戻らない');
});
