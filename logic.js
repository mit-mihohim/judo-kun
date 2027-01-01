(function (root) {
  const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  const SIZE = 6;
  const LEVELS = [
    { title: 'まっすぐ すすもう', hint: '「まえへ」を なんまい ならべれば ゴールに とどくかな？', limit: 6, dir: 0,
      map: ['......', '..G...', '......', '......', '......', '..S...'] },
    { title: 'まがってみよう', hint: 'とちゅうで「みぎを むく」か「ひだりを むく」を 入れてみよう。', limit: 10, dir: 0,
      map: ['......', '......', '....G.', '......', '..##..', '.S....'] },
    { title: 'はじめての なげる', hint: 'あいての まえで「なげる」！ いなくなったら すすめるよ。', limit: 7, dir: 0,
      map: ['......', '..G...', '......', '##E###', '......', '..S...'] },
    { title: 'まがって なげる', hint: 'あいては 2人。むきを かえる ところも あるよ。', limit: 12, dir: 1,
      map: ['....#.', '.##G#.', '.##.#.', '###E##', '#....#', 'S.E...'] },
    { title: 'さいごの しあい', hint: 'あいては 3人。2かい まがるよ。まわりみちを すると カードが たりないよ。', limit: 16, dir: 0,
      map: ['#####G', '....#E', '.##.#.', '..E...', 'E#####', 'S.....'] }
  ];

  function parse(lv) {
    const out = { start: null, goal: null, enemies: [], walls: new Set() };
    lv.map.forEach((row, y) => {
      [...row].forEach((ch, x) => {
        if (ch === 'S') out.start = { x, y };
        else if (ch === 'G') out.goal = { x, y };
        else if (ch === 'E') out.enemies.push({ x, y, id: out.enemies.length });
        else if (ch === '#') out.walls.add(x + ',' + y);
      });
    });
    return out;
  }

  // prog: array of 'F' (まえへ), 'R' (みぎを むく), 'L' (ひだりを むく), 'T' (なげる)
  function simulate(lv, prog) {
    const p = parse(lv);
    let x = p.start.x, y = p.start.y, d = lv.dir;
    const alive = new Map(p.enemies.map(e => [e.x + ',' + e.y, e.id]));
    const steps = [];
    if (!prog.length) return { steps, ok: false, reason: 'empty' };
    for (let i = 0; i < prog.length; i++) {
      const c = prog[i];
      if (c === 'L' || c === 'R') {
        d = (d + (c === 'R' ? 1 : 3)) % 4;
        steps.push({ i, type: 'turn', x, y, d, turn: c });
        continue;
      }
      const nx = x + DIRS[d][0], ny = y + DIRS[d][1], k = nx + ',' + ny;
      if (c === 'T') {
        if (alive.has(k)) {
          const id = alive.get(k);
          alive.delete(k);
          steps.push({ i, type: 'throw', x, y, d, enemy: id });
        } else {
          steps.push({ i, type: 'miss', x, y, d });
        }
        continue;
      }
      let reason = null;
      if (nx < 0 || ny < 0 || nx >= SIZE || ny >= SIZE) reason = 'edge';
      else if (p.walls.has(k)) reason = 'wall';
      else if (alive.has(k)) reason = 'bump';
      if (reason) {
        steps.push({ i, type: 'fail', x, y, d, reason });
        return { steps, ok: false, reason };
      }
      x = nx; y = ny;
      steps.push({ i, type: 'move', x, y, d });
      if (x === p.goal.x && y === p.goal.y) return { steps, ok: true, reason: 'clear', used: i + 1 };
    }
    return { steps, ok: false, reason: 'short' };
  }


  // ---- random stages ----
  // 難しさは 最初の 5ステージと そろえる: まがる回数・あいての数・みちの長さ
  const SPEC = [
    { turns: 0, opp: 0, seg: [3, 5], slack: 2, wallP: 0.15 },
    { turns: 1, opp: 0, seg: [2, 4], slack: 3, wallP: 0.3 },
    { turns: 0, opp: 1, seg: [3, 5], slack: 2, wallP: 0.85 },
    { turns: 1, opp: 2, seg: [3, 4], slack: 2, wallP: 0.8 },
    { turns: 2, opp: 3, seg: [3, 4], slack: 2, wallP: 0.8 }
  ];

  // 最短の カード枚数（とどかなければ Infinity）
  function solve(lv, allowThrow) {
    const p = parse(lv);
    const foeAt = new Map(p.enemies.map(e => [e.x + ',' + e.y, e.id]));
    const k = (x, y, d, m) => ((x * 6 + y) * 4 + d) * 16 + m;
    const seen = new Set();
    let q = [[p.start.x, p.start.y, lv.dir, 0]];
    seen.add(k(p.start.x, p.start.y, lv.dir, 0));
    for (let n = 1; q.length && n <= 40; n++) {
      const nq = [];
      const push = (x, y, d, m) => { const kk = k(x, y, d, m); if (!seen.has(kk)) { seen.add(kk); nq.push([x, y, d, m]); } };
      for (const [x, y, d, m] of q) {
        push(x, y, (d + 1) % 4, m);
        push(x, y, (d + 3) % 4, m);
        const nx = x + DIRS[d][0], ny = y + DIRS[d][1], key = nx + ',' + ny;
        if (nx < 0 || ny < 0 || nx >= SIZE || ny >= SIZE || p.walls.has(key)) continue;
        const f = foeAt.get(key);
        const foeHere = f !== undefined && !(m & (1 << f));
        if (foeHere) { if (allowThrow) push(x, y, d, m | (1 << f)); continue; }
        if (nx === p.goal.x && ny === p.goal.y) return n;
        push(nx, ny, d, m);
      }
      q = nq;
    }
    return Infinity;
  }

  function generate(idx, rnd) {
    rnd = rnd || Math.random;
    const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
    const sp = SPEC[idx], base = LEVELS[idx];
    for (let tries = 0; tries < 3000; tries++) {
      let x = ri(0, 5), y = ri(0, 5), d = ri(0, 3);
      const dir0 = d, path = [[x, y]], used = new Set([x + ',' + y]);
      let ok = true;
      for (let s = 0; s <= sp.turns && ok; s++) {
        if (s > 0) d = (d + (rnd() < 0.5 ? 1 : 3)) % 4;
        const len = ri(sp.seg[0], sp.seg[1]);
        for (let j = 0; j < len; j++) {
          x += DIRS[d][0]; y += DIRS[d][1];
          if (x < 0 || y < 0 || x >= SIZE || y >= SIZE || used.has(x + ',' + y)) { ok = false; break; }
          used.add(x + ',' + y); path.push([x, y]);
        }
      }
      if (!ok || path.length - 2 < sp.opp) continue;
      const g = [...Array(SIZE)].map(() => Array(SIZE).fill('.'));
      for (let yy = 0; yy < SIZE; yy++) for (let xx = 0; xx < SIZE; xx++)
        if (!used.has(xx + ',' + yy) && rnd() < sp.wallP) g[yy][xx] = '#';
      const mids = path.slice(1, -1);
      for (let o = 0; o < sp.opp; o++) {
        const c = mids.splice(ri(0, mids.length - 1), 1)[0];
        g[c[1]][c[0]] = 'E';
      }
      g[path[0][1]][path[0][0]] = 'S';
      const last = path[path.length - 1];
      g[last[1]][last[0]] = 'G';
      const lv = { title: base.title, hint: base.hint, dir: dir0, limit: 0, map: g.map(r => r.join('')) };
      const best = solve(lv, true);
      const planned = (path.length - 1) + sp.turns + sp.opp;
      if (best !== planned) continue; // 作った みちが いちばん みじかい ときだけ
      lv.limit = best + sp.slack;
      if (sp.opp > 0 && solve(lv, false) <= lv.limit) continue; // なげないと とおれない
      return lv;
    }
    return base;
  }

  const api = { DIRS, SIZE, LEVELS, SPEC, parse, simulate, solve, generate };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.JudoLogic = api;
})(this);
