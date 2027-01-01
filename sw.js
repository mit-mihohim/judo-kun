// ページ一式を保存して、圏外でも開けるようにする。
// つながっているときは新しい版を優先し、取れないときだけ保存した版を使う。
const PREFIX = 'judokun-';
const CACHE = PREFIX + 'pages-v2';
const TIMEOUT = 5000; // 電波が弱いとき、これ以上は待たずに保存した版を出す
const PAGE = new URL('./index.html', self.location).href;
const ROOT = new URL('./', self.location).href;
const FILES = ['./index.html', './manifest.webmanifest', './icons/icon-180.png', './icons/icon-192.png', './icons/icon-512.png',
  './fonts/MPLUSRounded1c-Medium.woff2', './fonts/MPLUSRounded1c-Bold.woff2', './fonts/MPLUSRounded1c-ExtraBold.woff2', './fonts/OFL.txt']
  .map(f => new URL(f, self.location).href);

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE)
    .then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// 保存の対象なら保存名を返す。ほかのサイト（ログの送り先など）や対象外のファイルは null
function keyFor(request) {
  if (request.method !== 'GET') return null;
  const url = request.url.split(/[?#]/)[0];
  const key = url === ROOT ? PAGE : url;
  return FILES.includes(key) ? key : null;
}

self.addEventListener('fetch', e => {
  const key = keyFor(e.request);
  if (!key) return;
  const fresh = fetch(key, { cache: 'no-cache' }).then(async res => {
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const copy = res.clone();
    try { await (await caches.open(CACHE)).put(key, copy); } catch (err) {}
    return res;
  });
  e.waitUntil(fresh.catch(() => {}));
  e.respondWith((async () => {
    const saved = await (await caches.open(CACHE)).match(key);
    if (!saved) return fresh;
    const late = new Promise(resolve => setTimeout(resolve, TIMEOUT, saved));
    return Promise.race([fresh.catch(() => saved), late]);
  })());
});
