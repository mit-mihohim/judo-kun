// simulate だけを使う幅優先探索。logic.js の solve() とは別の実装で、突き合わせに使う
const L = require('../../logic.js');

function findProg(lv, cards = 'FRLT') {
  const p = L.parse(lv);
  const key = s => [s.x, s.y, s.d, s.m].join(',');
  let q = [{ x: p.start.x, y: p.start.y, d: lv.dir, m: 0, prog: '' }];
  const seen = new Set([key(q[0])]);
  while (q.length && q[0].prog.length <= 30) {
    const nq = [];
    for (const s of q) for (const c of cards) {
      const prog = s.prog + c;
      const r = L.simulate(lv, [...prog]);
      if (r.ok) return prog;
      if (r.reason !== 'short') continue;
      const last = r.steps[r.steps.length - 1];
      if (last.type === 'miss') continue;
      let m = 0;
      r.steps.forEach(st => { if (st.type === 'throw') m |= 1 << st.enemy; });
      const ns = { x: last.x, y: last.y, d: last.d, m, prog };
      if (!seen.has(key(ns))) { seen.add(key(ns)); nq.push(ns); }
    }
    q = nq;
  }
  return null;
}

module.exports = { findProg };
