// 固定の5面: 想定した手順で解けて、それが最短であること
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../logic.js');
const { findProg } = require('./helpers/find-prog.js');

const sols = ['FFFF', 'FFFRFFF', 'FTFFF', 'FTFFLFTFFF', 'TFFRFTFFFFLFTFF'];

L.LEVELS.forEach((lv, i) => test(`固定の面 ${i + 1}「${lv.title}」`, () => {
  assert.equal(L.simulate(lv, [...sols[i]]).ok, true, '想定した手順で解ける');
  assert.equal(findProg(lv).length, sols[i].length, '想定した手順が最短');
  assert.equal(L.solve(lv, true), sols[i].length, 'solve() の最短も同じ');
  assert.ok(sols[i].length <= lv.limit, 'カードの上限に収まる');
  const noThrow = findProg(lv, 'FRL');
  assert.equal(L.solve(lv, false), noThrow ? noThrow.length : Infinity, '投げない最短も一致する');
  if (i >= 2) assert.ok(!noThrow || noThrow.length > lv.limit, '投げないと通れない');
}));
