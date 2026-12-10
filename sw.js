// 학원 출결 관리 - 오프라인용 서비스 워커
// 인터넷이 되면 항상 새 파일을 먼저 받고(업데이트 바로 반영), 끊겼을 때만 저장해 둔 파일을 씁니다.
// 학생·출석·결제 기록은 여기서 다루지 않습니다(브라우저 저장소·구글 연동 그대로).
const VERSION = 'v2';
const CACHE = `academy-${VERSION}`;
const ASSETS = ['./', './index.html', './manifest.webmanifest', './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('academy-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  // 같은 주소의 파일만 다룹니다. 구글 로그인·Firebase·글꼴 등 외부 요청은 그대로 통과.
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    fetch(req, { cache: 'no-cache' })
      .then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || (req.mode === 'navigate' ? caches.match('./index.html') : Response.error())))
  );
});
