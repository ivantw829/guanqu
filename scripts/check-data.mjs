// 檢查 public/data/ 的資料是否完整、彼此對得上（不需要 raw/ 原始資料，CI 也會跑）
//
//   node scripts/check-data.mjs

import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const DATA = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'data');
const errors = [];
const err = (msg) => { if (errors.length < 50) errors.push(msg); else if (errors.length === 50) errors.push('…（錯誤太多，只列前 50 筆）'); };
const read = (rel) => JSON.parse(fs.readFileSync(path.join(DATA, rel), 'utf8'));

const index = read('index.json');
const stations = read('stations.json');
if (!/^\d{4}-\d{2}-\d{2}$/.test(index.built)) err(`index.json 的 built 格式不對：${index.built}`);
if (!/^[0-9a-f]{12}$/.test(index.version ?? '')) err(`index.json 缺少 version（請用 npm run build-data 重新產生）`);
if (!Array.isArray(index.counties) || index.counties.length < 22) err(`縣市只有 ${index.counties?.length} 個（應有 22 個）`);

const KINDS = new Set(['bureau', 'precinct', 'post', 'other']);
stations.forEach((s, i) => {
  if (!s.name || !KINDS.has(s.kind)) err(`stations[${i}] 名稱或種類不對：${JSON.stringify(s)}`);
  if (!(s.lat > 21.5 && s.lat < 26.6 && s.lng > 118 && s.lng < 122.5)) err(`stations[${i}] ${s.name} 座標不在臺灣：${s.lat},${s.lng}`);
  for (const k of ['parent', 'bureau']) if (s[k] != null && !stations[s[k]]) err(`stations[${i}] ${s.name} 的 ${k} 指到不存在的單位`);
});
const isPost = (id) => Number.isInteger(id) && stations[id]?.kind === 'post';

const bboxOf = (g) => {
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of polys) for (const [x, y] of p[0]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return [x0, y0, x1, y1];
};

let villages = 0;
const expected = new Set(['index.json', 'stations.json']);
for (const c of index.counties) {
  expected.add(`v/${c.code}.json`); expected.add(`z/${c.code}.json`);
  let v, z;
  try { v = read(`v/${c.code}.json`); z = read(`z/${c.code}.json`); } catch (e) { err(`${c.name}（${c.code}）的資料檔讀不到：${e.message}`); continue; }
  const zoneIds = new Set();
  for (const f of z.features) {
    if (!isPost(f.properties.s)) err(`z/${c.code}.json 有轄區指到不是派出所的單位：${f.properties.s}`);
    if (zoneIds.has(f.properties.s)) err(`z/${c.code}.json 同一個所有兩塊轄區：${f.properties.s}`);
    zoneIds.add(f.properties.s);
  }
  for (const f of v.features) {
    villages++;
    const p = f.properties;
    const where = `v/${c.code}.json ${p.t}${p.v}`;
    if (!f.geometry || !/Polygon$/.test(f.geometry.type)) { err(`${where} 沒有面`); continue; }
    if (p.c !== c.code || p.cn !== c.name) err(`${where} 的縣市欄位和檔名不一致`);
    if (!/^\d{8}[0-9A-Z]{3}$/.test(p.vc ?? '')) err(`${where} 村里代碼不對：${p.vc}`);
    if (!isPost(p.s)) err(`${where} 的負責單位不是派出所：${p.s}`);
    else if (!zoneIds.has(p.s)) err(`${where} 的負責所 ${stations[p.s].name} 在 z/ 裡沒有轄區面`);
    if (p.p != null) {
      if (!Array.isArray(p.p) || p.p.length < 2 || !p.p.includes(p.s)) err(`${where} 的 p 不對：${JSON.stringify(p.p)}`);
      else for (const id of p.p) if (!isPost(id)) err(`${where} 的 p 有不是派出所的單位：${id}`);
    }
    const [x0, y0, x1, y1] = bboxOf(f.geometry);
    const [cx0, cy0, cx1, cy1] = c.bbox;
    if (x0 < cx0 - 1e-4 || y0 < cy0 - 1e-4 || x1 > cx1 + 1e-4 || y1 > cy1 + 1e-4) err(`${where} 超出 index.json 的縣市範圍`);
  }
}

// 多出來或少掉的檔案，以及版本號是否和內容一致
const hash = createHash('sha256');
for (const dir of ['', 'v', 'z']) for (const f of fs.readdirSync(path.join(DATA, dir)).sort()) {
  const file = path.join(DATA, dir, f);
  if (!fs.statSync(file).isFile()) continue;
  const rel = dir ? `${dir}/${f}` : f;
  if (!expected.has(rel)) err(`public/data/${rel} 沒有被 index.json 用到`);
  if (rel === 'index.json') continue;
  hash.update(`${dir}/${f}\0`).update(fs.readFileSync(file));
}
// build-data 是在寫 index.json 之前算雜湊，所以這裡也不含 index.json
if (index.version && hash.digest('hex').slice(0, 12) !== index.version) err('資料檔內容和 index.json 的 version 對不上：改過資料後請重新執行 npm run build-data');

if (errors.length) {
  console.error(`資料檢查失敗：\n  ${errors.join('\n  ')}`);
  process.exit(1);
}
console.log(`資料檢查通過：${index.counties.length} 個縣市、${villages} 個村里、${stations.length} 個警察單位（版本 ${index.version}）`);
