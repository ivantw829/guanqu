// 從 public/data/ 產生給搜尋引擎（和不想開地圖的人）看的靜態頁面與 sitemap.xml
//
//   node scripts/build-pages.mjs
//
// 產生的檔案（不進 git，GitHub Actions 部署前會執行這支）：
//   public/c/index.html              全臺各縣市列表
//   public/c/<縣市代碼>/index.html     縣市：警察局、各分局與派出所、各鄉鎮市區
//   public/t/<鄉鎮市區代碼>/index.html  鄉鎮市區：每個村里歸哪個派出所（推估）
//   public/s/<代號>/index.html         分局、派出所：地址、電話、推估的轄區村里
//   public/sitemap.xml
//
// 分局和派出所的代號是「警察局/上級單位/名稱」的 FNV-1a 雜湊，app.js 用同樣的算法連到這裡，
// 只要單位名稱和隸屬關係沒變，網址就不會變。

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SITE = 'https://cop.asdtw.org';
const PUBLIC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const DATA = path.join(PUBLIC, 'data');
const read = (rel) => JSON.parse(fs.readFileSync(path.join(DATA, rel), 'utf8'));
const fail = (msg) => { console.error(`錯誤：${msg}`); process.exit(1); };

// 和 app.js 的 SMS 相同（內政部警政署〈110聽語障人士報案專線〉）
const SMS = {
  臺北市: '0911510914', 新北市: '0911510105', 桃園市: '0917110880', 臺中市: '0911510915',
  臺南市: '0911510916', 高雄市: '0911510917', 基隆市: '0911510918', 新竹市: '0911510919',
  嘉義市: '0911510920', 新竹縣: '0911510921', 苗栗縣: '0911510922', 彰化縣: '0911510933',
  南投縣: '0911510923', 雲林縣: '0911510924', 嘉義縣: '0911510925', 屏東縣: '0911510926',
  宜蘭縣: '0911510927', 花蓮縣: '0911510928', 臺東縣: '0911510929', 澎湖縣: '0911510930',
  金門縣: '0911510931', 連江縣: '0911510932',
};
const COUNTY_ORDER = Object.keys(SMS);

// ---------- 小工具 ----------

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmtMobile = (d) => `${d.slice(0, 4)}-${d.slice(4, 7)}-${d.slice(7)}`;
const norm = (s) => String(s).replace(/台/g, '臺');

// 32 位元 FNV-1a，以 UTF-16 字元計算（和 app.js 的 stationSlug 一致）
function fnv1a(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

// 和 app.js 的 phone() 相同的整理規則，另外產生結構化資料用的國際格式
function phone(raw) {
  const t = String(raw || '').trim().replace(/^(0\d{1,3}[\s-]+\d{7,8})-\d{1,2}$/, '$1');
  if (!t) return null;
  const m = /^(0\d{1,3})[\s-]+(\d{5,8})$/.exec(t);
  if (m && !/^09/.test(m[1])) {
    const [, area, n] = m;
    const local = n.length === 8 ? `${n.slice(0, 4)}-${n.slice(4)}` : n.length === 7 ? `${n.slice(0, 3)}-${n.slice(3)}` : n;
    return { shown: `(${area}) ${local}`, href: `tel:${area}${n}`, intl: `+886-${area.slice(1)}-${local}` };
  }
  let d = t.replace(/\D/g, '');
  if (/^9\d{8}$/.test(d)) d = `0${d}`;
  if (/^09\d{8}$/.test(d)) return { shown: fmtMobile(d), href: `tel:${d}`, intl: `+886-${d.slice(1, 4)}-${d.slice(4, 7)}-${d.slice(7)}` };
  return d ? { shown: t, href: `tel:${d}`, intl: null } : null;
}

// ---------- 讀資料 ----------

const index = read('index.json');
const stations = read('stations.json').map((s, id) => ({ ...s, id }));
const built = index.built;
if (!/^\d{4}-\d{2}-\d{2}$/.test(built ?? '')) fail('public/data/index.json 的 built 不對，請先執行 npm run build-data');

const counties = new Map(); // 縣市名稱 → { code, name, bureau, towns: [] }
for (const c of index.counties) counties.set(c.name, { code: c.code, name: c.name, bureau: null, towns: [] });
for (const name of counties.keys()) if (!SMS[name]) fail(`不認得的縣市：${name}`);
const countyList = COUNTY_ORDER.filter((n) => counties.has(n)).map((n) => counties.get(n));

const towns = new Map(); // 鄉鎮市區代碼 → { code, name, county, villages: [] }
const villagesOf = new Map(); // 單位 id → [{ village, partial }]
const homeTown = new Map(); // 派出所 id → 所在的鄉鎮市區（取自它座落的村里）
for (const c of index.counties) {
  for (const f of read(`v/${c.code}.json`).features) {
    const p = f.properties;
    const code = p.vc.slice(0, 8);
    let t = towns.get(code);
    if (!t) towns.set(code, t = { code, name: p.t, county: counties.get(p.cn), villages: [] });
    const vil = { name: p.v, code: p.vc, town: t, s: p.s, p: p.p ?? null };
    t.villages.push(vil);
    const owners = vil.p ?? [vil.s];
    for (const id of owners) {
      if (!villagesOf.has(id)) villagesOf.set(id, []);
      villagesOf.get(id).push({ village: vil, partial: owners.length > 1 });
      if (p.h && !homeTown.has(id)) homeTown.set(id, t);
    }
  }
}
for (const t of towns.values()) t.villages.sort((a, b) => a.code.localeCompare(b.code));
for (const t of [...towns.values()].sort((a, b) => a.code.localeCompare(b.code))) t.county.towns.push(t);

// 警察局對應縣市：名稱開頭就是縣市名稱
for (const s of stations.filter((x) => x.kind === 'bureau')) {
  const c = countyList.find((x) => norm(s.name).replace(/^(福建省|臺灣省)/, "").startsWith(x.name));
  if (!c) fail(`找不到警察局所屬的縣市：${s.name}`);
  c.bureau = s;
  s.county = c;
}
for (const c of countyList) if (!c.bureau) fail(`${c.name}沒有警察局`);

// 地址開頭的「縣市＋鄉鎮市區」
function townByAddr(s) {
  const a = norm(s.addr);
  return s.county?.towns.find((t) => a.startsWith(s.county.name + t.name))
    ?? s.county?.towns.find((t) => a.startsWith(t.name));
}

// 有自己頁面的單位：分局和第一線的所（檢查哨、各種隊不做）
const pageUnits = stations.filter((s) => s.kind === 'precinct' || s.kind === 'post');
const bySlug = new Map();
for (const s of stations) {
  if (s.kind === 'bureau') continue;
  s.county = stations[s.bureau]?.county;
  if (!s.county) fail(`${s.name}沒有上級警察局`);
}
for (const s of pageUnits) {
  const parent = s.parent != null ? stations[s.parent] : null;
  s.slug = fnv1a(`${stations[s.bureau].name}/${parent?.name ?? ''}/${s.name}`);
  if (bySlug.has(s.slug)) fail(`代號重複：${s.name}、${bySlug.get(s.slug).name}`);
  bySlug.set(s.slug, s);
  s.town = homeTown.get(s.id) ?? townByAddr(s) ?? null;
  s.villages = (villagesOf.get(s.id) ?? []).sort((a, b) => a.village.code.localeCompare(b.village.code));
}
const childrenOf = (s) => stations.filter((x) => x.parent === s.id && (x.kind === 'post' || x.kind === 'precinct'));

// ---------- 版面 ----------

const urlOf = {
  home: () => '/',
  countries: () => '/c/',
  county: (c) => `/c/${c.code}/`,
  town: (t) => `/t/${t.code}/`,
  unit: (s) => `/s/${s.slug}/`,
};
const href = (u) => `../..${u}`; // 這些頁面都在第二層（/c/xxx/、/t/xxx/、/s/xxx/）
const mapHref = (lat, lng) => `../../#${lat.toFixed(5)},${lng.toFixed(5)}`;
const navHref = (s) => `https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lng}`;
const unitName = (s) => s.kind === 'precinct' ? `${s.county.name}${s.name}` : s.name;

function page({ url, depth = 2, title, description, crumbs, body, jsonld = [] }) {
  const up = '../'.repeat(depth);
  const ld = [{
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [{ name: '找管區', url: '/' }, ...crumbs].map((c, i) => ({
      '@type': 'ListItem', position: i + 1, name: c.name, item: SITE + c.url,
    })),
  }, ...jsonld.map((x) => ({ '@context': 'https://schema.org', ...x }))];
  const crumbHtml = [{ name: '找管區', url: '/' }, ...crumbs]
    .map((c, i, all) => i === all.length - 1
      ? `<li aria-current="page">${esc(c.name)}</li>`
      : `<li><a href="${up}${c.url.slice(1)}">${esc(c.name)}</a></li>`)
    .join('');
  return `<!DOCTYPE html>
<html lang="zh-Hant-TW">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#3a3a3c">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${SITE}${url}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="找管區">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${SITE}${url}">
<meta property="og:locale" content="zh_TW">
<meta property="og:image" content="${SITE}/og-image.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="${up}icon.svg" type="image/svg+xml">
<link rel="icon" href="${up}favicon-32.png" type="image/png" sizes="32x32">
<link rel="apple-touch-icon" href="${up}apple-touch-icon.png">
<link rel="stylesheet" href="${up}pages.css">
<script type="application/ld+json">${JSON.stringify(ld.length === 1 ? ld[0] : ld).replace(/</g, '\\u003c')}</script>
</head>
<body>
<header class="site-head">
  <a class="brand" href="${up}"><img src="${up}icon.svg" alt="" width="28" height="28">找管區</a>
  <a class="btn btn-primary" href="${up}">定位查詢</a>
</header>
<nav class="crumbs" aria-label="導覽路徑"><ol>${crumbHtml}</ol></nav>
<main>
${body}
</main>
<footer class="site-foot">
  <p>轄區是依村里界與派出所位置推估的，可能和實際不同，正式轄區以各縣市警察局公告為準。遇到緊急狀況請直接撥打 <a href="tel:110">110</a>。</p>
  <p>資料來源：內政部警政署〈各縣(市)警察(分)局暨所屬分駐(派出)所地址資料〉、內政部國土測繪中心〈村里界圖〉。資料整理日期：${esc(built)}。</p>
  <p><a href="${up}">找管區首頁</a>・<a href="${up}c/">各縣市派出所列表</a>・<a href="${up}about/">關於找管區與 Android App</a></p>
</footer>
</body>
</html>
`;
}

function telLink(raw) {
  const t = phone(raw);
  return t ? `<a href="${t.href}">${esc(t.shown)}</a>` : '（無資料）';
}

function smsBlock(county) {
  const num = SMS[county.name];
  return `<section class="emergency">
  <h2>報案</h2>
  <p><b>緊急狀況請直接撥打 <a href="tel:110">110</a>。</b>不用先確認轄區，110 會轉給負責的單位。</p>
  <p>不方便說話時，可以傳文字簡訊到${esc(county.name)}警察局簡訊報案專線 <a href="sms:${num}">${fmtMobile(num)}</a>，寫清楚地點和狀況。</p>
</section>`;
}

function unitList(list) {
  return `<ul class="units">${list.map((s) => `
  <li><a href="${href(urlOf.unit(s))}">${esc(s.name)}</a><span>${esc(s.addr)}</span><span>${telLink(s.tel)}</span></li>`).join('')}
</ul>`;
}

function policeStationLd(s, url) {
  const t = phone(s.tel);
  return {
    '@type': 'PoliceStation',
    '@id': `${SITE}${url}#unit`,
    name: unitName(s) === s.name ? `${s.county.name}${s.name}` : unitName(s),
    address: { '@type': 'PostalAddress', streetAddress: s.addr, addressRegion: s.county.name, addressCountry: 'TW' },
    ...(t?.intl ? { telephone: t.intl } : {}),
    geo: { '@type': 'GeoCoordinates', latitude: s.lat, longitude: s.lng },
    ...(s.villages?.length ? { areaServed: [...new Set(s.villages.map(({ village: v }) => v.town.county.name + v.town.name))].map((n) => ({ '@type': 'AdministrativeArea', name: n })) } : {}),
  };
}

// ---------- 頁面 ----------

const pages = []; // [url, html]

// 全臺列表
pages.push([urlOf.countries(), page({
  url: urlOf.countries(),
  depth: 1,
  title: '全臺派出所轄區查詢：各縣市派出所列表｜找管區',
  description: `依縣市查詢全臺 ${pageUnits.filter((s) => s.kind === 'post').length} 個派出所、分駐所的地址、電話與推估轄區，也可以查每個村里歸哪個派出所管。`,
  crumbs: [{ name: '各縣市派出所', url: urlOf.countries() }],
  body: `<h1>全臺派出所轄區查詢</h1>
<p class="lead">選擇縣市，查看各分局與派出所的地址、電話，以及每個村里歸哪個派出所管。想直接查你現在的位置，請回<a href="../">首頁</a>按「定位」。</p>
<ul class="grid">${countryCards()}
</ul>`,
})]);

function countryCards() {
  return countyList.map((c) => {
    const n = stations.filter((s) => s.kind === 'post' && s.county === c).length;
    return `
  <li><a href="../c/${c.code}/"><b>${esc(c.name)}</b><span>${c.towns.length} 個鄉鎮市區・${n} 個派出所</span></a></li>`;
  }).join('');
}

// 縣市
for (const c of countyList) {
  const url = urlOf.county(c);
  const b = c.bureau;
  const precincts = childrenOf(b).filter((s) => s.kind === 'precinct');
  const direct = childrenOf(b).filter((s) => s.kind === 'post');
  const nPosts = stations.filter((s) => s.kind === 'post' && s.county === c).length;
  pages.push([url, page({
    url,
    title: `${c.name}派出所查詢：各區派出所電話、地址與轄區｜找管區`,
    description: `${c.name}共有 ${precincts.length} 個分局、${nPosts} 個派出所（分駐所）。查詢${c.name}各分局與派出所的地址、電話，以及${c.towns.length} 個鄉鎮市區裡每個村里歸哪個派出所管。`,
    crumbs: [{ name: c.name, url }],
    jsonld: [policeStationLd(b, url)],
    body: `<h1>${esc(c.name)}的派出所與轄區</h1>
<p class="lead">${esc(c.name)}由${esc(b.name)}負責，下轄 ${precincts.length} 個分局、${nPosts} 個派出所（分駐所）。點選行政區可以查每個村里歸哪個派出所管。</p>
<section>
  <h2>${esc(b.name)}</h2>
  <dl class="facts">
    <dt>地址</dt><dd>${esc(b.addr)}</dd>
    <dt>電話</dt><dd>${telLink(b.tel)}</dd>
    <dt>簡訊報案</dt><dd><a href="sms:${SMS[c.name]}">${fmtMobile(SMS[c.name])}</a>（只收文字簡訊）</dd>
  </dl>
</section>
<section>
  <h2>依行政區查詢</h2>
  <ul class="grid">${c.towns.map((t) => `
    <li><a href="${href(urlOf.town(t))}"><b>${esc(t.name)}</b><span>${t.villages.filter((v) => v.name).length} 個村里</span></a></li>`).join('')}
  </ul>
</section>
<section>
  <h2>各分局與派出所</h2>${precincts.map((p) => `
  <h3><a href="${href(urlOf.unit(p))}">${esc(p.name)}</a></h3>
  ${unitList(childrenOf(p))}`).join('')}${direct.length ? `
  <h3>警察局直屬</h3>
  ${unitList(direct)}` : ''}
</section>
${smsBlock(c)}`,
  })]);
}

// 鄉鎮市區
const villageLabel = (vil) => vil.name || '';
for (const t of towns.values()) {
  const c = t.county;
  const url = urlOf.town(t);
  const named = t.villages.filter((v) => v.name);
  const located = pageUnits.filter((s) => s.kind === 'post' && s.town === t);
  const responsible = [...new Set(named.flatMap((v) => v.p ?? [v.s]))].map((id) => stations[id]);
  const ownerCell = (v) => {
    const ids = v.p ?? [v.s];
    const links = ids.map((id) => stations[id]).map((s) => s.slug
      ? `<a href="${href(urlOf.unit(s))}">${esc(s.name)}</a>` : esc(s.name)).join('、');
    return ids.length > 1 ? `${links}<small>依位置分管</small>` : links;
  };
  const telCell = (v) => (v.p ?? [v.s]).map((id) => telLink(stations[id].tel)).join('<br>');
  pages.push([url, page({
    url,
    title: `${c.name}${t.name}各村里歸哪個派出所管？轄區對照表｜找管區`,
    description: `${c.name}${t.name} ${named.length} 個村里各歸哪個派出所管（推估），包含${responsible.slice(0, 4).map((s) => s.name).join('、')}${responsible.length > 4 ? '等' : ''}派出所的地址與電話。`,
    crumbs: [{ name: c.name, url: urlOf.county(c) }, { name: t.name, url }],
    body: `<h1>${esc(c.name + t.name)}各村里的管區派出所</h1>
<p class="lead">下表列出${esc(c.name + t.name)}每個村里歸哪個派出所管。轄區是推估的：派出所所在的村里歸該所管，其他村里歸同一行政區內最近的派出所。${named.some((v) => v.p) ? '標「依位置分管」的村里裡有兩個以上的所，依離哪個所近切開，' : '想確認某個地點，'}可以到<a href="../../">地圖</a>上點選確切位置查詢。</p>
<div class="table-wrap">
<table class="villages">
  <thead><tr><th scope="col">村里</th><th scope="col">負責的派出所</th><th scope="col">電話</th></tr></thead>
  <tbody>${named.map((v) => `
    <tr><th scope="row">${esc(villageLabel(v))}</th><td>${ownerCell(v)}</td><td>${telCell(v)}</td></tr>`).join('')}
  </tbody>
</table>
</div>${located.length ? `
<section>
  <h2>位在${esc(t.name)}的派出所</h2>
  ${unitList(located)}
</section>` : ''}
<section>
  <h2>${esc(c.name)}其他行政區</h2>
  <ul class="inline">${c.towns.filter((x) => x !== t).map((x) => `<li><a href="${href(urlOf.town(x))}">${esc(x.name)}</a></li>`).join('')}</ul>
</section>
${smsBlock(c)}`,
  })]);
}

// 分局、派出所
for (const s of pageUnits) {
  const url = urlOf.unit(s);
  const c = s.county;
  const parent = s.parent != null ? stations[s.parent] : null;
  const bureau = stations[s.bureau];
  const t = phone(s.tel);
  const crumbs = [{ name: c.name, url: urlOf.county(c) }];
  if (parent && parent.kind === 'precinct') crumbs.push({ name: parent.name, url: urlOf.unit(parent) });
  crumbs.push({ name: s.name, url });
  const actions = `<div class="actions">
  ${t ? `<a class="btn btn-primary" href="${t.href}">撥打電話</a>` : ''}
  <a class="btn" href="${mapHref(s.lat, s.lng)}">在地圖上看轄區</a>
  <a class="btn" href="${navHref(s)}" target="_blank" rel="noopener">Google 地圖導航</a>
</div>`;

  if (s.kind === 'precinct') {
    const posts = childrenOf(s);
    const tws = [...new Set(posts.flatMap((p) => p.villages.map(({ village: v }) => v.town)))].sort((a, b) => a.code.localeCompare(b.code));
    pages.push([url, page({
      url,
      title: `${c.name}${s.name}電話、地址與所屬派出所｜找管區`,
      description: `${bureau.name}${s.name}，地址：${s.addr}${t ? `，電話：${t.shown}` : ''}。下轄${posts.slice(0, 5).map((p) => p.name).join('、')}${posts.length > 5 ? `等 ${posts.length} 個` : ''}派出所${tws.length ? `，負責${tws.map((x) => x.name).join('、')}` : ''}。`,
      crumbs,
      jsonld: [policeStationLd(s, url)],
      body: `<h1>${esc(s.name)}</h1>
<p class="org">${esc(bureau.name)}</p>
<dl class="facts">
  <dt>地址</dt><dd>${esc(s.addr)}</dd>
  <dt>電話</dt><dd>${telLink(s.tel)}</dd>
  <dt>上級單位</dt><dd><a href="${href(urlOf.county(c))}">${esc(bureau.name)}</a></dd>${tws.length ? `
  <dt>負責區域</dt><dd>${tws.map((x) => `<a href="${href(urlOf.town(x))}">${esc(x.name)}</a>`).join('、')}</dd>` : ''}
</dl>
${actions}
<section>
  <h2>${esc(s.name)}所屬派出所（${posts.length} 個）</h2>
  ${unitList(posts)}
</section>
${smsBlock(c)}`,
    })]);
    continue;
  }

  // 派出所：推估轄區依鄉鎮市區分組
  const groups = new Map();
  for (const x of s.villages) {
    const tw = x.village.town;
    if (!groups.has(tw)) groups.set(tw, []);
    if (x.village.name) groups.get(tw).push(x);
  }
  const named = s.villages.filter((x) => x.village.name);
  const siblings = parent ? childrenOf(parent).filter((x) => x !== s) : [];
  const place = s.town ? `${c.name}${s.town.name}` : c.name;
  const villageText = named.slice(0, 6).map((x) => x.village.name).join('、');
  pages.push([url, page({
    url,
    title: `${s.name}電話、地址與轄區（${c.name}${parent && parent.kind === 'precinct' ? parent.name : ''}）｜找管區`,
    description: `${place}${s.name}（${[bureau.name, parent && parent.kind === 'precinct' ? parent.name : null].filter(Boolean).join('')}），地址：${s.addr}${t ? `，電話：${t.shown}` : ''}。${named.length ? `推估轄區包含${villageText}${named.length > 6 ? `等 ${named.length} 個村里` : ''}。` : ''}`,
    crumbs,
    jsonld: [policeStationLd(s, url)],
    body: `<h1>${esc(s.name)}</h1>
<p class="org">${esc([bureau.name, parent && parent.kind === 'precinct' ? parent.name : null].filter(Boolean).join('・'))}</p>
<dl class="facts">
  <dt>地址</dt><dd>${esc(s.addr)}</dd>
  <dt>電話</dt><dd>${telLink(s.tel)}</dd>
  ${parent && parent.kind === 'precinct' ? `<dt>上級分局</dt><dd><a href="${href(urlOf.unit(parent))}">${esc(parent.name)}</a>・${telLink(parent.tel)}</dd>` : `<dt>上級單位</dt><dd><a href="${href(urlOf.county(c))}">${esc(bureau.name)}</a></dd>`}
</dl>
${actions}
<section>
  <h2>轄區範圍（推估）</h2>${named.length ? `
  <p>${esc(s.name)}負責的村里大約有以下 ${named.length} 個。${named.some((x) => x.partial) ? '標「部分」的村里裡有兩個以上的所，依離哪個所近分管。' : ''}</p>${[...groups].filter(([, list]) => list.length).map(([tw, list]) => `
  <h3><a href="${href(urlOf.town(tw))}">${esc(tw.county === c ? tw.name : tw.county.name + tw.name)}</a></h3>
  <ul class="chips">${list.map((x) => `<li>${esc(x.village.name)}${x.partial ? '<small>部分</small>' : ''}</li>`).join('')}</ul>`).join('')}` : `
  <p>推估結果裡沒有村里歸${esc(s.name)}負責，可能是因為它和其他單位登記在同一個地址，或附近另有更近的派出所。請以${esc(bureau.name)}公告為準。</p>`}
  <p class="note">轄區依村里界與派出所位置推估：派出所所在的村里歸該所管，其他村里歸同一行政區內最近的派出所。實際轄區可能不同，正式轄區以${esc(bureau.name)}公告為準。</p>
</section>${siblings.length ? `
<section>
  <h2>${esc(parent.name)}的其他派出所</h2>
  ${unitList(siblings)}
</section>` : ''}
${smsBlock(c)}`,
  })]);
}

// ---------- 輸出 ----------

for (const dir of ['c', 't', 's']) fs.rmSync(path.join(PUBLIC, dir), { recursive: true, force: true });
let bytes = 0;
for (const [url, html] of pages) {
  const file = path.join(PUBLIC, url, 'index.html');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, html);
  bytes += Buffer.byteLength(html);
}

const urls = ['/', '/about/', ...pages.map(([u]) => u)];
fs.writeFileSync(path.join(PUBLIC, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `<url><loc>${SITE}${u}</loc><lastmod>${built}</lastmod></url>`).join('\n')}
</urlset>
`);

console.log(`完成：${pages.length} 頁（${(bytes / 1024 / 1024).toFixed(1)} MB），sitemap 共 ${urls.length} 個網址`);
