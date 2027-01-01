// 受け口（gas/Code.gs）: 合言葉、値の検証、id の重複除外
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadGas } = require('./helpers/gas.js');

const uuid = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const run = (n, over = {}) => ({
  k: 'run', t: '2027-01-02 10:20:30', s: 3, r: 'clear', u: 5, n: 6, b: 5, lim: 7, try: 2, p: 'FTFFFF',
  map: '....../..G.../....../##E###/....../..S...', d: 0, id: uuid(n), device: uuid(999), ...over
});
const fresh = (n, over = {}) => ({ k: 'new', t: '2027-01-02 10:21:00', s: 3, why: 'しっぱい後', try: 0, id: uuid(n), device: uuid(999), ...over });

test('正しい記録を、決まった列の順で書く', () => {
  const g = loadGas();
  assert.deepEqual(g.send([run(1), run(2, { r: 'bump', u: null }), fresh(3)]), { ok: true, saved: [uuid(1), uuid(2), uuid(3)], rejected: [] });
  assert.deepEqual(g.sheets.log.rows[0], ['t', 'k', 's', 'r', 'why', 'u', 'n', 'b', 'lim', 'try', 'p', 'map', 'd', 'id', 'device', 'received']);
  const [a, b, c] = g.rows();
  assert.deepEqual(a.slice(0, 15), ['2027-01-02 10:20:30', 'run', 3, 'clear', '', 5, 6, 5, 7, 2, 'FTFFFF', '....../..G.../....../##E###/....../..S...', 0, uuid(1), uuid(999)]);
  assert.ok(!Number.isNaN(a[15].getTime()), '受信日時が入る');
  assert.equal(b[5], '');
  assert.deepEqual(c.slice(0, 15), ['2027-01-02 10:21:00', 'new', 3, '', 'しっぱい後', '', '', '', '', 0, '', '', '', uuid(3), uuid(999)]);
  assert.equal(g.state.writes, 1, 'まとめて1回で書く');
  assert.equal(g.state.locked, false);
});

test('すでにある id は書かずに saved で返す', () => {
  const g = loadGas();
  g.send([run(1)]);
  assert.deepEqual(g.send([run(1), run(2), run(2)]), { ok: true, saved: [uuid(1), uuid(2), uuid(2)], rejected: [] });
  assert.deepEqual(g.rows().map(r => r[13]), [uuid(1), uuid(2)]);
});

test('シートの行を使い切っても、行を足して書き続ける', () => {
  const g = loadGas();
  for (let i = 0; i < 1050; i += 50) {
    const { ok, saved } = g.send(Array.from({ length: 50 }, (_, j) => run(i + j)));
    assert.ok(ok && saved.length === 50, `${i + 50}件目まで書ける`);
  }
  assert.equal(g.rows().length, 1050);
});

test('合わない値は rejected にして、書かない', () => {
  const bad = {
    '数式の日時': { t: '=NOW()' }, '無い月': { t: '2027-13-01 00:00:00' }, '種類': { k: 'x' }, 'ステージ': { s: 6 }, '文字の数字': { s: '3' },
    '小数': { n: 1.5 }, '負の数': { try: -1 }, '大きすぎる数': { n: 41 }, '結果': { r: '=1+1' }, 'カード': { p: '=FF' }, '長いカード': { p: 'F'.repeat(41) },
    '配置': { map: '=IMPORTXML("x")' }, '改行つき': { p: 'F\n' }, '向き': { d: 4 }, '端末': { device: '+1' }, '足りない項目': { b: undefined },
    'クリアなのに枚数なし': { u: null }, '失敗なのに枚数あり': { r: 'bump' }, 'run なのに理由つき': { why: 'ボタン' }, '配列': { p: ['F'] }
  };
  for (const [name, over] of Object.entries(bad)) {
    const g = loadGas();
    assert.deepEqual(g.send([run(1, over), run(2)]), { ok: true, saved: [uuid(2)], rejected: [uuid(1)] }, name);
    assert.equal(g.rows().length, 1, name);
  }
  const g = loadGas();
  assert.deepEqual(g.send([fresh(1, { why: '=A1' }), fresh(2, { p: 'F' }), run(3, { id: '=A1' }), null, 5]),
    { ok: true, saved: [], rejected: [uuid(1), uuid(2), '=A1', null, null] });
  assert.equal(g.rows().length, 0);
});

test('決まった項目のほかは、送られてきても書かない', () => {
  const g = loadGas();
  g.send([run(1, { name: 'だれか', extra: '=1' })]);
  assert.equal(g.rows()[0].length, 16);
  assert.ok(!g.rows()[0].includes('だれか'));
});

test('合言葉が違う・要求がおかしいときは、何も書かない', () => {
  const g = loadGas();
  const refused = error => ({ ok: false, saved: [], rejected: [], error });
  for (const t of ['wrong', '', null, undefined, ['test-token']]) assert.deepEqual(g.post(JSON.stringify({ token: t, records: [run(1)] })), refused('token'));
  assert.deepEqual(g.post('{'), refused('json'));
  assert.deepEqual(g.post(''), refused('body'));
  assert.deepEqual(g.post('x'.repeat(100001)), refused('body'));
  assert.deepEqual(g.post('null'), refused('token'));
  assert.deepEqual(g.send({ 0: run(1) }), refused('records'));
  assert.deepEqual(g.send(Array.from({ length: 51 }, (_, i) => run(i))), refused('records'));
  assert.equal(JSON.parse(g.context.doPost(undefined).text).ok, false);
  assert.equal(g.rows().length, 0);

  const unset = loadGas({ token: '', setup: false });
  assert.deepEqual(unset.post(JSON.stringify({ token: '', records: [run(1)] })), refused('token'), '合言葉が未設定なら誰も通さない');
});

test('混雑・シートの異常・書き込みの失敗では、saved を返さない', () => {
  const g = loadGas();
  g.state.busy = true;
  assert.deepEqual(g.send([run(1)]), { ok: false, saved: [], rejected: [], error: 'busy' });
  g.state.busy = false; g.state.failWrite = true;
  assert.deepEqual(g.send([run(1)]), { ok: false, saved: [], rejected: [], error: 'internal' });
  assert.equal(g.state.locked, false, '失敗してもロックを放す');
  g.state.failWrite = false; g.sheets.log.rows[0][0] = '日時';
  assert.equal(g.send([run(1)]).error, 'sheet');
  assert.throws(() => g.context.setup(), /1行目/);
});

test('setup は合言葉とシートを用意し、2回目は変えない', () => {
  const g = loadGas({ token: '', setup: false });
  assert.match(g.context.doGet().text, /準備がまだ/);
  g.context.setup();
  assert.equal(g.props.TOKEN, 'generated-token');
  assert.equal(g.context.doGet().text, '準備OK');
  assert.deepEqual(g.send([run(1)], 'generated-token').saved, [uuid(1)]);
  g.props.TOKEN = 'changed';
  g.context.setup();
  assert.equal(g.props.TOKEN, 'changed');
  assert.equal(g.rows().length, 1);
});
