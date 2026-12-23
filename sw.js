/* 화면(index.html)은 늘 새로 받고, 유물·그림은 한 번 받으면 기기에 보관해 다음부터 바로 연다.
   그림 주소 끝의 ?v= 는 파일 내용에서 만든 표식이라, 파일이 바뀌면 주소도 바뀌어 옛것이 보일 일이 없다. */
const SHELL_CACHE = 'ar-shell-v6', ASSETS = 'ar-assets-v1';
const SHELL = ['./', './index.html', './manifest.webmanifest',
  './icons/icon-192.png?v=9abb8bb', './icons/icon-512.png?v=9abb8bb', './icons/apple-touch-icon.png?v=9abb8bb'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL_CACHE).then(c => c.addAll(SHELL).catch(() => {})));
  self.skipWaiting();
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== SHELL_CACHE && k !== ASSETS).map(k => caches.delete(k)))));
  self.clients.claim();
});
async function asset(req, url) {
  const c = await caches.open(ASSETS), hit = await c.match(req.url);
  if (hit) return hit;
  const r = await fetch(req);
  if (r.status === 200) {
    const copy = r.clone();
    (async () => {
      await c.put(req.url, copy);
      for (const k of await c.keys(req.url, { ignoreSearch: true })) if (k.url !== req.url) await c.delete(k);   // 같은 파일의 옛 판 정리
    })().catch(() => {});
  }
  return r;
}
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  const lib = /(^|\.)(jsdelivr\.net|cdnjs\.cloudflare\.com)$/.test(url.hostname) && e.request.mode === 'cors';   // 글꼴·3D 도구 모음(주소에 판 번호가 있어 안 바뀜)
  if (lib || (url.origin === location.origin && url.searchParams.has('v'))) { e.respondWith(asset(e.request, url)); return; }
  e.respondWith(
    fetch(e.request).then(r => {
      if (e.request.mode === 'navigate') {
        const cp = r.clone(); caches.open(SHELL_CACHE).then(c => c.put(e.request, cp));
      }
      return r;
    }).catch(() => caches.match(e.request).then(m => m || caches.match('./index.html')))
  );
});
