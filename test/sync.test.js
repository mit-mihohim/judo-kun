// ログの送信: たまる、saved / rejected だけ消える、失敗では消えない、オフラインでも遊べる
const test = require('node:test');
const assert = require('node:assert/strict');
const { openGame, sleep } = require('./helpers/game.js');
const { loadGas } = require('./helpers/gas.js');

const LOG = 'judokun-log-v1', OUTBOX = 'judokun-outbox-v1', DEVICE = 'judokun-device-v1';
// テスト用の作りもの。本物の送り先と合言葉は、repo のどこにも書かない
const URL = 'https://script.google.com/macros/s/TEST_ONLY/exec', TOKEN = '00000000-0000-4000-8000-000000000000';
const CODE = `${URL}#${TOKEN}`, SYNC = 'judokun-sync-v1';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const queue = n => Array.from({ length: n }, (_, i) => ({ id: `q${i}`, k: 'run' }));
const ids = g => (g.stored(OUTBOX) || []).map(r => r.id);
const answer = body => ({ ok: true, json: async () => body });

// 呼ばれた内容を残し、handler の返す応答を返す fetch
function mockFetch(handler) {
  const calls = [];
  const fetch = async (url, init) => {
    const body = JSON.parse(init.body);
    calls.push({ url, init, body });
    return handler(body.records, calls.length);
  };
  return { calls, fetch };
}
const saveAll = records => answer({ ok: true, saved: records.map(r => r.id), rejected: [] });

test('設定が無ければ送らず、送信待ちにたまる', async () => {
  const { calls, fetch } = mockFetch(saveAll);
  const g = await openGame({ fetch });
  await g.run('L');
  g.click('[data-act=new]');
  assert.equal(calls.length, 0);
  const waiting = g.stored(OUTBOX);
  assert.deepEqual(waiting.map(r => r.k), ['run', 'new']);
  assert.deepEqual(waiting, g.stored(LOG), '端末のログと同じ内容');
  for (const r of waiting) { assert.match(r.id, UUID); assert.match(r.device, UUID); }
  assert.notEqual(waiting[0].id, waiting[1].id);
  assert.equal(waiting[0].device, waiting[1].device);
  assert.equal(waiting[0].device, g.w.localStorage.getItem(DEVICE));
  g.close();
});

test('実行すると送り、受け取られた分だけ消える', async () => {
  const { calls, fetch } = mockFetch(saveAll);
  const g = await openGame({ sync: CODE, fetch });
  assert.equal(calls.length, 0, '送るものが無ければ送らない');
  await g.run('L');
  await g.until(() => ids(g).length === 0, '送信待ちが空になる');
  assert.equal(calls.length, 1);
  const { url, init, body } = calls[0];
  assert.equal(url, URL);
  assert.equal(init.method, 'POST');
  assert.match(init.headers['Content-Type'], /^text\/plain/);
  assert.equal(init.mode, undefined, 'no-cors を使わない');
  assert.equal(body.token, TOKEN);
  assert.deepEqual(body.records, g.stored(LOG));
  g.close();
});

test('saved と rejected に入っていた id だけを消す。1件も減らない応答なら止まり、online でまた送る', async () => {
  const { calls, fetch } = mockFetch((records, n) => answer(n === 1 ? { ok: true, saved: ['q0', 'q55'], rejected: ['q2', null] } : { ok: true, saved: [], rejected: [] }));
  const g = await openGame({ sync: CODE, fetch, storage: { [OUTBOX]: queue(60) } });
  await g.until(() => calls.length === 2, '減ったので、続けて送る');
  await sleep(50);
  assert.equal(calls.length, 2, '減らなければ、送り続けない');
  assert.equal(ids(g).length, 58);
  assert.deepEqual(ids(g).slice(0, 3), ['q1', 'q3', 'q4']);
  assert.ok(ids(g).includes('q55'), '送っていない id は消さない');
  g.w.dispatchEvent(new g.w.Event('online'));
  await g.until(() => calls.length === 3, 'online で送る');
  await sleep(50);
  assert.equal(calls.length, 3);
  assert.equal(ids(g).length, 58);
  g.close();
});

test('51件以上たまっていても、50件ずつ古い順に、空になるまで送る', async () => {
  const { calls, fetch } = mockFetch(saveAll);
  const g = await openGame({ sync: CODE, fetch, storage: { [OUTBOX]: queue(120) } });
  await g.until(() => ids(g).length === 0, '1回のきっかけで空になる');
  await sleep(30);
  assert.deepEqual(calls.map(c => c.body.records.length), [50, 50, 20]);
  assert.deepEqual(calls.flatMap(c => c.body.records.map(r => r.id)), queue(120).map(r => r.id));
  g.close();
});

test('続けて送る途中で失敗したら止まり、残りは次のきっかけで送る', async () => {
  const { calls, fetch } = mockFetch((records, n) => {
    if (n === 2) throw new TypeError('Failed to fetch');
    return saveAll(records);
  });
  const g = await openGame({ sync: CODE, fetch, storage: { [OUTBOX]: queue(120) } });
  await g.until(() => calls.length === 2, '2回目まで送る');
  await sleep(50);
  assert.equal(calls.length, 2, '失敗したら止まる');
  assert.deepEqual(ids(g), queue(120).slice(50).map(r => r.id), '残りは消えない');
  g.w.dispatchEvent(new g.w.Event('online'));
  await g.until(() => ids(g).length === 0, '残りも送られる');
  assert.deepEqual(calls.slice(2).map(c => c.body.records.length), [50, 20]);
  g.close();
});

// 「きろく」画面を開き、設定コードを貼って「ほぞん」を押す
function enterCode(g, code) {
  g.click(g.$('recbtn'));
  g.$('synccode').value = code;
  g.click('[data-act=savesync]');
}

test('設定コードを入れると、たまっていた記録をすぐ送る。中身は画面にもコピーにも出ず、消去でも残る', async () => {
  const { calls, fetch } = mockFetch(saveAll);
  const logs = [];
  const g = await openGame({ fetch, storage: { [OUTBOX]: queue(60) } });
  for (const k of ['log', 'info', 'warn', 'error', 'debug']) g.w.console[k] = (...a) => logs.push(a.join(' '));
  await g.run('L');
  g.click('[data-act=fix]');
  g.click(g.$('recbtn'));
  assert.match(g.d.querySelector('.sync').textContent, /せってい：まだ/);
  g.click('[data-act=close]');
  assert.equal(calls.length, 0, '設定の前は送らない');

  enterCode(g, `  ${CODE}\n`);
  await g.until(() => ids(g).length === 0, 'たまっていた分が送られる');
  assert.deepEqual(calls.map(c => [c.url, c.body.token, c.body.records.length]), [[URL, TOKEN, 50], [URL, TOKEN, 11]]);
  assert.equal(g.w.localStorage.getItem(SYNC), CODE, '前後の空白は除く');
  assert.match(g.d.querySelector('.sync').textContent, /せってい ずみ/);
  assert.equal(g.$('synccode').value, '');
  assert.equal(g.$('synccode').type, 'password', '貼り付けた中身も見えない');

  g.click('[data-act=copylog]');
  await g.until(() => g.d.querySelector('#logout textarea'), 'コピー用の欄が出る');
  for (const text of [g.d.body.innerHTML.split('<script>')[0], g.d.querySelector('#logout textarea').value, logs.join()]) {
    assert.ok(!text.includes(URL) && !text.includes(TOKEN), 'URL と合言葉が出ない');
  }
  g.click('[data-act=wipe]');
  g.click('[data-act=wipe]');
  assert.equal(g.stored(LOG), null);
  assert.equal(g.w.localStorage.getItem(SYNC), CODE, '「ログを けす」では消えない');
  assert.deepEqual(g.errors, []);
  g.close();
});

test('設定は開き直しても残り、起動時に送る。入れ直すと新しい送り先に変わる', async () => {
  const { calls, fetch } = mockFetch(saveAll);
  const g = await openGame({ sync: CODE, fetch, storage: { [OUTBOX]: queue(1) } });
  await g.until(() => ids(g).length === 0, '起動時に送る');
  const next = { url: URL.replace('TEST_ONLY', 'TEST_NEXT'), token: TOKEN.replace(/0$/, '1') };
  enterCode(g, `${next.url}#${next.token}`);
  g.click('[data-act=close]');
  await g.run('L');
  await g.until(() => calls.length === 2, '実行で送る');
  assert.deepEqual([calls[1].url, calls[1].body.token], [next.url, next.token]);
  g.close();
});

const badCodes = {
  '空': '', '空白だけ': '  ', 'URL だけ': URL, '合言葉だけ': TOKEN, '合言葉が UUID でない': `${URL}#secret`,
  'ほかのサイト': `https://example.test/macros/s/TEST_ONLY/exec#${TOKEN}`, 'http': CODE.replace('https', 'http'),
  '最後が exec でない': CODE.replace('/exec', '/dev'), '後ろに余分': `${CODE}x`, '2つつなげた': `${CODE} ${CODE}`
};
test('形の違う設定コードは保存せず、知らせて、1回も送らない', async () => {
  const { calls, fetch } = mockFetch(saveAll);
  const g = await openGame({ fetch, storage: { [OUTBOX]: queue(3) } });
  for (const [name, code] of Object.entries(badCodes)) {
    enterCode(g, code);
    assert.equal(g.w.localStorage.getItem(SYNC), null, name);
    assert.match(g.$('syncmsg').textContent, /かたちが ちがうよ/, name);
    assert.match(g.d.querySelector('.sync').textContent, /せってい：まだ/, name);
  }
  g.click('[data-act=close]');
  await g.run('L');
  g.w.dispatchEvent(new g.w.Event('online'));
  await sleep(30);
  assert.equal(calls.length, 0);
  assert.equal(ids(g).length, 4, '記録はたまる');
  g.close();

  const broken = await openGame({ sync: `${URL}#secret`, fetch, storage: { [OUTBOX]: queue(1) } });
  await sleep(30);
  assert.equal(calls.length, 0, '保存された設定が壊れていても送らない');
  broken.close();
});

test('形の違うコードを入れても、前の設定は残る', async () => {
  const g = await openGame({ sync: CODE });
  enterCode(g, 'まちがい');
  assert.equal(g.w.localStorage.getItem(SYNC), CODE);
  assert.match(g.d.querySelector('.sync').textContent, /せってい ずみ/);
  g.close();
});

const failures = {
  '通信失敗': () => { throw new TypeError('Failed to fetch'); },
  'HTTP エラー': records => ({ ...saveAll(records), ok: false, status: 500 }),
  'エラー応答': records => answer({ ok: false, saved: records.map(r => r.id), rejected: [], error: 'busy' }),
  '読めない応答': () => ({ ok: true, json: async () => JSON.parse('<html>') }),
  '形の違う応答': () => answer({ ok: true, saved: 'q0' }),
  '空の応答': () => answer(null)
};
for (const [name, handler] of Object.entries(failures)) test(`${name}では消えず、画面も変わらない`, async () => {
  const { calls, fetch } = mockFetch(handler);
  const g = await openGame({ sync: CODE, fetch, storage: { [OUTBOX]: queue(3) } });
  await g.until(() => calls.length === 1, '起動時に送る');
  await sleep(20);
  assert.deepEqual(ids(g), ['q0', 'q1', 'q2']);
  await g.run('L');
  assert.equal(g.d.querySelector('#box h3').textContent, 'おしい！');
  await g.until(() => calls.length === 2, '次の実行でまた送る');
  await sleep(20);
  assert.equal(ids(g).length, 4);
  assert.deepEqual(g.errors, []);
  g.close();
});

test('同時に2つ送らず、送信中に増えた分は消さずに続けて送る', async () => {
  let release, active = 0, most = 0;
  const { calls, fetch } = mockFetch(async (records, n) => {
    most = Math.max(most, ++active);
    if (n === 1) await new Promise(r => { release = r; });
    active--;
    return saveAll(records);
  });
  const g = await openGame({ sync: CODE, fetch, storage: { [OUTBOX]: queue(1) } });
  await g.until(() => release, '1回目の送信が始まる');
  await g.run('L');
  assert.equal(calls.length, 1);
  assert.equal(ids(g).length, 2);
  release();
  await g.until(() => ids(g).length === 0, '残りも送られる');
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[1].body.records.map(r => r.k), ['run']);
  assert.match(calls[1].body.records[0].id, UUID);
  assert.equal(most, 1);
  g.close();
});

test('返事が来ない送信は打ち切り、次の機会にまた送る', async () => {
  const { calls, fetch } = mockFetch(saveAll);
  const hang = (url, init) => calls.length ? fetch(url, init) : new Promise((_, reject) => {
    calls.push('hang');
    init.signal.addEventListener('abort', () => reject(new Error('aborted')));
  });
  const g = await openGame({ sync: CODE, fetch: hang, storage: { [OUTBOX]: queue(1) } });
  await sleep(1700); // 30秒の 1/20 より長く待つ
  assert.deepEqual(ids(g), ['q0']);
  g.w.dispatchEvent(new g.w.Event('online'));
  await g.until(() => ids(g).length === 0, '送り直せる');
  g.close();
});

test('送信待ちは3000件まで。古い順に捨てる', async () => {
  const g = await openGame({ storage: { [OUTBOX]: queue(3000) } });
  await g.run('L');
  const left = ids(g);
  assert.equal(left.length, 3000);
  assert.equal(left[0], 'q1');
  assert.match(left[2999], UUID);
  g.close();
});

test('オフラインのまま5面遊べて、つながると受け口まで届く', async () => {
  const gas = loadGas({ token: TOKEN });
  let online = false;
  const g = await openGame({
    sync: CODE,
    fetch: async (url, init) => {
      if (!online) throw new TypeError('Failed to fetch');
      return { ok: true, json: async () => gas.post(init.body) };
    }
  });
  await g.run('L');
  g.click('[data-act=new]');
  for (let s = 0; s < 5; s++) {
    await g.clearStage();
    g.click(s === 4 ? '[data-act=again]' : '[data-act=next]');
  }
  assert.match(g.$('beltbox').textContent, /くろ$/);
  g.click(g.$('newq'));
  const waiting = ids(g);
  assert.equal(waiting.length, 9, '実行6回と、べつの問題3回');
  assert.equal(gas.rows().length, 0);

  online = true;
  g.w.dispatchEvent(new g.w.Event('online'));
  await g.until(() => ids(g).length === 0, '全部届く');
  assert.deepEqual(gas.rows().map(r => r[13]), waiting, 'ゲームが作る記録は、すべて受け口の検証を通る');
  assert.deepEqual(g.errors, []);
  g.close();
});
