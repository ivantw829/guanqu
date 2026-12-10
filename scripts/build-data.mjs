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
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import proj4 from 'proj4';

// 用 fileURLToPath：專案放在含中文或空白的路徑時，URL 的 pathname 會是編碼過的字串
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RAW = path.join(ROOT, 'raw');
const OUT = path.join(ROOT, 'public', 'data');
const TMP = path.join(ROOT, 'raw', 'tmp');
const MAPSHAPER = path.join(ROOT, 'node_modules', '.bin', 'mapshaper');

proj4.defs('EPSG:3826', '+proj=tmerc +lat_0=0 +lon_0=121 +k=0.9999 +x_0=250000 +y_0=0 +ellps=GRS80 +units=m +no_defs');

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

function fail(msg) {
  console.error(`錯誤：${msg}`);
  process.exit(1);
}

// 先確認輸入齊全，再動 public/data/，免得少了原始資料時把現有的網站資料刪光
const csvFile = fs.existsSync(RAW) && fs.readdirSync(RAW).find((f) => /^PoliceAddress.*\.csv$/.test(f));
if (!csvFile) fail('raw/ 裡找不到 PoliceAddress*.csv，請先執行 npm run fetch-data');
const villagesDir = path.join(RAW, 'villages');
const villagesShp = fs.existsSync(villagesDir)
  ? fs.readdirSync(villagesDir).filter((f) => f.toLowerCase().endsWith('.shp')).map((f) => path.join(villagesDir, f))
  : [];
if (!villagesShp.length) fail('raw/villages/ 裡找不到村里界 .shp，請先執行 npm run fetch-data');
if (!fs.existsSync(MAPSHAPER)) fail('找不到 mapshaper，請先執行 npm install');

const [header, ...body] = parseCsv(fs.readFileSync(path.join(RAW, csvFile), 'utf8').replace(/^\uFEFF/, ''));
const REQUIRED = ['中文單位名稱', '英文單位名稱', '地址', '電話', 'POINT_X', 'POINT_Y'];
const missing = REQUIRED.filter((name) => !header.includes(name));
if (missing.length) fail(`${csvFile} 缺少欄位：${missing.join('、')}（資料格式可能改了）`);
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

const workFile = path.join(TMP, 'villages-work.json');
// 主檔是最大的 shp；其他檔（目前是 Village_Sanhe，瑪家鄉三和村這塊飛地）蓋在主檔的村里上面，
// 要先從主檔把那塊挖掉，不然同一個位置會同時屬於兩個村里
const layerName = (f) => path.basename(f, path.extname(f));
const [mainShp, ...overlayShp] = [...villagesShp].sort((a, b) => fs.statSync(b).size - fs.statSync(a).size);
execFileSync(MAPSHAPER, [
  '-i', mainShp, ...overlayShp, 'combine-files', 'encoding=utf8',
  ...overlayShp.flatMap((f) => ['-erase', `source=${layerName(f)}`, `target=${layerName(mainShp)}`]),
  '-merge-layers', 'target=*', 'force',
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
//   b. 同一村里裡有兩個以上的所（多半是山區的大村里）→ 依離哪個所近，把村里切成幾塊分給各所
//   c. 其他村里 → 同一鄉鎮市區內，離村里代表點最近的所
//   d. 鄉鎮市區內沒有任何所 → 同縣市內最近的所
// 推估結果會在網頁上標示「推估」，並提醒以警察機關公告為準。

const villageAt = (lng, lat) => villages.find((f) => {
  const [x0, y0, x1, y1] = f._bbox;
  return lng >= x0 && lng <= x1 && lat >= y0 && lat <= y1 && inGeom(lng, lat, f.geometry);
});

// 點到線段的距離（公尺，局部平面近似）
function distToSegment(lng, lat, [ax, ay], [bx, by]) {
  const k = Math.cos(lat * Math.PI / 180);
  const px = (lng - ax) * k, py = lat - ay, dx = (bx - ax) * k, dy = by - ay;
  const len = dx * dx + dy * dy;
  const t = len ? Math.max(0, Math.min(1, (px * dx + py * dy) / len)) : 0;
  return Math.hypot(px - t * dx, py - t * dy) * 111320;
}
function distToGeom(lng, lat, geom) {
  let best = Infinity;
  for (const poly of polygonsOf(geom)) for (const ring of poly) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) best = Math.min(best, distToSegment(lng, lat, ring[j], ring[i]));
  }
  return best;
}
// 離點最近、且在 maxM 公尺內的村里
function nearestVillage(lng, lat, maxM) {
  const pad = maxM / 100000;
  let best = null;
  for (const f of villages) {
    const [x0, y0, x1, y1] = f._bbox;
    if (lng < x0 - pad || lng > x1 + pad || lat < y0 - pad || lat > y1 + pad) continue;
    const d = distToGeom(lng, lat, f.geometry);
    if (d <= maxM && (!best || d < best.d)) best = { f, d };
  }
  return best;
}

// 從地址找村里：「南投縣信義鄉明德村玉山路49號」→ 信義鄉明德村
const norm = (s) => String(s).replace(/台/g, '臺');
function villageByAddress(addr) {
  const a = norm(addr);
  const hits = villages.filter((f) => {
    const p = f.properties, prefix = norm(p.COUNTYNAME + p.TOWNNAME);
    return p.VILLNAME && a.startsWith(prefix) && a.slice(prefix.length).startsWith(norm(p.VILLNAME));
  });
  return hits.length === 1 ? hits[0] : null;
}

const inTaiwan = (s) => s.lat > 21.5 && s.lat < 26.6 && s.lng > 118 && s.lng < 122.5;

// 每個所落在哪個村里。座標有問題的所，改用地址裡的村里；再不行就找 3 公里內最近的村里
const postVillage = new Map(); // station id → village
const fixes = [];
for (const s of posts) {
  const valid = inTaiwan(s);
  let v = valid ? villageAt(s.lng, s.lat) : null;
  if (v) { postVillage.set(s.id, v); continue; }
  const va = villageByAddress(s.addr);
  if (va) {
    if (!valid) {
      // 座標明顯錯誤（例如 X、Y 填成同一個數字）：把所的位置放在地址的村里裡
      [s.lng, s.lat] = va._pt.map((n) => +n.toFixed(6));
      fixes.push(`${s.name}（座標錯誤，改放在地址的${va.properties.TOWNNAME}${va.properties.VILLNAME}）`);
    } else {
      fixes.push(`${s.name}（座標不在村里內，依地址歸${va.properties.TOWNNAME}${va.properties.VILLNAME}）`);
    }
    v = va;
  } else if (valid) {
    const near = nearestVillage(s.lng, s.lat, 3000);
    if (near) {
      v = near.f;
      fixes.push(`${s.name}（座標在村里界外 ${Math.round(near.d)} 公尺，歸最近的${v.properties.TOWNNAME}${v.properties.VILLNAME}）`);
    }
  }
  if (v) postVillage.set(s.id, v);
}
if (fixes.length) console.log(`修正位置的所 ${fixes.length} 筆：\n  ${fixes.join('\n  ')}`);
const unplaced = posts.filter((s) => !postVillage.has(s.id));
if (unplaced.length) console.log(`找不到所在村里的所 ${unplaced.length} 筆（不分配轄區）：${unplaced.map((s) => s.name).join('、')}`);

// 座標完全相同的所（多半是合署辦公）用位置分不出轄區，只有排前面的會分到
const byXY = Object.groupBy(posts, (s) => `${s.lat},${s.lng}`);
const twins = Object.values(byXY).filter((l) => l.length > 1);
if (twins.length) console.log(`座標相同的所 ${twins.length} 組（後面的不分配轄區）：${twins.map((l) => l.map((s) => s.name).join('＝')).join('、')}`);

const postsByTown = new Map(), postsByCounty = new Map(), postsByVillage = new Map();
for (const s of posts) {
  const v = postVillage.get(s.id);
  if (!v) continue;
  const t = v.properties.TOWNCODE, c = v.properties.COUNTYCODE;
  if (!postsByTown.has(t)) postsByTown.set(t, []);
  if (!postsByCounty.has(c)) postsByCounty.set(c, []);
  if (!postsByVillage.has(v)) postsByVillage.set(v, []);
  postsByTown.get(t).push(s);
  postsByCounty.get(c).push(s);
  postsByVillage.get(v).push(s);
}

const nearest = (list, [x, y]) => list.reduce((best, s) => {
  const d = dist(x, y, s.lng, s.lat);
  return d < best.d ? { s, d } : best;
}, { s: null, d: Infinity }).s;

// 把村里外框切成各所的「最近區」（Voronoi）：在局部平面上用垂直平分線逐一裁切外框矩形
function voronoiCells(f, list) {
  const [x0, y0, x1, y1] = f._bbox;
  const k = Math.cos(((y0 + y1) / 2) * Math.PI / 180);
  const pad = 0.01;
  const P = list.map((s) => [s.lng * k, s.lat]);
  return list.map((s, i) => {
    let poly = [[x0 * k - pad, y0 - pad], [x1 * k + pad, y0 - pad], [x1 * k + pad, y1 + pad], [x0 * k - pad, y1 + pad]];
    for (let j = 0; j < P.length && poly.length; j++) {
      if (j === i) continue;
      const nx = P[j][0] - P[i][0], ny = P[j][1] - P[i][1];
      if (!nx && !ny) { if (j < i) poly = []; continue; } // 座標重複：留給排前面的所
      const mx = (P[i][0] + P[j][0]) / 2, my = (P[i][1] + P[j][1]) / 2;
      const side = ([x, y]) => (x - mx) * nx + (y - my) * ny; // <= 0 表示離 i 比較近
      const out = [];
      for (let a = 0; a < poly.length; a++) {
        const p = poly[a], q = poly[(a + 1) % poly.length];
        const sp = side(p), sq = side(q);
        if (sp <= 0) out.push(p);
        if ((sp < 0 && sq > 0) || (sp > 0 && sq < 0)) {
          const t = sp / (sp - sq);
          out.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]);
        }
      }
      poly = out;
    }
    if (poly.length < 3) return null;
    const ring = poly.map(([x, y]) => [x / k, y]);
    ring.push(ring[0]);
    return { type: 'Feature', properties: { cvc: f.properties.VILLCODE, cs: s.id }, geometry: { type: 'Polygon', coordinates: [ring] } };
  }).filter(Boolean);
}

const counted = { contains: 0, split: 0, town: 0, county: 0, none: 0 };
const cells = [];
const shared = new Map(); // 村里代碼 → 分到這個村里的所（兩個以上時）
for (const f of villages) {
  const p = f.properties;
  const here = postsByVillage.get(f) ?? [];
  let s, how;
  if (here.length) {
    // 村里的預設負責所：離村里代表點最近的那個
    s = nearest(here, f._pt); how = here.length > 1 ? 'split' : 'contains';
    if (here.length > 1) {
      shared.set(p.VILLCODE, here.map((x) => x.id));
      cells.push(...voronoiCells(f, here));
    }
  }
  if (!s) { s = nearest(postsByTown.get(p.TOWNCODE) ?? [], f._pt); how = 'town'; }
  if (!s) { s = nearest(postsByCounty.get(p.COUNTYCODE) ?? [], f._pt); how = 'county'; }
  if (!s) { s = nearest(posts.filter((x) => postVillage.has(x.id)), f._pt); how = 'none'; }
  counted[how]++;
  f.properties = {
    c: p.COUNTYCODE, cn: p.COUNTYNAME, t: p.TOWNNAME,
    v: p.VILLNAME || '', vc: p.VILLCODE,
    s: s.id, h: how === 'contains' || how === 'split' ? 1 : 0,
  };
}
console.log('村里歸屬方式：', counted);

const assignedFile = path.join(TMP, 'villages-assigned.json');
fs.writeFileSync(assignedFile, JSON.stringify({ type: 'FeatureCollection', features: villages.map(({ type, properties, geometry }) => ({ type, properties, geometry })) }));

// 不同村里的最近區外框可能互相重疊，疊在同一層時 mapshaper 只會留下其中一個的屬性。
// 所以把村里分組，同一組裡的外框互不重疊，每組各放一層，欄位名稱加上組別編號
const cellGroups = [];
for (const [vc, list] of Object.entries(Object.groupBy(cells, (f) => f.properties.cvc))) {
  const bb = list.map((f) => bboxOf(f.geometry)).reduce((a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]);
  const hit = (o) => !(bb[2] < o[0] || bb[0] > o[2] || bb[3] < o[1] || bb[1] > o[3]);
  let g = cellGroups.find((x) => !x.boxes.some(hit));
  if (!g) cellGroups.push(g = { boxes: [], features: [] });
  g.boxes.push(bb);
  g.features.push(...list.map((f) => ({ ...f, properties: { [`cvc${cellGroups.indexOf(g)}`]: vc, [`cs${cellGroups.indexOf(g)}`]: f.properties.cs } })));
}
const cellFiles = cellGroups.map((g, i) => {
  const file = path.join(TMP, `cells${i}.json`);
  fs.writeFileSync(file, JSON.stringify({ type: 'FeatureCollection', features: g.features }));
  return file;
});
const pickZone = ['zs = s'];
cellGroups.forEach((_, i) => pickZone.push(`if (cvc${i} === vc && cs${i} != null) zs = cs${i}`, `delete cvc${i}`, `delete cs${i}`));

// ---------- 4. 切分多所村里、簡化、依縣市切檔、合併轄區 ----------
//
// 先把村里面和各所的最近區疊成一張不重疊的拼圖（mosaic），每一塊記下它歸哪個所（zs），
// 簡化後再分別合併：依村里合併 → v/（完整的村里），依所合併 → z/（轄區）。
// 兩者來自同一份簡化結果，邊界會完全對齊。

const mosaicFile = path.join(TMP, 'mosaic.json');
execFileSync(MAPSHAPER, [
  '-i', assignedFile, ...cellFiles, 'combine-files',
  ...(cellFiles.length ? [
    '-union', `target=${['villages-assigned', ...cellFiles.map(layerName)].join(',')}`, 'name=mosaic',
    '-filter', 'vc != null',
  ] : []),
  '-each', pickZone.join('; '),
  '-simplify', '25%', 'keep-shapes',
  '-o', mosaicFile, 'format=geojson', 'precision=0.00001',
], { stdio: 'inherit' });

// 到這裡才清掉舊資料：前面任何一步失敗，網站上的資料都還在
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, 'v'), { recursive: true });
fs.mkdirSync(path.join(OUT, 'z'), { recursive: true });

execFileSync(MAPSHAPER, [
  '-i', mosaicFile,
  '-dissolve', 'vc', 'copy-fields=c,cn,t,v,s,h',
  '-split', 'c',
  '-o', path.join(OUT, 'v') + '/', 'format=geojson', 'precision=0.00001',
], { stdio: 'inherit' });

execFileSync(MAPSHAPER, [
  '-i', mosaicFile,
  '-dissolve', 'zs', 'copy-fields=c',
  '-each', 's = zs; delete zs',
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

// 多所村里加上 p（各所的編號）：前端在這種村里裡改找離查詢位置最近的所，和轄區面的切法一致
for (const f of fs.readdirSync(path.join(OUT, 'v'))) {
  const file = path.join(OUT, 'v', f);
  const fc = JSON.parse(fs.readFileSync(file, 'utf8'));
  for (const feat of fc.features) {
    const p = shared.get(feat.properties.vc);
    if (p) feat.properties.p = p;
  }
  fs.writeFileSync(file, JSON.stringify(fc));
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
// 前端用不到 id（就是陣列位置）和英文名稱，不輸出以減少下載量
fs.writeFileSync(path.join(OUT, 'stations.json'), JSON.stringify(stations.map(({ id, en, ...s }) => s)));

// 資料版本號：所有資料檔內容的雜湊。前端用它當網址參數，資料一變就不會拿到舊快取
const hash = createHash('sha256');
let total = 0;
for (const dir of ['', 'v', 'z']) for (const f of fs.readdirSync(path.join(OUT, dir)).sort()) {
  const file = path.join(OUT, dir, f);
  if (!fs.statSync(file).isFile()) continue;
  const buf = fs.readFileSync(file);
  hash.update(`${dir}/${f}\0`).update(buf);
  total += buf.length;
}

const index = {
  built: new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Taipei' }), // YYYY-MM-DD（臺灣時間）
  version: hash.digest('hex').slice(0, 12),
  sources: {
    stations: csvFile,
    villages: villagesShp.map((f) => path.basename(f)),
  },
  counties: [...counties.values()].map((e) => ({ ...e, bbox: e.bbox.map((n) => +n.toFixed(5)) })),
};
fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(index));
console.log(`完成：${counties.size} 個縣市，資料共 ${(total / 1024 / 1024).toFixed(1)} MB，版本 ${index.version} → public/data/`);
