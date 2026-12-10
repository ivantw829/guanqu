// 找管區的離線快取
//
// - 網頁本體（HTML、CSS、JS、manifest、圖示）和縣市、派出所文字頁：先走網路，拿不到才用快取，所以更新會立刻生效。
// - data/ 底下帶 ?v= 版本號的資料檔：內容不會變，有快取就直接用；同一個檔案的舊版本會順手刪掉。
// - data/index.json：先走網路（它決定資料版本號）；拿到新版本時，順手刪掉舊版本的資料檔。
// - vendor/（第三方函式庫，很少更新）：先用快取，背景再更新。
// - 其他網站的請求（底圖圖磚等）不經過這裡。
'use strict';

const SHELL_CACHE = 'guanqu-shell-v2';
const DATA_CACHE = 'guanqu-data-v1';
const SHELL = [
  './',
  'index.html',
  'style.css',
  'app.js',
  'manifest.webmanifest',
  'icon.svg',
  'favicon-32.png',
  'apple-touch-icon.png',
  'icon-192.png',
  'vendor/leaflet/leaflet.css',
  'vendor/leaflet/images/layers.png',
  'vendor/leaflet/images/layers-2x.png',
  'vendor/leaflet/leaflet.js',
  'vendor/maplibre/maplibre-gl.css',
  'vendor/maplibre/maplibre-gl.js',
  'vendor/maplibre/leaflet-maplibre-gl.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL_CACHE).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  const keep = new Set([SHELL_CACHE, DATA_CACHE]);
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('guanqu-') && !keep.has(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

async function networkFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  // 首頁不管網址後面帶什麼參數，都存成同一份；縣市、派出所等文字頁各存各的
  const home = new URL('./', self.registration.scope);
  const url = new URL(request.url);
  const isHome = url.pathname === home.pathname || url.pathname === `${home.pathname}index.html`;
  const key = request.mode === 'navigate' && isHome ? home.href : request;
  try {
    const res = await fetch(request);
    if (res.ok) cache.put(key, res.clone());
    return res;
  } catch (err) {
    const hit = await cache.match(key);
    if (hit) return hit;
    throw err;
  }
}

async function staleWhileRevalidate(request, cacheName, event) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(request);
  const update = fetch(request).then((res) => {
    if (res.ok) return cache.put(request, res.clone()).then(() => res);
    return res;
  });
  if (hit) {
    event.waitUntil(update.catch(() => {}));
    return hit;
  }
  return update;
}

// 版本固定的資料檔：有快取就用，沒有才下載，並刪掉同一個檔案的其他版本
async function versionedData(request) {
  const cache = await caches.open(DATA_CACHE);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok) {
    const path = new URL(request.url).pathname;
    for (const old of await cache.keys()) {
      if (new URL(old.url).pathname === path) await cache.delete(old);
    }
    await cache.put(request, res.clone());
  }
  return res;
}

// 拿到新的 index.json 時，刪掉不是這個版本的資料檔（沒再查過的縣市舊檔不會一直留著佔空間）
async function dataIndex(request) {
  const res = await networkFirst(request, DATA_CACHE);
  try {
    const { version, built } = await res.clone().json();
    const v = version || built;
    const cache = await caches.open(DATA_CACHE);
    for (const old of await cache.keys()) {
      const u = new URL(old.url);
      if (u.searchParams.has('v') && u.searchParams.get('v') !== v) await cache.delete(old);
    }
  } catch { /* 讀不到就算了，下次再清 */ }
  return res;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  const scope = new URL(self.registration.scope);
  if (!url.pathname.startsWith(scope.pathname)) return;
  const rel = url.pathname.slice(scope.pathname.length);

  if (rel === 'data/index.json') {
    event.respondWith(dataIndex(request));
  } else if (rel.startsWith('data/')) {
    event.respondWith(url.searchParams.has('v') ? versionedData(request) : networkFirst(request, DATA_CACHE));
  } else if (rel.startsWith('vendor/')) {
    event.respondWith(staleWhileRevalidate(request, SHELL_CACHE, event));
  } else {
    event.respondWith(networkFirst(request, SHELL_CACHE));
  }
});
