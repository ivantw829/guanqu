// 把原始開放資料轉成網頁用的資料檔。
//
//   node scripts/build-data.mjs
//
// 輸入（scripts/fetch-data.sh 下載到 raw/）：
//   raw/PoliceAddress1_*.csv   警政署「各縣(市)警察(分)局暨所屬分駐(派出)所地址資料」（TWD97 TM2 座標）
//   raw/villages/*.shp         國土測繪中心「村里界圖(TWD97經緯度)」
//
// 輸出（public/data/）：
//   stations.json        全部警察單位（經緯度、電話、上級分局）
//   index.json           各縣市範圍，前端用來決定要載入哪個縣市
//   v/<縣市代碼>.json     村里面（屬性含推估的負責派出所 s）
//   z/<縣市代碼>.json     依派出所合併後的轄區面

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import proj4 from 'proj4';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const RAW = path.join(ROOT, 'raw');
const OUT = path.join(ROOT, 'public', 'data');
const TMP = path.join(ROOT, 'raw', 'tmp');
const MAPSHAPER = path.join(ROOT, 'node_modules', '.bin', 'mapshaper');

proj4.defs('EPSG:3826', '+proj=tmerc +lat_0=0 +lon_0=121 +k=0.9999 +x_0=250000 +y_0=0 +ellps=GRS80 +units=m +no_defs');

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, 'v'), { recursive: true });
fs.mkdirSync(path.join(OUT, 'z'), { recursive: true });
fs.mkdirSync(TMP, { recursive: true });

// ---------- 1. 警察單位 ----------

function parseCsv(text) {
  const rows = [];
  let row = [], field = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') q = false;
      else field += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.some((f) => f !== '')) rows.push(row);
      row = [];
    } else field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows;
}

const csvFile = fs.readdirSync(RAW).find((f) => /^PoliceAddress.*\.csv$/.test(f));
if (!csvFile) throw new Error('raw/ 裡找不到 PoliceAddress*.csv，請先執行 scripts/fetch-data.sh');
const [header, ...body] = parseCsv(fs.readFileSync(path.join(RAW, csvFile), 'utf8').replace(/^﻿/, ''));
const col = (name) => header.indexOf(name);

function kindOf(name) {
  if (/警察局$/.test(name)) return 'bureau';
  if (/分局$/.test(name)) return 'precinct';
  // 第一線受理報案的單位：派出所、分駐所、駐在所、連江縣的警察所
  if (/(派出所|分駐所|駐在所|警察所)$/.test(name)) return 'post';
  return 'other'; // 檢查哨、各種隊
}

const stations = [];
let bureau = null, precinct = null;
for (const r of body) {
  const name = r[col('中文單位名稱')].trim();
  const x = parseFloat(r[col('POINT_X')]), y = parseFloat(r[col('POINT_Y')]);
  if (!name || !isFinite(x) || !isFinite(y)) continue;
  const [lng, lat] = proj4('EPSG:3826', 'WGS84', [x, y]);
  const kind = kindOf(name);
  const s = {
    id: stations.length,
    name,
    en: r[col('英文單位名稱')].trim(),
    addr: r[col('地址')].trim(),
    tel: r[col('電話')].trim(),
    lat: +lat.toFixed(6),
    lng: +lng.toFixed(6),
    kind,
  };
  // CSV 依「警察局 → 分局 → 所屬各所」的順序排列，靠順序推上級單位
  if (kind === 'bureau') { bureau = s; precinct = null; }
  else if (kind === 'precinct') { precinct = s; s.parent = bureau?.id; }
  else s.parent = (precinct ?? bureau)?.id;
  s.bureau = kind === 'bureau' ? s.id : bureau?.id;
  stations.push(s);
}
const posts = stations.filter((s) => s.kind === 'post');
console.log(`警察單位 ${stations.length} 筆，其中派出所／分駐所等 ${posts.length} 筆`);

// ---------- 2. 村里面（輕度簡化後在 Node 裡做空間運算） ----------

const villagesShp = fs.readdirSync(path.join(RAW, 'villages'))
  .filter((f) => f.toLowerCase().endsWith('.shp'))
  .map((f) => path.join(RAW, 'villages', f));

const workFile = path.join(TMP, 'villages-work.json');
execFileSync(MAPSHAPER, [
  '-i', ...villagesShp, 'combine-files', 'encoding=utf8',
  '-merge-layers', 'force',
  '-proj', 'wgs84',
  '-simplify', '40%', 'keep-shapes',
  '-o', workFile, 'format=geojson', 'precision=0.000001',
], { stdio: 'inherit' });

const villages = JSON.parse(fs.readFileSync(workFile, 'utf8')).features
  .filter((f) => f.geometry);

function polygonsOf(geom) {
  return geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates;
}

function bboxOf(geom) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const poly of polygonsOf(geom)) for (const [x, y] of poly[0]) {
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  return [x0, y0, x1, y1];
}

function inRing(x, y, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function inGeom(x, y, geom) {
  return polygonsOf(geom).some((poly) => inRing(x, y, poly[0]) && !poly.slice(1).some((h) => inRing(x, y, h)));
}

function ringArea(ring) {
  let a = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) a += (ring[j][0] + ring[i][0]) * (ring[j][1] - ring[i][1]);
  return Math.abs(a / 2);
}

// 村里內的一個代表點：最大塊多邊形的面積中心；落在外面（例如 C 形村里）時改用水平掃描線上最寬一段的中點
function innerPoint(geom) {
  const poly = polygonsOf(geom).reduce((a, b) => (ringArea(b[0]) > ringArea(a[0]) ? b : a));
  const ring = poly[0];
  let a = 0, cx = 0, cy = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const f = ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
    a += f; cx += (ring[j][0] + ring[i][0]) * f; cy += (ring[j][1] + ring[i][1]) * f;
  }
  if (a !== 0) { cx /= 3 * a; cy /= 3 * a; } else [cx, cy] = ring[0];
  if (inGeom(cx, cy, { type: 'Polygon', coordinates: poly })) return [cx, cy];
  const xs = [];
  for (const r of poly) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if ((yi > cy) !== (yj > cy)) xs.push(xi + ((cy - yi) * (xj - xi)) / (yj - yi));
  }
  xs.sort((p, q) => p - q);
  let best = null;
  for (let i = 0; i + 1 < xs.length; i += 2) if (!best || xs[i + 1] - xs[i] > best[1] - best[0]) best = [xs[i], xs[i + 1]];
  return best ? [(best[0] + best[1]) / 2, cy] : ring[0];
}

// 兩點的近似距離（公尺）
function dist(lng1, lat1, lng2, lat2) {
  const k = Math.cos(((lat1 + lat2) / 2) * Math.PI / 180);
  return Math.hypot((lng2 - lng1) * k, lat2 - lat1) * 111320;
}

for (const f of villages) {
  f._bbox = bboxOf(f.geometry);
  f._pt = innerPoint(f.geometry);
}

// ---------- 3. 推估每個村里由哪個所負責 ----------
//
// 沒有全國統一的「派出所轄區界線」開放資料，所以這裡用推估：
//   a. 所在地落在某村里內 → 那個村里歸這個所
//   b. 其他村里 → 同一鄉鎮市區內，離村里代表點最近的所
//   c. 鄉鎮市區內沒有任何所 → 同縣市內最近的所
// 推估結果會在網頁上標示「推估」，並提醒以警察機關公告為準。

const postVillage = new Map(); // station id → village
for (const s of posts) {
  const v = villages.find((f) => {
    const [x0, y0, x1, y1] = f._bbox;
    return s.lng >= x0 && s.lng <= x1 && s.lat >= y0 && s.lat <= y1 && inGeom(s.lng, s.lat, f.geometry);
  });
  if (v) postVillage.set(s.id, v);
}

const postsByTown = new Map(), postsByCounty = new Map();
for (const s of posts) {
  const v = postVillage.get(s.id);
  if (!v) continue;
  const t = v.properties.TOWNCODE, c = v.properties.COUNTYCODE;
  if (!postsByTown.has(t)) postsByTown.set(t, []);
  if (!postsByCounty.has(c)) postsByCounty.set(c, []);
  postsByTown.get(t).push(s);
  postsByCounty.get(c).push(s);
}
const unplaced = posts.filter((s) => !postVillage.has(s.id));
if (unplaced.length) console.log(`座標不在任何村里內的所 ${unplaced.length} 筆：${unplaced.map((s) => s.name).join('、')}`);

const nearest = (list, [x, y]) => list.reduce((best, s) => {
  const d = dist(x, y, s.lng, s.lat);
  return d < best.d ? { s, d } : best;
}, { s: null, d: Infinity }).s;

const counted = { contains: 0, town: 0, county: 0, none: 0 };
const byVillage = new Map();
for (const [sid, v] of postVillage) {
  // 同一村里有兩個以上的所時，取離村里代表點最近的那個
  const prev = byVillage.get(v);
  const s = stations[sid];
  if (!prev || dist(v._pt[0], v._pt[1], s.lng, s.lat) < dist(v._pt[0], v._pt[1], prev.lng, prev.lat)) byVillage.set(v, s);
}
for (const f of villages) {
  const p = f.properties;
  let s = byVillage.get(f), how = 'contains';
  if (!s) { s = nearest(postsByTown.get(p.TOWNCODE) ?? [], f._pt); how = 'town'; }
  if (!s) { s = nearest(postsByCounty.get(p.COUNTYCODE) ?? [], f._pt); how = 'county'; }
  if (!s) { s = nearest(posts, f._pt); how = 'none'; }
  counted[how]++;
  f.properties = {
    c: p.COUNTYCODE, cn: p.COUNTYNAME, t: p.TOWNNAME,
    v: p.VILLNAME || '', vc: p.VILLCODE,
    s: s.id, h: how === 'contains' ? 1 : 0,
  };
  delete f._bbox; delete f._pt;
}
console.log('村里歸屬方式：', counted);

const assignedFile = path.join(TMP, 'villages-assigned.json');
fs.writeFileSync(assignedFile, JSON.stringify({ type: 'FeatureCollection', features: villages }));

// ---------- 4. 依縣市切檔、簡化、合併轄區 ----------

execFileSync(MAPSHAPER, [
  '-i', assignedFile,
  '-simplify', '25%', 'keep-shapes',
  '-split', 'c',
  '-o', path.join(OUT, 'v') + '/', 'format=geojson', 'precision=0.00001',
], { stdio: 'inherit' });

execFileSync(MAPSHAPER, [
  '-i', assignedFile,
  '-simplify', '25%', 'keep-shapes',
  '-dissolve', 's', 'copy-fields=c',
  '-split', 'c',
  '-each', 'delete c',
  '-o', path.join(OUT, 'z') + '/', 'format=geojson', 'precision=0.00001',
], { stdio: 'inherit' });

// mapshaper 依 split 欄位命名成 <原檔名>-<值>.json，改成 <值>.json
for (const dir of ['v', 'z']) {
  for (const f of fs.readdirSync(path.join(OUT, dir))) {
    const m = f.match(/-(\d+)\.json$/);
    if (m) fs.renameSync(path.join(OUT, dir, f), path.join(OUT, dir, `${m[1]}.json`));
  }
}

// ---------- 5. 縣市索引與單位清單 ----------

const counties = new Map();
for (const f of villages) {
  const { c, cn } = f.properties;
  const b = bboxOf(f.geometry);
  const e = counties.get(c) ?? { code: c, name: cn, bbox: [Infinity, Infinity, -Infinity, -Infinity] };
  e.bbox = [Math.min(e.bbox[0], b[0]), Math.min(e.bbox[1], b[1]), Math.max(e.bbox[2], b[2]), Math.max(e.bbox[3], b[3])];
  counties.set(c, e);
}
const index = {
  built: new Date().toISOString().slice(0, 10),
  sources: {
    stations: csvFile,
    villages: villagesShp.map((f) => path.basename(f)),
  },
  counties: [...counties.values()].map((e) => ({ ...e, bbox: e.bbox.map((n) => +n.toFixed(5)) })),
};
fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(index));
// 前端用不到 id（就是陣列位置）和英文名稱，不輸出以減少下載量
fs.writeFileSync(path.join(OUT, 'stations.json'), JSON.stringify(stations.map(({ id, en, ...s }) => s)));

let total = 0;
for (const dir of ['', 'v', 'z']) for (const f of fs.readdirSync(path.join(OUT, dir))) {
  const st = fs.statSync(path.join(OUT, dir, f));
  if (st.isFile()) total += st.size;
}
console.log(`完成：${counties.size} 個縣市，資料共 ${(total / 1024 / 1024).toFixed(1)} MB → public/data/`);
