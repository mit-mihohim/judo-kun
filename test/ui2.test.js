const { JSDOM } = require('jsdom');
const fs = require('fs');
const L = require('/home/user/judo/logic.js');
const html = fs.readFileSync('/home/user/judo/index.html', 'utf8');
const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://example.test/' });
const w = dom.window, d = w.document;
const errs = []; w.addEventListener('error', e => errs.push(e.message));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const click = el => el.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
const waitModal = async () => { for (let i = 0; i < 300; i++) { if (d.getElementById('modal').classList.contains('show')) return true; await sleep(100); } return false; };
function readBoard() {
  const cells = [...d.querySelectorAll('#board .cell')];
  const g = [...Array(6)].map(() => Array(6).fill('.'));
  cells.forEach((c, i) => { const x = i % 6, y = Math.floor(i / 6); if (c.classList.contains('wall')) g[y][x] = '#'; if (c.classList.contains('goal')) g[y][x] = 'G'; });
  d.querySelectorAll('.piece.foe').forEach(f => { g[+f.style.getPropertyValue('--y')][+f.style.getPropertyValue('--x')] = 'E'; });
  const me = d.querySelector('.piece.me');
  g[+me.style.getPropertyValue('--y')][+me.style.getPropertyValue('--x')] = 'S';
  const ang = +me.querySelector('.arrow').style.transform.match(/-?\d+/)[0];
  const limit = +d.getElementById('count').textContent.split('/')[1].trim().split(' ')[0];
  return { map: g.map(r => r.join('')), dir: ((ang / 90) % 4 + 4) % 4, limit };
}
function findProg(lv) { // BFS using simulate only (independent of solve())
  const p = L.parse(lv); const key = s => [s.x, s.y, s.d, s.m].join(',');
  let q = [{ x: p.start.x, y: p.start.y, d: lv.dir, m: 0, prog: '' }]; const seen = new Set([key(q[0])]);
  while (q.length) { const nq = [];
    for (const s of q) for (const c of 'FRLT') { const prog = s.prog + c; const r = L.simulate(lv, [...prog]);
      if (r.ok) return prog; if (r.reason !== 'short') continue; const last = r.steps[r.steps.length - 1];
      if (last.type === 'miss') continue; let m = 0; r.steps.forEach(st => { if (st.type === 'throw') m |= 1 << st.enemy; });
      const ns = { x: last.x, y: last.y, d: last.d, m, prog }; if (!seen.has(key(ns))) { seen.add(key(ns)); nq.push(ns); } }
    q = nq; if (q[0] && q[0].prog.length > 25) return null; }
  return null;
}
(async () => {
  await sleep(200);
  // new-problem button changes the board
  const b1 = readBoard().map.join('/'); click(d.getElementById('newq')); const b2 = readBoard().map.join('/');
  console.log('newq changes board:', b1 !== b2, '| say:', d.getElementById('say').textContent);
  // fail then "べつの もんだい" from modal
  click(d.querySelector('.cardbtn[data-c=L]')); click(d.getElementById('go')); await waitModal();
  console.log('fail modal buttons:', [...d.querySelectorAll('#box button')].map(b => b.textContent).join(' / '));
  const before = readBoard().map.join('/'); click(d.querySelector('[data-act=new]'));
  console.log('modal new -> changed', before !== readBoard().map.join('/'), 'prog', d.getElementById('count').textContent, 'stage tab on', d.querySelector('.stg.on').textContent);
  // fix keeps same layout
  click(d.querySelector('.cardbtn[data-c=L]')); click(d.getElementById('go')); await waitModal();
  const keep = readBoard().map.join('/'); click(d.querySelector('[data-act=fix]'));
  console.log('fix keeps layout', keep === readBoard().map.join('/'), 'prog kept', d.getElementById('count').textContent);
  click(d.getElementById('clear'));
  for (let round = 0; round < 2; round++) for (let s = 0; s < 5; s++) {
    if (round === 1 && s === 0) { click(d.querySelector('[data-s="0"]')); }
    const lv = readBoard(); const prog = findProg(lv);
    for (const c of prog) click(d.querySelector(`.cardbtn[data-c=${c}]`));
    click(d.getElementById('go')); const ok = await waitModal();
    console.log(`round ${round + 1} stage ${s + 1}: cards ${prog.length}/${lv.limit} ${prog} -> ${d.querySelector('#box h3').textContent} | ${d.getElementById('beltbox').textContent}`);
    const next = d.querySelector('[data-act=next]'); if (next) click(next); else click(d.querySelector('[data-act=home]'));
    await sleep(30);
  }
  console.log('errors', errs);
  process.exit(0);
})();
