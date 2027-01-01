// app.js 是單一檔案、沒有匯出，所以取出「小工具」「資料」兩段和 parseHash，在 Node 裡搭配真正的 public/data/ 執行
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const PUBLIC = new URL('../public/', import.meta.url);
const src = fs.readFileSync(new URL('app.js', PUBLIC), 'utf8');
function between(start, end) {
  const a = src.indexOf(start), b = src.indexOf(end, a);
  assert.ok(a >= 0 && b > a, `app.js 裡找不到「${start}」到「${end}」`);
  return src.slice(a, b);
}
const code = between('// ---------- 小工具', '// ---------- 地圖')
  + between('const pointHash', 'async function share');

const requested = [];
const fetchFile = async (url) => {
  requested.push(url);
  return { ok: true, json: async () => JSON.parse(fs.readFileSync(new URL(url.split('?')[0], PUBLIC), 'utf8')) };
};
const doc = { addEventListener() {}, querySelector: () => ({}) };
const app = new Function('window', 'document', 'navigator', 'fetch',
  `${code}; return { phone, parseHash, pointHash, lookup, stationFor, distance };`)({}, doc, {}, fetchFile);

test('電話格式', () => {
  const cases = {
    '02 25519321': ['(02) 2551-9321', 'tel:0225519321'],
    '02  25519321': ['(02) 2551-9321', 'tel:0225519321'],
    '06-2676364': ['(06) 267-6364', 'tel:062676364'],
    '04 26910205-6': ['(04) 2691-0205', 'tel:0426910205'],
    988095763: ['0988-095-763', 'tel:0988095763'],
  };
  for (const [raw, [shown, href]] of Object.entries(cases)) assert.deepEqual(app.phone(raw), { shown, href });
  assert.equal(app.phone(''), null);
});

test('分享連結的座標', () => {
  assert.deepEqual(app.parseHash('#25.04387,121.50981'), [25.04387, 121.50981]);
  assert.deepEqual(app.parseHash(app.pointHash([22.627278, 120.301437])), [22.62728, 120.30144]);
  for (const bad of ['', '#', '#about', '#35.68,139.76', '#25.04', '#25.04,121.5,1']) assert.equal(app.parseHash(bad), null);
});

async function find(lat, lng, near) {
  const r = await app.lookup(lat, lng, near);
  if (!r) return null;
  const { cn, t, v } = r.village.properties;
  return { where: cn + t + v, station: app.stationFor(r.village, lat, lng).name, off: r.off };
}

// 派出所本身的座標一定歸自己管（每個縣市各抽一個；同址的所分不出來，不抽）
test('每個縣市：派出所所在位置歸自己管', async () => {
  const stations = JSON.parse(fs.readFileSync(new URL('data/stations.json', PUBLIC), 'utf8'));
  const posts = stations.filter((s) => s.kind === 'post');
  const unique = posts.filter((s) => posts.filter((x) => x.lat === s.lat && x.lng === s.lng).length === 1);
  const picked = new Map();
  for (const s of unique) if (!picked.has(s.bureau)) picked.set(s.bureau, s);
  assert.equal(picked.size, 22);
  for (const s of picked.values()) {
    const r = await find(s.lat, s.lng, 500);
    assert.equal(r?.station, s.name);
  }
});

test('村里界外：附近有村里就用最近的，太遠就查不到', async () => {
  assert.equal(await find(24.5, 119.3, 500), null); // 臺灣海峽
  assert.equal(await find(35.68, 139.76, 2000), null); // 東京
  // 從臺東市外海往岸邊逼近，找到第一個 500 公尺內的點
  let hit = null;
  for (let lng = 121.25; lng > 121.1 && !hit; lng -= 0.002) hit = await find(22.75, lng, 500);
  assert.ok(hit && hit.off > 0 && hit.off <= 500);
  assert.match(hit.where, /^臺東縣/);
});

test('資料檔網址都帶版本號', () => {
  const { version } = JSON.parse(fs.readFileSync(new URL('data/index.json', PUBLIC), 'utf8'));
  for (const url of requested) if (url !== 'data/index.json') assert.ok(url.endsWith(`?v=${version}`), url);
});
