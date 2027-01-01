const L = require('/home/user/judo/logic.js');
const sols = [
  'FFFF', 'FFFRFFF', 'FTFFF', 'FTFFLFTFFF', 'TFFRFTFFFFLFTFF'
];
function bfs(lv, allowThrow) {
  const p = L.parse(lv);
  const start = { x: p.start.x, y: p.start.y, d: lv.dir, m: 0, prog: '' };
  const key = s => [s.x, s.y, s.d, s.m].join(',');
  const seen = new Set([key(start)]); let q = [start];
  while (q.length) {
    const nq = [];
    for (const s of q) {
      for (const c of allowThrow ? 'FRLT' : 'FRL') {
        const prog = s.prog + c;
        const r = L.simulate(lv, [...prog]);
        if (r.ok) return prog;
        if (r.reason !== 'short') continue;
        const last = r.steps[r.steps.length - 1];
        if (c === 'T' && last.type === 'miss') continue;
        let m = 0; r.steps.forEach(st => { if (st.type === 'throw') m |= 1 << st.enemy; });
        const ns = { x: last.x, y: last.y, d: last.d, m, prog };
        if (!seen.has(key(ns))) { seen.add(key(ns)); nq.push(ns); }
      }
    }
    q = nq;
    if (q.length && q[0].prog.length > 30) break;
  }
  return null;
}
L.LEVELS.forEach((lv, i) => {
  const r = L.simulate(lv, [...sols[i]]);
  const best = bfs(lv, true), noT = bfs(lv, false);
  console.log(i + 1, lv.title, 'intended', sols[i], r.ok, 'len', sols[i].length, 'limit', lv.limit,
    '| shortest', best, best && best.length, '| no-throw', noT, noT && noT.length);
});
