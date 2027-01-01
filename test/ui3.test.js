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
  await sleep(300);
  click(d.querySelector('[data-c="F"]')); click(d.getElementById('go')); await waitModal();
  console.log('modal after short:', d.querySelector('#box h3').textContent);
  click(d.querySelector('[data-act="new"]')); await sleep(100);
  const lv = readBoard(); const prog = findProg(lv);
  for (const c of prog) click(d.querySelector(`.cardbtn[data-c=${c}]`));
  click(d.getElementById('go'));
  let sawFx = false, banner = '';
  for (let i = 0; i < 200 && !d.getElementById('modal').classList.contains('show'); i++) { const fx = d.querySelector('.fx'); if (fx) { sawFx = true; banner = fx.querySelector('.banner').textContent; } await sleep(50); }
  console.log('celebrate fx seen:', sawFx, banner, '| fx gone at modal:', !d.querySelector('.fx'), '| modal:', d.querySelector('#box h3').textContent);
  click(d.querySelector('[data-act="next"]')); await sleep(100);
  const log = JSON.parse(w.localStorage.getItem('judokun-log-v1'));
  console.log('log', log.length, log.map(r => `${r.k}/s${r.s}/${r.r || r.why}/try${r.try}/best${r.b ?? '-'}/used${r.u ?? '-'}`).join(' | '));
  click(d.getElementById('recbtn')); await sleep(50);
  console.log('records:', d.querySelector('.rec .sum').textContent.replace(/\s+/g, ' '), '| row1:', [...d.querySelectorAll('.rec tbody tr')[0].children].map(c=>c.textContent).join(','));
  click(d.querySelector('[data-act="wipe"]')); await sleep(50);
  console.log('after 1 press: modal open', d.getElementById('modal').classList.contains('show'), 'log kept', !!w.localStorage.getItem('judokun-log-v1'));
  click(d.querySelector('[data-act="wipe"]')); await sleep(50);
  console.log('after 2 presses log:', w.localStorage.getItem('judokun-log-v1'), '| records reopened', !!d.querySelector('.rec'));
  click(d.querySelector('[data-act="copylog"]')); await sleep(100);
  console.log('copy fallback textarea:', !!d.querySelector('#logout textarea'));
  console.log('errors', errs); process.exit(0);
})();