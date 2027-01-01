const L = require('/home/user/judo/logic.js');
const src = require('fs').readFileSync('ui2.test.js','utf8');
eval(src.match(/function findProg[\s\S]*?\n}\n/)[0]);
let bad = 0;
for (let s = 0; s < 5; s++) for (let i = 0; i < 150; i++) {
  const lv = L.generate(s); const p = findProg(lv);
  if (!p || p.length !== L.solve(lv, true) || p.length > lv.limit) { bad++; console.log('mismatch', s, lv.map, p); }
  if (s >= 2) { const np = L.simulate(lv, [...p].filter(c => c !== 'T')); if (np.ok) { bad++; console.log('throw not needed?', lv.map); } }
}
console.log('cross-check bad =', bad);
