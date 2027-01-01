// 画面: 失敗の表示、カードの出し入れ、ロック、5面クリアで帯が上がる
const test = require('node:test');
const assert = require('node:assert/strict');
const { openGame } = require('./helpers/game.js');

const count = g => g.$('count').textContent;
const BELTS = ['しろ', 'きいろ', 'オレンジ', 'みどり', 'ちゃいろ', 'くろ'];

test('カードを並べて遊ぶ', async () => {
  const g = await openGame();
  assert.match(g.$('beltbox').textContent, /しろ$/);

  // 向きを変えるだけでは、どの配置でもゴールに届かない
  await g.run('LL');
  assert.match(g.$('box').textContent, /おしい！.*ゴールまで あと すこし！/);
  g.click('[data-act=fix]');
  g.click('#prog [data-i="0"]');
  assert.match(count(g), /^1 \//, 'タップで1枚消える');
  g.click(g.$('clear'));
  assert.match(count(g), /^0 \//, 'ぜんぶ けす');
  g.click('[data-s="1"]');
  assert.match(g.$('say').textContent, /クリアすると あそべるよ/, 'ステージ2はまだ遊べない');

  for (let s = 0; s < 5; s++) {
    await g.clearStage();
    assert.equal(g.d.querySelector('#box h3').textContent, s === 4 ? 'くろおび ごうかく！' : 'クリア！');
    assert.ok(g.$('beltbox').textContent.endsWith(BELTS[s + 1]), `帯が${BELTS[s + 1]}になる`);
    g.click(s === 4 ? '[data-act=home]' : '[data-act=next]');
  }

  // ステージ3で「なげる」を抜くと、相手にぶつかる
  g.click('[data-s="2"]');
  await g.run([...g.solution()].filter(c => c !== 'T'));
  assert.match(g.$('box').textContent, /あいてに ぶつかった！/);

  // 上限より多くは置けない
  g.click('[data-act=fix]');
  g.click(g.$('clear'));
  const { limit } = g.readBoard();
  g.put('F'.repeat(limit + 2));
  assert.ok(count(g).startsWith(`${limit} / ${limit} `));
  assert.equal(g.d.querySelector('.cardbtn').disabled, true);

  assert.deepEqual(g.stored('judokun-progress-v1'), { cleared: [true, true, true, true, true] });
  assert.deepEqual(g.errors, []);
  g.close();
});
