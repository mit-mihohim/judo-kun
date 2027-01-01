// 画面: クリアの演出、端末のログ、「きろく」画面、コピーと消去
const test = require('node:test');
const assert = require('node:assert/strict');
const { openGame } = require('./helpers/game.js');

const LOG = 'judokun-log-v1', OUTBOX = 'judokun-outbox-v1';

test('演出とログと「きろく」画面', async () => {
  const g = await openGame();
  await g.run('L');
  assert.equal(g.d.querySelector('#box h3').textContent, 'おしい！');
  g.click('[data-act=new]');

  const prog = g.solution();
  g.put(prog);
  g.click(g.$('go'));
  let banner = null;
  while (!g.modalOpen()) { banner ??= g.d.querySelector('.fx .banner')?.textContent ?? null; await g.sleep(5); }
  assert.equal(banner, 'やったー！');
  assert.equal(g.d.querySelector('.fx'), null, '結果が出るときには演出が片づいている');
  g.click('[data-act=next]');

  const log = g.stored(LOG);
  assert.deepEqual(log.map(r => [r.k, r.s, r.r ?? r.why, r.try]), [['run', 1, 'short', 1], ['new', 1, 'しっぱい後', 1], ['run', 1, 'clear', 1]]);
  assert.deepEqual([log[2].u, log[2].b, log[2].p], [prog.length, prog.length, prog]);

  g.click(g.$('recbtn'));
  assert.equal(g.d.querySelector('.rec .sum').textContent, '2じっこう1クリア1あそんだ日');
  assert.deepEqual([...g.d.querySelector('.rec tbody tr').children].map(c => c.textContent), ['1', '2', '1', '50%', '0.0', 'たりない']);
  assert.match(g.d.querySelector('.rec').textContent, /「せってい」を した 端末からだけ、.*作った人へも 送ります/);

  // jsdom にはクリップボードが無いので、手でコピーする欄が出る
  g.click('[data-act=copylog]');
  await g.until(() => g.d.querySelector('#logout textarea'), 'コピー用の欄が出る');
  const lines = g.d.querySelector('#logout textarea').value.split('\n');
  assert.ok(lines[1].endsWith('最初の向き,id,device'), 'CSV の末尾に id と device');
  assert.ok(lines[2].endsWith(`,${log[0].id},${log[0].device}`));
  assert.equal(lines.length, 2 + log.length);

  const waiting = g.stored(OUTBOX);
  assert.equal(waiting.length, 3);
  g.click('[data-act=wipe]');
  assert.ok(g.modalOpen());
  assert.ok(g.stored(LOG), '1回目では消えない');
  g.click('[data-act=wipe]');
  assert.equal(g.stored(LOG), null, '2回目で消える');
  assert.ok(g.d.querySelector('.rec'), '「きろく」画面に戻る');
  assert.deepEqual(g.stored(OUTBOX), waiting, '送信待ちは消えない');

  assert.deepEqual(g.errors, []);
  g.close();
});
