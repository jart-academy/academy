// 학원 출결 관리 - 오프라인용 서비스 워커
// 인터넷이 되면 항상 새 파일을 먼저 받습니다(업데이트 바로 반영).
// 끊겼거나 WAIT 안에 다 받지 못할 때만 저장해 둔 파일로 열고, 늦게 온 새 파일은 저장해 뒀다가 다음에 열 때 씁니다.
// 학생·출석·결제 기록은 여기서 다루지 않습니다(브라우저 저장소·구글 연동 그대로).
const VERSION = 'v4';
const CACHE = `academy-${VERSION}`;
const ASSETS = ['./', './manifest.webmanifest', './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png'];
const WAIT = 2500; // 저장해 둔 파일이 있을 때 새 파일을 기다리는 시간(ms)
const GIVE_UP = 60000; // 뒤에서 계속 받는 것도 이만큼 지나면 그만둠(ms)
const late = new Set(); // 저장본으로 연 뒤에도 뒤에서 받고 있는 요청

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS.map((u) => new Request(u, { cache: 'no-cache' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('academy-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  // 같은 주소의 파일만 다룹니다. 구글 로그인·Firebase·글꼴 등 외부 요청은 그대로 통과.
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  // './', './index.html', './?…'는 같은 파일이라 한 이름으로 저장(옛 파일이 따로 남지 않게)
  const key = url.origin + url.pathname.replace(/\/index\.html$/, '/');
  // 앞서 멈춘 요청이 남아 있으면 브라우저가 같은 파일을 줄 세워 새 요청까지 막으므로 먼저 끊음
  late.forEach((x) => { if (x.key === key) { x.stop.abort(); late.delete(x); } });
  const stop = new AbortController();
  const net = fetch(req, { cache: 'no-cache', signal: stop.signal });
  // 끝까지 다 받은 정상 파일만 저장합니다. 오류 화면(404·500)이나 받다 끊긴 파일은 저장하지 않습니다.
  const full = net.then(async (res) => {
    const copy = res.clone();
    await res.clone().arrayBuffer();
    if (res.ok) e.waitUntil(caches.open(CACHE).then((c) => c.put(key, copy)).catch(() => {}));
    return res;
  });
  e.waitUntil(full.catch(() => {}));
  e.respondWith((async () => {
    const saved = (k) => caches.open(CACHE).then((c) => c.match(k)).catch(() => {});
    const old = await saved(key);
    // 저장해 둔 파일이 없으면 기다리는 수밖에 없음
    if (!old) return net.catch(async () => (req.mode === 'navigate' && (await saved('./'))) || Response.error());
    setTimeout(() => stop.abort(), GIVE_UP);
    return Promise.race([full, new Promise((r) => setTimeout(() => { late.add({ key, stop }); r(old); }, WAIT))]).catch(() => old);
  })());
});
