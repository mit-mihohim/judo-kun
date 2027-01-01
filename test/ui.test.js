const { JSDOM } = require('jsdom');
const fs = require('fs');
const html = fs.readFileSync('/home/user/judo/index.html', 'utf8');
const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://example.test/' });
const w = dom.window, d = w.document;
const errs = []; w.addEventListener('error', e => errs.push(e.message));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const click = el => el.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
const sols = ['FFFF', 'FFFRFFF', 'FTFFF', 'FTFFLFTFFF', 'TFFRFTFFFFLFTFF'];
const waitModal = async () => { for (let i = 0; i < 200; i++) { if (d.getElementById('modal').classList.contains('show')) return true; await sleep(100); } return false; };
(async () => {
  await sleep(200);
  console.log('belt:', d.getElementById('beltbox').textContent, '| say:', d.getElementById('say').textContent);
  // fail case on stage 1: too few cards
  click(d.querySelector('[data-c=F]')); click(d.querySelector('[data-c=F]'));
  click(d.getElementById('go')); await waitModal();
  console.log('short test ->', d.getElementById('box').textContent);
  click(d.querySelector('[data-act=fix]'));
  // remove via tap on slot, clear
  click(d.querySelector('#prog [data-i="0"]'));
  console.log('after tap-remove count', d.getElementById('count').textContent);
  click(d.getElementById('clear'));
  // stage 2 locked?
  click(d.querySelector('[data-s="1"]'));
  console.log('locked msg:', d.getElementById('say').textContent);
  for (let s = 0; s < 5; s++) {
    for (const c of sols[s]) click(d.querySelector(`.cardbtn[data-c=${c}]`));
    console.log(`stage ${s + 1} count`, d.getElementById('count').textContent);
    click(d.getElementById('go'));
    const ok = await waitModal();
    console.log(`stage ${s + 1} modal:`, ok, d.querySelector('#box h3').textContent, '|', d.querySelector('#box p').textContent, '| belt:', d.getElementById('beltbox').textContent);
    const next = d.querySelector('[data-act=next]');
    if (s === 2) { // also check bump failure on stage 4 later
    }
    if (next) click(next);
  }
  // bump test stage 3 replay
  click(d.querySelector('[data-act=home]')); await sleep(50);
  click(d.querySelector('[data-s="2"]'));
  for (const c of 'FFF') click(d.querySelector(`.cardbtn[data-c=${c}]`));
  click(d.getElementById('go')); await waitModal();
  console.log('bump test ->', d.getElementById('box').textContent);
  // full palette test: limit 7
  click(d.querySelector('[data-act=fix]'));
  for (let i = 0; i < 9; i++) click(d.querySelector('.cardbtn[data-c=F]'));
  console.log('limit test count', d.getElementById('count').textContent, 'disabled', d.querySelector('.cardbtn').disabled);
  console.log('saved', w.localStorage.getItem('judokun-progress-v1'));
  console.log('errors', errs);
  process.exit(0);
})();
