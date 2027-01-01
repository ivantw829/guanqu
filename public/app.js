'use strict';

(() => {
  // ---------- 小工具 ----------

  const $ = (sel) => document.querySelector(sel);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const COLOR = { navy: '#3a3a3c', blue: '#2c2c2e' };

  // Android App（Capacitor）：網站檔案打包在 APK 裡，網址是 https://localhost/。
  // App 裡沒有給搜尋引擎的文字頁，分享連結和文字頁一律指向正式網站
  const CAP = window.Capacitor;
  const NATIVE = !!CAP?.isNativePlatform?.();
  const SITE = 'https://cop.asdtw.org/';

  const ICON = {
    // 和 logo 同款的定位針：深灰針身、針頭是方形的「口」
    brandPin:'<svg viewBox="0 0 24 31" aria-hidden="true"><path d="M12 30S1.2 20.8 1.2 12a10.8 10.8 0 0 1 21.6 0C22.8 20.8 12 30 12 30Z" fill="#3a3a3c" stroke="#fdf6ec" stroke-width="1.6"/><rect x="8" y="8" width="8" height="8" rx="1.6" fill="#fdf6ec"/></svg>',
    share: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5v11M7.5 7.5 12 3l4.5 4.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M6 11H5v9.5h14V11h-1" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    pin: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22s7-6.3 7-12a7 7 0 1 0-14 0c0 5.7 7 12 7 12Z" fill="currentColor"/><circle cx="12" cy="10" r="2.6" fill="#fff"/></svg>',
    phone: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.6 3.5h2.6l1.4 4.2-2 1.4a11.5 11.5 0 0 0 6.3 6.3l1.4-2 4.2 1.4v2.6a2 2 0 0 1-2.2 2A16.6 16.6 0 0 1 4.6 5.7a2 2 0 0 1 2-2.2Z" fill="currentColor"/></svg>',
    nav: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 3.5 3.5 10.7l7 2.8 2.8 7Z" fill="currentColor"/></svg>',
    shield: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5 4 5.6v5.6c0 5 3.4 9 8 10.3 4.6-1.3 8-5.3 8-10.3V5.6Z" fill="currentColor"/><path d="m12 7.4 1.3 2.7 3 .4-2.2 2.1.5 3-2.6-1.4-2.6 1.4.5-3-2.2-2.1 3-.4Z" fill="#fff"/></svg>',
    sms: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4.5h16a1.5 1.5 0 0 1 1.5 1.5v10a1.5 1.5 0 0 1-1.5 1.5H9.5L5 21v-3.5H4A1.5 1.5 0 0 1 2.5 16V6A1.5 1.5 0 0 1 4 4.5Z" fill="currentColor"/><path d="M7 9.5h10M7 13h6" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/></svg>',
  };

  // 各縣市警察局的手機簡訊報案專線（只收文字簡訊 SMS，不收 MMS）
  // 來源：內政部警政署〈110聽語障人士報案專線〉，頁面更新日期 115-07-20
  // https://www.npa.gov.tw/ch/app/artwebsite/view?module=artwebsite&id=808&serno=d08673f4-0775-4a09-b4d8-d47c2c4edca2
  const SMS = {
    臺北市: '0911510914', 新北市: '0911510105', 桃園市: '0917110880', 臺中市: '0911510915',
    臺南市: '0911510916', 高雄市: '0911510917', 基隆市: '0911510918', 新竹市: '0911510919',
    嘉義市: '0911510920', 新竹縣: '0911510921', 苗栗縣: '0911510922', 彰化縣: '0911510933',
    南投縣: '0911510923', 雲林縣: '0911510924', 嘉義縣: '0911510925', 屏東縣: '0911510926',
    宜蘭縣: '0911510927', 花蓮縣: '0911510928', 臺東縣: '0911510929', 澎湖縣: '0911510930',
    金門縣: '0911510931', 連江縣: '0911510932',
  };
  // 分局、派出所文字頁的網址代號：「警察局/上級單位/名稱」的 32 位元 FNV-1a（和 scripts/build-pages.mjs 一致）
  function stationSlug(st) {
    if (st.kind !== 'post' && st.kind !== 'precinct') return null;
    const key = `${STATIONS[st.bureau]?.name ?? ''}/${st.parent != null ? STATIONS[st.parent].name : ''}/${st.name}`;
    let h = 0x811c9dc5;
    for (let i = 0; i < key.length; i++) {
      h ^= key.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h.toString(16).padStart(8, '0');
  }
  const fmtMobile = (d) => `${d.slice(0, 4)}-${d.slice(4, 7)}-${d.slice(7)}`;
  // sms: 連結。「?&body=」的寫法 iPhone 和 Android 都能帶入內文
  const smsHref = (num, body) => `sms:${num}${body ? `?&body=${encodeURIComponent(body)}` : ''}`;

  // 兩點距離（公尺），haversine
  function distance(lat1, lng1, lat2, lng2) {
    const R = 6371000, r = Math.PI / 180;
    const a = Math.sin(((lat2 - lat1) * r) / 2) ** 2 +
      Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(((lng2 - lng1) * r) / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(a));
  }
  const fmtDist = (m) => (m < 1000 ? `${Math.round(m / 10) * 10} 公尺` : `${(m / 1000).toFixed(m < 10000 ? 1 : 0)} 公里`);

  // 原始資料的電話格式不一，整理成顯示用和撥號用兩種：
  //   「02 25519321」「02  25519321」「06-2676364」→ 顯示「(02) 2551-9321」，撥號「0225519321」
  //   「04 26910205-6」（尾碼 5、6 兩支）→ 撥第一支
  //   「988095763」（手機少了開頭的 0）→ 「0988-095-763」
  function phone(raw) {
    const t = String(raw || '').trim().replace(/^(0\d{1,3}[\s-]+\d{7,8})-\d{1,2}$/, '$1');
    if (!t) return null;
    const m = /^(0\d{1,3})[\s-]+(\d{5,8})$/.exec(t);
    if (m && !/^09/.test(m[1])) {
      const [, area, n] = m;
      const local = n.length === 8 ? `${n.slice(0, 4)}-${n.slice(4)}` : n.length === 7 ? `${n.slice(0, 3)}-${n.slice(3)}` : n;
      return { shown: `(${area}) ${local}`, href: `tel:${area}${n}` };
    }
    let d = t.replace(/\D/g, '');
    if (/^9\d{8}$/.test(d)) d = `0${d}`;
    if (/^09\d{8}$/.test(d)) return { shown: fmtMobile(d), href: `tel:${d}` };
    return d ? { shown: t, href: `tel:${d}` } : null;
  }

  function inRing(x, y, ring) {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i], [xj, yj] = ring[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }
  function inGeom(x, y, g) {
    const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
    return polys.some((p) => inRing(x, y, p[0]) && !p.slice(1).some((h) => inRing(x, y, h)));
  }
  function bboxOf(g) {
    const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of polys) for (const [x, y] of p[0]) {
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    return [x0, y0, x1, y1];
  }

  // ---------- 資料 ----------

  const cache = new Map();
  function getJSON(url, init) {
    if (!cache.has(url)) {
      cache.set(url, fetch(url, init).then((r) => {
        if (!r.ok) throw new Error(`${url} ${r.status}`);
        return r.json();
      }).catch((e) => { cache.delete(url); throw e; }));
    }
    return cache.get(url);
  }

  // 資料檔網址帶上版本號（資料內容的雜湊）：資料更新後不會拿到舊快取，各檔的派出所編號也一定對得上
  let INDEX = null, STATIONS = null;
  const dataUrl = (file) => `data/${file}?v=${encodeURIComponent(INDEX.version || INDEX.built)}`;
  // 第一次載入失敗（例如剛好沒網路）時，下次查詢會重新下載，不用重新整理頁面
  let readyPromise = null;
  function ready() {
    if (!readyPromise) {
      // index.json 決定資料版本號，一定要向伺服器確認最新版（no-cache 會用 ETag 驗證，沒變就不重新下載）
      readyPromise = getJSON('data/index.json', { cache: 'no-cache' }).then(async (i) => {
        INDEX = i;
        const s = await getJSON(dataUrl('stations.json'));
        STATIONS = s.map((st, id) => ({ ...st, id }));
        $('#dataDate').textContent = `資料整理日期：${i.built}`;
      }).catch((e) => { readyPromise = null; throw e; });
    }
    return readyPromise;
  }

  // 頁面開著很久（例如加到主畫面後一直放在背景）又回到前景時，檢查資料有沒有更新。
  // 資料一換版，各檔的派出所編號就可能不同，要整組重新載入，不能新舊混用
  let checkedAt = Date.now();
  async function refreshData() {
    if (!INDEX) return;
    checkedAt = Date.now();
    try {
      const r = await fetch('data/index.json', { cache: 'no-cache' });
      const i = r.ok ? await r.json() : null;
      if (!i || (i.version || i.built) === (INDEX.version || INDEX.built)) return;
      cache.clear();
      readyPromise = null;
      shownCounty = null;
      layers.zones.clearLayers();
      layers.stations.clearLayers();
      await ready();
    } catch { /* 沒網路就先用原本的資料 */ }
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && Date.now() - checkedAt >= 3600e3) refreshData();
  });
  // 網路太慢時 service worker 會先給快取的 index.json；之後才收到新版的話會通知這裡換資料
  navigator.serviceWorker?.addEventListener('message', (e) => {
    if (e.data === 'data-updated') refreshData();
  });

  async function villagesOf(code) {
    const fc = await getJSON(dataUrl(`v/${code}.json`));
    if (!fc._prepared) {
      for (const f of fc.features) f._bbox = bboxOf(f.geometry);
      fc._prepared = true;
    }
    return fc;
  }

  const bboxArea = ([x0, y0, x1, y1]) => (x1 - x0) * (y1 - y0);

  // 點到村里邊界的距離（公尺，局部平面近似；只用在幾公里內的近距離）
  function distToGeom(lng, lat, g) {
    const k = Math.cos(lat * Math.PI / 180);
    let best = Infinity;
    for (const poly of g.type === 'Polygon' ? [g.coordinates] : g.coordinates) for (const ring of poly) {
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [ax, ay] = ring[j], [bx, by] = ring[i];
        const px = (lng - ax) * k, py = lat - ay, dx = (bx - ax) * k, dy = by - ay;
        const len = dx * dx + dy * dy;
        const t = len ? Math.max(0, Math.min(1, (px * dx + py * dy) / len)) : 0;
        best = Math.min(best, Math.hypot(px - t * dx, py - t * dy));
      }
    }
    return best * 111320;
  }

  // 找出點所在的村里。點在村里界外（海邊、港口、河口，或定位飄到海上）時，
  // 改找 near 公尺內最近的村里，並回傳離村里界多遠
  async function lookup(lat, lng, near = 0) {
    await ready();
    const pad = near / 100000;
    const hit = (bbox, p) => lng >= bbox[0] - p && lng <= bbox[2] + p && lat >= bbox[1] - p && lat <= bbox[3] + p;
    // 範圍小的縣市先查：臺北市整個在新北市的範圍框裡，先查臺北市就不用多下載新北市的資料
    const candidates = INDEX.counties
      .filter((c) => hit(c.bbox, pad))
      .sort((a, b) => bboxArea(a.bbox) - bboxArea(b.bbox));
    const exact = candidates.filter((c) => hit(c.bbox, 0));
    for (const c of exact) {
      const fc = await villagesOf(c.code);
      const f = fc.features.find((v) => hit(v._bbox, 0) && inGeom(lng, lat, v.geometry));
      if (f) return { village: f, off: 0 };
    }
    if (!near) return null;
    let best = null;
    for (const c of candidates) {
      const fc = await villagesOf(c.code);
      for (const v of fc.features) {
        if (!hit(v._bbox, pad)) continue;
        const d = distToGeom(lng, lat, v.geometry);
        if (d <= near && (!best || d < best.off)) best = { village: v, off: d };
      }
    }
    return best;
  }

  // 村里裡有兩個以上的所時（p），依離查詢位置最近的所決定，和轄區面的切法一致
  function stationFor(village, lat, lng) {
    const { s, p } = village.properties;
    if (!Array.isArray(p)) return STATIONS[s];
    let best = null;
    for (const id of p) {
      const st = STATIONS[id];
      const d = distance(lat, lng, st.lat, st.lng);
      if (!best || d < best.d) best = { st, d };
    }
    return best.st;
  }

  // 和這個所座標完全相同的其他所（多半是合署辦公，位置上分不出轄區）
  const sameSite = (station) => STATIONS.filter((x) => x.kind === 'post' && x.id !== station.id && x.lat === station.lat && x.lng === station.lng);

  function nearestPost(lat, lng) {
    let best = null;
    for (const s of STATIONS) {
      if (s.kind !== 'post') continue;
      const d = distance(lat, lng, s.lat, s.lng);
      if (!best || d < best.d) best = { s, d };
    }
    return best;
  }

  // ---------- 地圖 ----------

  const map = L.map('map', { zoomControl: false, attributionControl: true }).setView([23.7, 120.95], 7);
  L.control.zoom({ position: 'topright' }).addTo(map);

  // 底圖：預設用 OpenFreeMap 的向量地圖（標籤改成只顯示中文），不支援 WebGL 時改用國土測繪中心的電子地圖
  const NLSC_ATTR = '&copy; <a href="https://maps.nlsc.gov.tw/" target="_blank" rel="noopener">內政部國土測繪中心</a>';
  const OFM_ATTR = '<a href="https://openfreemap.org/" target="_blank" rel="noopener">OpenFreeMap</a> &copy; <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">OpenMapTiles</a> &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';
  const nlsc = (layer) => L.tileLayer(`https://wmts.nlsc.gov.tw/wmts/${layer}/default/GoogleMapsCompatible/{z}/{y}/{x}`, {
    maxZoom: 19, maxNativeZoom: 19, minZoom: 6, attribution: NLSC_ATTR,
  });

  const hasWebGL = (() => {
    if (!window.maplibregl || !L.maplibreGL) return false;
    try {
      const c = document.createElement('canvas');
      return !!(c.getContext('webgl2') || c.getContext('webgl'));
    } catch { return false; }
  })();

  function vectorLayer(style) {
    const layer = L.maplibreGL({
      style: `https://tiles.openfreemap.org/styles/${style}`,
      attribution: OFM_ATTR,
      // 中日韓文字用系統字型畫，不用下載字型檔
      localIdeographFontFamily: '"PingFang TC", "Noto Sans TC", "Microsoft JhengHei", sans-serif',
    });
    // 有些圖資沒有樣式拿來比大小的數值欄位（例如國家標籤的 rank），MapLibre 每次遇到都會在主控台警告。
    // 先確認欄位存在再比較（all 會短路），結果和原本一樣（缺欄位時原本也是不符合）
    const guardNumeric = (e) => {
      if (!Array.isArray(e)) return e;
      if (['<', '<=', '>', '>='].includes(e[0]) && Array.isArray(e[1]) && e[1][0] === 'get' && e[1].length === 2 && typeof e[1][1] === 'string') {
        return ['all', ['has', e[1][1]], e];
      }
      return e.map(guardNumeric);
    };
    layer.on('add', () => {
      const gl = layer.getMaplibreMap();
      // 樣式的圖示集缺少部分地標圖示（例如收費站、腳踏車停車場），缺圖時本來就不會畫出來；
      // 補一張透明圖，免得 MapLibre 每次都在主控台警告
      gl.on('styleimagemissing', (e) => {
        if (!gl.hasImage(e.id)) gl.addImage(e.id, { width: 1, height: 1, data: new Uint8Array(4) });
      });
      gl.on('style.load', () => {
        for (const l of gl.getStyle().layers) {
          // 原本的樣式是「英文＋當地文字」雙語標籤，改成只顯示中文。
          // 只改顯示名稱的圖層；道路編號盾牌（顯示 ref，例如「1」「3」）維持原樣
          const tf = l.type === 'symbol' ? gl.getLayoutProperty(l.id, 'text-field') : null;
          if (tf != null && JSON.stringify(tf).includes('name')) {
            gl.setLayoutProperty(l.id, 'text-field', ['coalesce', ['get', 'name:zh-Hant'], ['get', 'name']]);
          }
          if (l.filter) {
            const f = guardNumeric(l.filter);
            if (JSON.stringify(f) !== JSON.stringify(l.filter)) gl.setFilter(l.id, f);
          }
          // 3D 建築的高度欄位可能缺值，缺的當 0
          if (l.type === 'fill-extrusion') {
            for (const k of ['fill-extrusion-height', 'fill-extrusion-base']) {
              const v = gl.getPaintProperty(l.id, k);
              if (Array.isArray(v) && v[0] === 'get') gl.setPaintProperty(l.id, k, ['coalesce', v, 0]);
            }
          }
        }
      });
    });
    return layer;
  }

  const basemaps = {};
  if (hasWebGL) {
    basemaps['簡潔地圖'] = vectorLayer('positron');
    basemaps['詳細地圖'] = vectorLayer('liberty');
  }
  basemaps['國土測繪電子地圖'] = nlsc('EMAP');
  basemaps['衛星影像'] = nlsc('PHOTO2');

  const BASEMAP_KEY = 'basemap';
  let saved = null;
  try { saved = localStorage.getItem(BASEMAP_KEY); } catch { /* 無痕模式等 */ }
  (basemaps[saved] || Object.values(basemaps)[0]).addTo(map);
  L.control.layers(basemaps, null, { position: 'topright' }).addTo(map);
  map.on('baselayerchange', (e) => {
    try { localStorage.setItem(BASEMAP_KEY, e.name); } catch { /* 忽略 */ }
  });

  const layers = {
    zones: L.layerGroup().addTo(map),
    selected: L.layerGroup().addTo(map),
    stations: L.layerGroup().addTo(map),
    me: L.layerGroup().addTo(map),
  };

  const stationIcon = (main) => L.divIcon({
    className: '',
    html: `<div class="station-icon${main ? ' main' : ''}">${ICON.shield}</div>`,
    iconSize: main ? [40, 40] : [28, 28],
    iconAnchor: main ? [20, 20] : [14, 14],
  });

  function stationPopup(s) {
    const p = phone(s.tel);
    const parent = s.parent != null ? STATIONS[s.parent] : null;
    return `<b>${esc(s.name)}</b><br>${parent ? `${esc(parent.name)}<br>` : ''}${esc(s.addr)}` +
      (p ? `<br><a href="${p.href}">${esc(p.shown)}</a>` : '');
  }

  let shownCounty = null;
  async function drawCounty(code) {
    if (shownCounty === code) return;
    shownCounty = code;
    let zones;
    try {
      zones = await getJSON(dataUrl(`z/${code}.json`));
    } catch (e) {
      if (shownCounty === code) shownCounty = null; // 下次再試
      throw e;
    }
    if (shownCounty !== code) return;
    layers.zones.clearLayers();
    layers.stations.clearLayers();
    L.geoJSON(zones, {
      interactive: false,
      style: { color: COLOR.navy, weight: 1.4, opacity: .5, fill: false },
    }).addTo(layers.zones);
    const ids = new Set(zones.features.map((f) => f.properties.s));
    for (const id of ids) {
      const s = STATIONS[id];
      L.marker([s.lat, s.lng], { icon: stationIcon(false), title: s.name })
        .bindPopup(() => stationPopup(s))
        .addTo(layers.stations);
    }
  }

  // 轄區面：要等 z/ 的檔案下載完才畫得出來
  async function drawZone(village, station, point, isCurrent) {
    const zones = await getJSON(dataUrl(`z/${village.properties.c}.json`));
    if (!isCurrent()) return;
    const zone = zones.features.find((f) => f.properties.s === station.id);
    if (!zone) return;
    const zoneLayer = L.geoJSON(zone, {
      interactive: false,
      style: { color: COLOR.blue, weight: 3.5, opacity: .95, fillColor: COLOR.blue, fillOpacity: .16 },
    }).addTo(layers.selected);
    fitTo(point, station, zoneLayer);
  }

  // 村里、派出所和查詢位置：不用再下載東西，查到結果就能馬上畫
  function drawSelection(village, station, point, accuracy, fromGps) {
    layers.selected.clearLayers();
    layers.me.clearLayers();

    L.geoJSON(village, {
      interactive: false,
      style: { color: COLOR.navy, weight: 1.6, dashArray: '5 5', fill: false },
    }).addTo(layers.selected);

    L.marker([station.lat, station.lng], { icon: stationIcon(true), title: station.name, zIndexOffset: 800 })
      .bindPopup(() => stationPopup(station))
      .bindTooltip(station.name, { permanent: true, direction: 'top', offset: [0, -22], className: 'zone-label' })
      .addTo(layers.selected);

    if (fromGps) {
      if (accuracy && accuracy < 2000) {
        L.circle(point, { radius: accuracy, interactive: false, color: COLOR.blue, weight: 1, opacity: .4, fillOpacity: .08 }).addTo(layers.me);
      }
      L.marker(point, { icon: L.divIcon({ className: '', html: '<div class="me-dot"></div>', iconSize: [18, 18], iconAnchor: [9, 9] }), zIndexOffset: 1000, interactive: false }).addTo(layers.me);
    } else {
      L.marker(point, {
        icon: L.divIcon({ className: '', html: `<div class="pin">${ICON.brandPin}</div>`, iconSize: [34, 44], iconAnchor: [17, 43] }),
        zIndexOffset: 1000, interactive: false,
      }).addTo(layers.me);
    }

    fitTo(point, station);
  }

  // 讓使用者位置、派出所、轄區都看得到；手機上要扣掉下方資訊卡
  function fitTo(point, station, zoneLayer) {
    const bounds = L.latLngBounds([point, [station.lat, station.lng]]);
    if (zoneLayer) bounds.extend(zoneLayer.getBounds());
    map.fitBounds(bounds, { ...fitPadding(), maxZoom: 16 });
  }

  function fitPadding() {
    if (window.innerWidth >= 820) return { paddingTopLeft: [420, 40], paddingBottomRight: [40, 40] };
    const sheetH = $('#sheet').getBoundingClientRect().height;
    return { paddingTopLeft: [24, 80], paddingBottomRight: [24, sheetH + 24] };
  }

  // ---------- 資訊卡 ----------

  const DEFAULT_TITLE = document.title;
  let lastResult = null; // 最近一次的查詢結果，分享時用

  const body = $('#sheetBody');
  function setSheet(state) {
    const b = document.body;
    b.classList.toggle('sheet-collapsed', state === 'collapsed');
    b.classList.toggle('sheet-expanded', state === 'expanded');
    $('#sheetHandle').setAttribute('aria-expanded', String(state !== 'collapsed'));
    // 收合時只露出 .peek 的內容，高度依內容量
    b.style.removeProperty('--sheet-h');
    if (state === 'collapsed') {
      const peek = body.querySelector('.peek');
      const handle = $('#sheetHandle').offsetHeight;
      const h = handle + (peek ? peek.getBoundingClientRect().height : 40) + 18;
      b.style.setProperty('--sheet-h', `calc(${Math.ceil(h)}px + var(--safe-b))`);
    }
  }
  $('#sheetHandle').addEventListener('click', () => {
    const c = document.body.classList;
    setSheet(c.contains('sheet-collapsed') ? 'normal' : c.contains('sheet-expanded') ? 'collapsed' : 'expanded');
  });
  // 往上／往下滑把手：展開或收合
  let dragY = null;
  $('#sheetHandle').addEventListener('pointerdown', (e) => { dragY = e.clientY; });
  window.addEventListener('pointercancel', () => { dragY = null; });
  window.addEventListener('pointerup', (e) => {
    if (dragY == null) return;
    const dy = e.clientY - dragY;
    dragY = null;
    if (Math.abs(dy) < 30) return;
    const c = document.body.classList;
    if (dy < 0) setSheet(c.contains('sheet-collapsed') ? 'normal' : 'expanded');
    else setSheet(c.contains('sheet-expanded') ? 'normal' : 'collapsed');
  });

  // 緊急報案：110 電話，以及事發縣市的簡訊報案專線（知道縣市時直接帶入地點）
  function emergency(place) {
    const num = place && SMS[place.county];
    const sms = num
      ? `<div class="sms-report">
          <div class="txt"><b>不方便說話？傳簡訊報案</b>${esc(place.county)}警察局簡訊報案專線 ${fmtMobile(num)}，只收文字簡訊。</div>
          <a class="btn btn-sms" href="${smsHref(num, place.body)}">${ICON.sms}簡訊報案</a>
        </div>`
      : `<p class="sms-hint">不方便說話時，也可以傳簡訊給事發縣市的警察局。<a href="#" data-action="sms-list">各縣市簡訊報案號碼</a></p>`;
    return `
      <div class="emergency">
        <div class="txt"><b>緊急狀況請直接報案</b>不用先確認轄區，110 會轉給負責的單位。</div>
        <a class="btn btn-danger" href="tel:110">${ICON.phone}110</a>
      </div>
      ${sms}`;
  }

  function showIntro() {
    document.title = DEFAULT_TITLE;
    body.innerHTML = `
      <div class="intro peek">
        <h2>這裡歸哪個派出所管？</h2>
      </div>
      <div class="intro">
        <p>按下定位，查出你現在的位置歸哪個派出所、哪個分局管。也可以直接點地圖上任何地方查詢。</p>
      </div>
      <button type="button" class="btn btn-primary btn-block" data-action="locate">${ICON.pin}定位我的位置</button>
      <p class="note">也可以<a href="c/">依縣市查詢派出所</a>，看各村里歸哪個派出所管。</p>
      ${emergency(null)}`;
  }

  function showLoading(text) {
    body.innerHTML = `<div class="state peek" role="status"><div class="spinner"></div>${esc(text)}</div>`;
  }

  // detail 是程式裡寫好的文字（可含 HTML），外部資料要先 esc()
  function showError(title, detail, place = null) {
    document.title = DEFAULT_TITLE;
    body.innerHTML = `
      <div class="error-box peek" role="alert"><b>${esc(title)}</b>${detail}</div>
      <button type="button" class="btn btn-primary btn-block" data-action="locate">${ICON.pin}重新定位</button>
      <p class="note">也可以直接點地圖上的任何地方查詢那裡的轄區。</p>
      ${emergency(place)}`;
  }

  function showResult(village, station, point, { fromGps, accuracy, fromHash, off }) {
    const v = village.properties;
    const parent = station.parent != null ? STATIONS[station.parent] : null;
    const bureau = station.bureau != null ? STATIONS[station.bureau] : null;
    const tel = phone(station.tel);
    const d = distance(point[0], point[1], station.lat, station.lng);
    const near = nearestPost(point[0], point[1]);
    // 近的話用步行路線，遠的話讓 Google 地圖自己選交通方式
    const navUrl = `https://www.google.com/maps/dir/?api=1&destination=${station.lat},${station.lng}${d < 1500 ? '&travelmode=walking' : ''}`;
    const orgLine = [parent && parent.id !== bureau?.id ? parent.name : null, bureau?.name].filter(Boolean).join('・');
    const where = `${v.cn} ${v.t}${v.v ? ` ${v.v}` : ''}`;
    const src = fromGps ? (accuracy ? `定位誤差約 ${fmtDist(accuracy)}` : '目前位置') : fromHash ? '分享連結的位置' : '地圖上選的位置';
    const coords = `${point[0].toFixed(5)}, ${point[1].toFixed(5)}`;
    const smsBody = `報案地點：${v.cn}${v.t}${v.v}附近（緯度、經度 ${coords}）\n狀況：`;
    const twins = sameSite(station);
    const slug = stationSlug(station);
    lastResult = { point, where, station };
    document.title = `${station.name}｜找管區`;

    const warns = [];
    if (fromGps && accuracy > 500) {
      warns.push(`定位誤差約 ${fmtDist(accuracy)}，結果可能不準。可以到戶外或開啟精確位置後再試一次，或直接點地圖上你所在的位置。`);
    }
    if (off > 0) {
      warns.push(`${fromGps ? '你的位置' : '這個位置'}在村里界外約 ${fmtDist(off)}（可能在海邊、河口或港區），改用最近的村里查詢。`);
    }

    let nearHtml = '';
    if (near && near.s.id !== station.id) {
      const np = phone(near.s.tel);
      nearHtml = `
        <div class="nearest">
          <div class="txt"><span>${fromGps ? '離你最近的派出所（不一定是負責你這裡的）' : '離這裡最近的派出所（不一定是負責這裡的）'}</span><b>${esc(near.s.name)}</b><span>${fmtDist(near.d)}・${esc(near.s.addr)}</span></div>
          ${np ? `<a class="call" href="${np.href}" aria-label="撥打${esc(near.s.name)}">${ICON.phone}</a>` : ''}
        </div>`;
    }
    const pt = parent && parent.kind === 'precinct' ? phone(parent.tel) : null;

    body.innerHTML = `
      <div class="peek">
        <div class="place">${ICON.pin}<span>${esc(where)}</span><span class="src">${esc(src)}</span></div>
        <p class="label">負責這裡的單位<span class="badge" title="依村里界與派出所位置推估">推估</span></p>
        <h2 class="station-name">${esc(station.name)}</h2>
      </div>
      <p class="station-sub">${esc(orgLine)}</p>
      ${warns.map((w) => `<p class="warn">${esc(w)}</p>`).join('')}
      <div class="actions">
        ${tel ? `<a class="btn btn-primary" href="${tel.href}">${ICON.phone}撥打電話</a>` : ''}
        <a class="btn btn-secondary" href="${navUrl}" target="_blank" rel="noopener">${ICON.nav}導航前往</a>
      </div>
      <ul class="facts">
        ${tel ? `<li><span class="k">電話</span><span class="v"><a href="${tel.href}">${esc(tel.shown)}</a></span></li>` : ''}
        <li><span class="k">地址</span><span class="v">${esc(station.addr)}</span></li>
        <li><span class="k">距離</span><span class="v">直線約 ${fmtDist(d)}</span></li>
        ${parent && parent.kind === 'precinct' ? `<li><span class="k">分局</span><span class="v">${esc(parent.name)}${pt ? `・<a href="${pt.href}">${esc(pt.shown)}</a>` : ''}</span></li>` : ''}
        ${twins.length ? `<li><span class="k">同址</span><span class="v">${esc(twins.map((x) => x.name).join('、'))}和${esc(station.name)}登記在同一個地址，這裡無法分辨各自的轄區。</span></li>` : ''}
      </ul>
      <div class="share-row">
        <button type="button" class="btn btn-ghost" data-action="share">${ICON.share}分享這個查詢結果</button>
      </div>
      ${slug ? `<p class="note"><a href="s/${slug}/">${esc(station.name)}負責的所有村里與聯絡資料</a></p>` : ''}
      ${nearHtml}
      ${emergency({ county: v.cn, body: smsBody })}
      <p class="note">藍色區域是推估的轄區範圍，虛線是${fromGps ? '你' : '這個位置'}所在的村里。轄區依村里界與派出所位置推估，可能和實際不同，正式轄區以各縣市警察局公告為準。<a href="#" data-action="about">怎麼算的？</a></p>`;
  }

  function openAbout(section) {
    const dlg = $('#about');
    if (!dlg.open) dlg.showModal();
    if (section) dlg.querySelector(section)?.scrollIntoView({ block: 'start' });
  }

  body.addEventListener('click', (e) => {
    const a = e.target.closest('[data-action]');
    if (!a) return;
    e.preventDefault();
    if (a.dataset.action === 'locate') locate();
    if (a.dataset.action === 'about') openAbout();
    if (a.dataset.action === 'sms-list') openAbout('#smsTitle');
    if (a.dataset.action === 'share') share();
  });
  $('#infoBtn').addEventListener('click', () => openAbout());
  // 點對話框外面的暗色區域也能關閉（點在對話框本身的空白處、或用鍵盤操作時不關）
  $('#about').addEventListener('click', (e) => {
    const dlg = e.currentTarget;
    if (e.target !== dlg || (e.clientX === 0 && e.clientY === 0)) return;
    const r = dlg.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dlg.close();
  });

  // 關於對話框裡的各縣市簡訊報案號碼
  $('#smsList').innerHTML = Object.entries(SMS)
    .map(([county, num]) => `<li><span>${esc(county)}</span><a href="${smsHref(num)}">${fmtMobile(num)}</a></li>`)
    .join('');

  // ---------- 分享 ----------

  let toastTimer = 0;
  function toast(text) {
    const t = $('#toast');
    t.textContent = text;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2400);
  }

  // 分享連結：網址後面加上「#緯度,經度」，打開就會查同一個位置
  const pointHash = ([lat, lng]) => `#${lat.toFixed(5)},${lng.toFixed(5)}`;
  function parseHash(hash) {
    const m = /^#(-?\d{1,2}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)$/.exec(hash);
    if (!m) return null;
    const lat = +m[1], lng = +m[2];
    return lat > 20 && lat < 27.5 && lng > 116 && lng < 123 ? [lat, lng] : null;
  }

  async function share() {
    if (!lastResult) return;
    const { point, where, station } = lastResult;
    const url = (NATIVE ? SITE : location.href.split('#')[0]) + pointHash(point);
    const text = `${where}：由「${station.name}」負責（推估）`;
    if (NATIVE) {
      try { await CAP.nativePromise('Share', 'share', { title: '找管區', text, url, dialogTitle: '分享查詢結果' }); return; } catch (e) {
        if (/cancel/i.test(e?.message || '')) return;
      }
    } else if (navigator.share) {
      try { await navigator.share({ title: '找管區', text, url }); return; } catch (e) {
        if (e.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(`${text}\n${url}`);
      toast('已複製連結');
    } catch {
      window.prompt('複製這個連結：', url);
    }
  }

  // ---------- 查詢 ----------

  // 查詢點不在任何村里內時，往外找最近村里的距離上限（公尺）
  const NEAR_CLICK = 500, NEAR_GPS_MAX = 2000;

  let queryId = 0;
  async function query(lat, lng, { fromGps = false, accuracy = null, fromHash = false } = {}) {
    const id = ++queryId;
    // 網址上的座標只代表打開的那個分享連結，改查別的地方就拿掉，免得重新整理又跳回去
    if (!fromHash && location.hash) history.replaceState(null, '', location.pathname + location.search);
    showLoading('查詢轄區中…');
    setSheet('normal');
    try {
      const near = fromGps ? Math.min(Math.max(NEAR_CLICK, accuracy || 0), NEAR_GPS_MAX) : NEAR_CLICK;
      const found = await lookup(lat, lng, near);
      if (id !== queryId) return;
      if (!found) {
        layers.selected.clearLayers();
        layers.me.clearLayers();
        lastResult = null;
        showError('這個位置不在臺灣的村里範圍內', fromGps
          ? '目前只支援臺灣、澎湖、金門、馬祖。如果你人在臺灣，可能是定位不準，請到戶外或開啟精確位置後再試一次。'
          : '目前只支援臺灣、澎湖、金門、馬祖。請點陸地上的位置。');
        return;
      }
      const { village, off } = found;
      const station = stationFor(village, lat, lng);
      showResult(village, station, [lat, lng], { fromGps, accuracy, fromHash, off });
      drawSelection(village, station, [lat, lng], accuracy, fromGps);
      // 答案已經顯示了，轄區面下載失敗只影響地圖，不要蓋掉查詢結果
      try {
        await drawCounty(village.properties.c);
        await drawZone(village, station, [lat, lng], () => id === queryId);
      } catch (err) {
        console.warn('轄區範圍載入失敗', err);
        if (id === queryId) toast('地圖上的轄區範圍載入失敗，查詢結果不受影響');
      }
    } catch (err) {
      console.error(err);
      if (id === queryId) showError('資料載入失敗', '請檢查網路連線後再試一次。');
    }
  }

  const locateBtn = $('#locateBtn');
  let locating = false;
  function locate() {
    if (!('geolocation' in navigator)) {
      showError('這個瀏覽器不支援定位', '請改用點選地圖的方式查詢。');
      return;
    }
    if (!window.isSecureContext) {
      showError('需要 HTTPS 才能定位', '瀏覽器只允許在 https 網址或 localhost 上取得位置。請點地圖查詢。');
      return;
    }
    if (locating) return; // 已經在定位了，不重複要求
    locating = true;
    const startedAt = queryId; // 定位期間使用者如果點了地圖，定位結果就不要蓋掉那次查詢
    const done = () => {
      locating = false;
      locateBtn.classList.remove('busy');
      locateBtn.removeAttribute('aria-busy');
    };
    locateBtn.classList.add('busy');
    locateBtn.setAttribute('aria-busy', 'true');
    showLoading('正在取得你的位置…');
    setSheet('normal');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        done();
        if (queryId !== startedAt) return;
        const { latitude, longitude, accuracy } = pos.coords;
        query(latitude, longitude, { fromGps: true, accuracy });
      },
      (err) => {
        done();
        if (queryId !== startedAt) return;
        const msg = {
          1: ['沒有定位權限', NATIVE
            ? '請到手機的「設定 → 應用程式 → 找管區 → 權限 → 位置」允許使用位置，再按一次定位。'
            : '請到瀏覽器或手機設定裡允許這個網頁使用位置，再按一次定位。iPhone：設定 → 隱私權與安全性 → 定位服務 → Safari 網站。'],
          2: ['目前無法取得位置', '請確認手機的定位服務有開啟，或到收訊較好的地方再試一次。'],
          3: ['定位逾時', '花太久時間還沒取得位置，請再試一次。'],
        }[err.code] || ['定位失敗', esc(err.message)];
        showError(msg[0], msg[1]);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 },
    );
  }

  locateBtn.addEventListener('click', locate);
  map.on('click', (e) => query(e.latlng.lat, e.latlng.lng));

  showIntro();
  ready().catch(() => showError('資料載入失敗', '請檢查網路連線後再試一次，或重新整理頁面。'));

  // 打開分享連結：查連結裡的位置；否則已經允許過定位的話，開啟頁面就直接定位
  const shared = parseHash(location.hash);
  if (shared) {
    query(shared[0], shared[1], { fromHash: true });
  } else if (navigator.permissions?.query) {
    navigator.permissions.query({ name: 'geolocation' }).then((p) => {
      if (p.state === 'granted') locate();
    }).catch(() => {});
  }
  window.addEventListener('hashchange', () => {
    const p = parseHash(location.hash);
    if (p) query(p[0], p[1], { fromHash: true });
  });

  // ---------- Android App ----------

  // 新版 APK 發布在 GitHub Releases（網頁版「關於」裡的下載連結寫在 index.html）
  const REPO = 'ivantw829/guanqu';

  if (NATIVE) {
    // 文字頁（c/ t/ s/）和介紹頁（about/）沒有打包進 App：改開正式網站（Capacitor 會交給瀏覽器開）
    document.addEventListener('click', (e) => {
      const a = e.target.closest('a[href]');
      if (!a) return;
      const u = new URL(a.getAttribute('href'), location.href);
      if (u.origin === location.origin && /^\/(c|t|s|about)\//.test(u.pathname)) a.href = SITE + u.pathname.slice(1) + u.search;
    }, true);

    // 返回鍵：先關掉開著的對話框，沒有的話才離開 App
    CAP.addListener('App', 'backButton', () => {
      const dlg = [...document.querySelectorAll('dialog[open]')].pop(); // 最上層的對話框
      if (dlg) dlg.close();
      else CAP.nativePromise('App', 'exitApp').catch(() => {});
    });

    initAppUpdate();
  }

  // 版本號 x.y.z 比大小，a 比 b 新回傳 true
  function newer(a, b) {
    const pa = a.split('.').map(Number), pb = b.split('.').map(Number);
    for (let i = 0; i < 3; i++) {
      if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0);
    }
    return false;
  }

  // 每次開啟 App 時向 GitHub 查最新的 Release，有新版就跳出更新提示。
  // 查不到（沒網路、GitHub 限流）就算了，不影響使用
  async function initAppUpdate() {
    let current = '';
    try { current = (await CAP.nativePromise('App', 'getInfo')).version; } catch { return; }
    const info = $('#appInfo');
    const setInfo = (html) => { if (info) info.innerHTML = `目前版本 ${esc(current)}。${html}`; };
    setInfo(`<a href="#" data-action="check-update">檢查更新</a>`);
    info?.addEventListener('click', (e) => {
      if (!e.target.closest('[data-action="check-update"]')) return;
      e.preventDefault();
      checkUpdate(true);
    });

    async function checkUpdate(manual) {
      if (manual) setInfo('檢查中…');
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 10000);
      try {
        // 不要加 cache: 'no-store'：瀏覽器會多送 Cache-Control 標頭，GitHub 的 CORS 不允許，請求會失敗
        const r = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { signal: ctrl.signal });
        // 404：還沒有發布過任何 Release，當作已是最新版
        if (r.status === 404) { setInfo(manual ? '已經是最新版本。<a href="#" data-action="check-update">再檢查一次</a>' : '<a href="#" data-action="check-update">檢查更新</a>'); return; }
        if (!r.ok) throw new Error(`GitHub ${r.status}`);
        const rel = await r.json();
        const latest = String(rel.tag_name || '').replace(/^v/, '');
        const apk = (rel.assets || []).find((a) => /\.apk$/i.test(a.name));
        const url = apk?.browser_download_url || '';
        if (!/^\d+\.\d+\.\d+$/.test(latest) || !url.startsWith('https://github.com/')) throw new Error('Release 格式不對');
        if (newer(latest, current)) {
          setInfo(`有新版本 ${esc(latest)}：<a href="${esc(url)}">下載更新</a>`);
          showUpdate(latest, url, rel.body || '');
        } else {
          setInfo(manual ? '已經是最新版本。<a href="#" data-action="check-update">再檢查一次</a>' : '<a href="#" data-action="check-update">檢查更新</a>');
        }
      } catch (err) {
        console.warn('檢查更新失敗', err);
        setInfo(`${manual ? '檢查更新失敗，請確認網路連線。' : ''}<a href="#" data-action="check-update">${manual ? '再試一次' : '檢查更新'}</a>`);
      } finally {
        clearTimeout(timer);
      }
    }

    function showUpdate(latest, url, notes) {
      let dlg = $('#update');
      if (!dlg) {
        dlg = document.createElement('dialog');
        dlg.id = 'update';
        dlg.setAttribute('aria-labelledby', 'updateTitle');
        document.body.append(dlg);
      }
      // 版本說明只取前幾行純文字，太長的截掉
      const lines = notes.replace(/\r/g, '').split('\n').filter((l) => !/^\s*#|Full Changelog/.test(l))
        .map((l) => l.replace(/^[>*\-\s]+/, '').replace(/\*\*/g, '').replace(/ by @\S+( in \S+)?$/, '').trim()).filter(Boolean);
      const shown = lines.slice(0, 8);
      dlg.innerHTML = `
        <h2 id="updateTitle">有新版本</h2>
        <p>找管區 ${esc(latest)} 已經推出（目前是 ${esc(current)}）。</p>
        ${shown.length ? `<ul>${shown.map((l) => `<li>${esc(l)}</li>`).join('')}${lines.length > shown.length ? '<li>…</li>' : ''}</ul>` : ''}
        <p class="muted">按「下載更新」會用瀏覽器下載安裝檔，下載完點開就能安裝，會直接覆蓋目前的版本。第一次安裝可能要允許瀏覽器「安裝不明的應用程式」。</p>
        <a class="btn btn-primary btn-block update-btn" href="${esc(url)}">下載更新</a>
        <form method="dialog"><button class="btn btn-ghost btn-block">稍後再說</button></form>`;
      dlg.querySelector('a.btn').addEventListener('click', () => setTimeout(() => dlg.close(), 300));
      if (!dlg.open) dlg.showModal();
    }

    checkUpdate(false);
  }

  // 離線快取：第二次打開更快，沒網路時也能查已經看過的縣市。
  // App 的檔案本來就在手機裡，不需要（Android WebView 也不一定支援）
  if (!NATIVE && 'serviceWorker' in navigator && window.isSecureContext) {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }
})();
