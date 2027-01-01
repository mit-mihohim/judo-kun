const L = require('/home/user/judo/logic.js');
for (let s = 0; s < 5; s++) {
  let n = 0, fallback = 0, bad = 0, limits = {}, maps = new Set(); const t0 = Date.now();
  for (let i = 0; i < 400; i++) {
    const lv = L.generate(s);
    if (lv === L.LEVELS[s]) fallback++;
    maps.add(lv.map.join('/') + lv.dir);
    const best = L.solve(lv, true), noT = L.solve(lv, false);
    const ok = best <= lv.limit && (s < 2 || noT > lv.limit);
    if (!ok) bad++;
    limits[lv.limit] = (limits[lv.limit] || 0) + 1;
    n++;
  }
  console.log('stage', s + 1, 'n', n, 'unique', maps.size, 'fallback', fallback, 'bad', bad, 'limits', JSON.stringify(limits), 'ms/gen', ((Date.now() - t0) / n).toFixed(1));
}
// cross-check solve() with simulate on a found path for the fixed levels
const sols = ['FFFF', 'FFFRFFF', 'FTFFF', 'FTFFLFTFFF', 'TFFRFTFFFFLFTFF'];
L.LEVELS.forEach((lv, i) => console.log('fixed', i + 1, 'solve', L.solve(lv, true), 'expected', sols[i].length, 'noThrow', L.solve(lv, false)));
console.log(L.generate(4).map.join('\n'));
