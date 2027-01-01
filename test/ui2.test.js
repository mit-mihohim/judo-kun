// 画面: 「べつの もんだい」と、ランダムな盤面を2周とおして解く
const test = require('node:test');
const assert = require('node:assert/strict');
const { openGame } = require('./helpers/game.js');

const layout = g => { const b = g.readBoard(); return b.map.join('/') + b.dir; };

test('べつの もんだい と 2周の通しプレイ', async () => {
  const g = await openGame();
  let before = layout(g);
  g.click(g.$('newq'));
  assert.notEqual(layout(g), before, 'ボタンで配置が変わる');
  assert.match(g.$('say').textContent, /あたらしい もんだい！/);

  await g.run('L');
  assert.deepEqual([...g.d.querySelectorAll('#box button')].map(b => b.textContent), ['カードを なおす', 'べつの もんだいに する']);
  before = layout(g);
  g.click('[data-act=new]');
  assert.notEqual(layout(g), before, '失敗の画面からも配置が変わる');
  assert.match(g.$('count').textContent, /^0 \//);
  assert.equal(g.d.querySelector('.stg.on').textContent, '1', 'ステージは同じまま');

  await g.run('L');
  g.click('[data-act=fix]');
  assert.match(g.$('count').textContent, /^1 \//, 'なおすときは並べたカードが残る');
  g.click(g.$('clear'));

  for (let round = 0; round < 2; round++) for (let s = 0; s < 5; s++) {
    await g.clearStage();
    const expected = s === 4 ? 'くろおび ごうかく！' : 'クリア！';
    assert.equal(g.d.querySelector('#box h3').textContent, expected, `${round + 1}周目 ステージ${s + 1}`);
    g.click(s === 4 ? '[data-act=home]' : '[data-act=next]');
  }
  assert.deepEqual(g.errors, []);
  g.close();
});
