import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const src = fs.readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8')
  .replace('NETWORK_TIMEOUT = 3000', 'NETWORK_TIMEOUT = 30'); // 測試不用真的等 3 秒
assert.ok(src.includes('NETWORK_TIMEOUT = 30;'));

const ORIGIN = 'https://example.test';
function setup(fetchImpl) {
  const stores = new Map(), messages = [], listeners = {};
  const keyOf = (r) => (typeof r === 'string' ? r : r.url);
  const open = async (name) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const m = stores.get(name);
    return {
      match: async (r) => m.get(keyOf(r))?.clone(),
      put: async (r, res) => { m.set(keyOf(r), res); },
      keys: async () => [...m.keys()].map((url) => ({ url })),
      delete: async (r) => m.delete(keyOf(r)),
    };
  };
  const self = {
    addEventListener: (type, fn) => { listeners[type] = fn; },
    registration: { scope: `${ORIGIN}/` },
    location: { origin: ORIGIN },
    clients: { get: async () => ({ postMessage: (m) => messages.push(m) }) },
  };
  new Function('self', 'caches', 'fetch', src)(self, { open }, fetchImpl);
  return {
    messages,
    cache: (name) => open(name),
    async request(path, { mode = 'no-cors', clientId = 'c1', resultingClientId = '' } = {}) {
      const waits = [];
      let response;
      listeners.fetch({
        request: { method: 'GET', url: ORIGIN + path, mode }, clientId, resultingClientId,
        respondWith: (p) => { response = p; }, waitUntil: (p) => waits.push(p),
      });
      return { body: await (await response).text(), settled: () => Promise.all(waits) };
    },
  };
}
const later = (ms, body) => new Promise((r) => { setTimeout(() => r(new Response(body)), ms); });

test('網路正常：用新的，並存進快取', async () => {
  const sw = setup(async () => new Response('new'));
  await (await sw.cache('guanqu-shell-v2')).put(`${ORIGIN}/app.js`, new Response('old'));
  assert.equal((await sw.request('/app.js')).body, 'new');
  assert.equal(await (await (await sw.cache('guanqu-shell-v2')).match(`${ORIGIN}/app.js`)).text(), 'new');
});

test('離線：用快取；沒有快取就失敗', async () => {
  const sw = setup(async () => { throw new TypeError('offline'); });
  await (await sw.cache('guanqu-shell-v2')).put(`${ORIGIN}/app.js`, new Response('old'));
  assert.equal((await sw.request('/app.js')).body, 'old');
  await assert.rejects(sw.request('/style.css'), /offline/);
});

test('網路太慢：先用快取，新版留到下次', async () => {
  const sw = setup(() => later(80, 'new'));
  await (await sw.cache('guanqu-shell-v2')).put(`${ORIGIN}/app.js`, new Response('old'));
  const r = await sw.request('/app.js');
  assert.equal(r.body, 'old');
  await r.settled();
  assert.equal(await (await (await sw.cache('guanqu-shell-v2')).match(`${ORIGIN}/app.js`)).text(), 'new');
});

test('網路太慢又沒有快取：繼續等網路', async () => {
  const sw = setup(() => later(80, 'new'));
  assert.equal((await sw.request('/app.js')).body, 'new');
});

test('首頁用了快取，同一頁的程式也用快取，不混用新舊版', async () => {
  let delay = 80;
  const sw = setup(() => later(delay, 'new'));
  const shell = await sw.cache('guanqu-shell-v2');
  await shell.put(`${ORIGIN}/`, new Response('old page'));
  await shell.put(`${ORIGIN}/app.js`, new Response('old js'));
  assert.equal((await sw.request('/', { mode: 'navigate', resultingClientId: 'slow' })).body, 'old page');
  delay = 0;
  assert.equal((await sw.request('/app.js', { clientId: 'slow' })).body, 'old js');
  assert.equal((await sw.request('/app.js', { clientId: 'other' })).body, 'new');
});

test('先用了舊的 index.json，晚到的新版會通知頁面；版本沒變就不通知', async () => {
  for (const [version, expected] of [['b', ['data-updated']], ['a', []]]) {
    const sw = setup(() => later(80, JSON.stringify({ version })));
    await (await sw.cache('guanqu-data-v1')).put(`${ORIGIN}/data/index.json`, new Response('{"version":"a"}'));
    const r = await sw.request('/data/index.json');
    assert.equal(r.body, '{"version":"a"}');
    await r.settled();
    assert.deepEqual(sw.messages, expected);
  }
});
