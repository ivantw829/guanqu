'use strict';

(() => {
  // ---------- 小工具 ----------

  const $ = (sel) => document.querySelector(sel);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const COLOR = { navy: '#0d2554', blue: '#1e4fd6' };

  const ICON = {
    // 和 logo 同款的定位針：黃色針身、針頭是方形的「口」
    brandPin: '<svg viewBox="0 0 24 31" aria-hidden="true"><path d="M12 30S1.2 20.8 1.2 12a10.8 10.8 0 0 1 21.6 0C22.8 20.8 12 30 12 30Z" fill="#fbbf24" stroke="#0d2554" stroke-width="1.6"/><rect x="8" y="8" width="8" height="8" rx="1.6" fill="#0d2554"/></svg>',
    share: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5v11M7.5 7.5 12 3l4.5 4.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M6 11H5v9.5h14V11h-1" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    pin: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22s7-6.3 7-12a7 7 0 1 0-14 0c0 5.7 7 12 7 12Z" fill="currentColor"/><circle cx="12" cy="10" r="2.6" fill="#fff"/></svg>',
    phone: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.6 3.5h2.6l1.4 4.2-2 1.4a11.5 11.5 0 0 0 6.3 6.3l1.4-2 4.2 1.4v2.6a2 2 0 0 1-2.2 2A16.6 16.6 0 0 1 4.6 5.7a2 2 0 0 1 2-2.2Z" fill="currentColor"/></svg>',
    nav: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 3.5 3.5 10.7l7 2.8 2.8 7Z" fill="currentColor"/></svg>',
    shield: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5 4 5.6v5.6c0 5 3.4 9 8 10.3 4.6-1.3 8-5.3 8-10.3V5.6Z" fill="currentColor"/><path d="m12 7.4 1.3 2.7 3 .4-2.2 2.1.5 3-2.6-1.4-2.6 1.4.5-3-2.2-2.1 3-.4Z" fill="#fff"/></svg>',
  };

  // 兩點距離（公尺），haversine
  function distance(lat1, lng1, lat2, lng2) {
    const R = 6371000, r = Math.PI / 180;
    const a = Math.sin(((lat2 - lat1) * r) / 2) ** 2 +
      Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(((lng2 - lng1) * r) / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(a));
  }
  const fmtDist = (m) => (m < 1000 ? `${Math.round(m / 10) * 10} 公尺` : `${(m / 1000).toFixed(m < 10000 ? 1 : 0)} 公里`);

  // 「02 25519321」→ 顯示「(02) 2551-9321」，撥號用「0225519321」
  function phone(raw) {
    const digits = String(raw || '').replace(/[^\d#]/g, '');
    const parts = String(raw || '').trim().split(/\s+/);
    if (!digits) return null;
    let shown = raw;
    if (parts.length === 2 && /^0\d+$/.test(parts[0])) {
      const n = parts[1].replace(/\D/g, '');
      const local = n.length === 8 ? `${n.slice(0, 4)}-${n.slice(4)}` : n.length === 7 ? `${n.slice(0, 3)}-${n.slice(3)}` : n;
      shown = `(${parts[0]}) ${local}`;
    }
    return { shown, href: `tel:${digits.split('#')[0]}` };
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
  function getJSON(url) {
    if (!cache.has(url)) {
      cache.set(url, fetch(url).then((r) => {
        if (!r.ok) throw new Error(`${url} ${r.status}`);
        return r.json();
      }).catch((e) => { cache.delete(url); throw e; }));
    }
    return cache.get(url);
  }

  // 資料檔網址帶上整理日期當版本號：資料更新後不會拿到舊快取，各檔的派出所編號也一定對得上
  let INDEX = null, STATIONS = null;
  const dataUrl = (file) => `data/${file}?v=${encodeURIComponent(INDEX.built)}`;
  const ready = getJSON('data/index.json').then(async (i) => {
    INDEX = i;
    const s = await getJSON(dataUrl('stations.json'));
    STATIONS = s.map((st, id) => ({ ...st, id }));
    $('#dataDate').textContent = `資料整理日期：${i.built}`;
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

  // 找出點所在的村里
  async function lookup(lat, lng) {
    await ready;
    // 範圍小的縣市先查：臺北市整個在新北市的範圍框裡，先查臺北市就不用多下載新北市的資料
    const candidates = INDEX.counties
      .filter(({ bbox: [x0, y0, x1, y1] }) => lng >= x0 && lng <= x1 && lat >= y0 && lat <= y1)
      .sort((a, b) => bboxArea(a.bbox) - bboxArea(b.bbox));
    for (const c of candidates) {
      const fc = await villagesOf(c.code);
      const f = fc.features.find((v) => {
        const [x0, y0, x1, y1] = v._bbox;
        return lng >= x0 && lng <= x1 && lat >= y0 && lat <= y1 && inGeom(lng, lat, v.geometry);
      });
      if (f) return f;
    }
    return null;
  }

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
    // 原本的樣式是「英文＋當地文字」雙語標籤，改成只顯示中文
    layer.on('add', () => {
      const gl = layer.getMaplibreMap();
      gl.on('style.load', () => {
        for (const l of gl.getStyle().layers) {
          if (l.type === 'symbol' && gl.getLayoutProperty(l.id, 'text-field') != null) {
            gl.setLayoutProperty(l.id, 'text-field', ['coalesce', ['get', 'name:zh-Hant'], ['get', 'name']]);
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

  async function drawSelection(village, station, point, accuracy, fromGps) {
    layers.selected.clearLayers();
    layers.me.clearLayers();

    const zones = await getJSON(dataUrl(`z/${village.properties.c}.json`));
    const zone = zones.features.find((f) => f.properties.s === station.id);
    let zoneLayer = null;
    if (zone) {
      zoneLayer = L.geoJSON(zone, {
        interactive: false,
        style: { color: COLOR.blue, weight: 3.5, opacity: .95, fillColor: COLOR.blue, fillOpacity: .16 },
      }).addTo(layers.selected);
    }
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

    // 讓使用者位置、派出所、轄區都看得到；手機上要扣掉下方資訊卡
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
  window.addEventListener('pointerup', (e) => {
    if (dragY == null) return;
    const dy = e.clientY - dragY;
    dragY = null;
    if (Math.abs(dy) < 30) return;
    const c = document.body.classList;
    if (dy < 0) setSheet(c.contains('sheet-collapsed') ? 'normal' : 'expanded');
    else setSheet(c.contains('sheet-expanded') ? 'normal' : 'collapsed');
  });

  const EMERGENCY = `
    <div class="emergency">
      <div class="txt"><b>緊急狀況請直接報案</b>不用先確認轄區，110 會轉給負責的單位。</div>
      <a class="btn btn-danger" href="tel:110">${ICON.phone}110</a>
    </div>`;

  function showIntro() {
    body.innerHTML = `
      <div class="intro peek">
        <h2>這裡歸哪個派出所管？</h2>
      </div>
      <div class="intro">
        <p>按下定位，查出你現在的位置歸哪個派出所、哪個分局管。也可以直接點地圖上任何地方查詢。</p>
      </div>
      <button type="button" class="btn btn-primary btn-block" data-action="locate">${ICON.pin}定位我的位置</button>
      ${EMERGENCY}`;
  }

  function showLoading(text) {
    body.innerHTML = `<div class="state peek"><div class="spinner"></div>${esc(text)}</div>`;
  }

  function showError(title, detail) {
    body.innerHTML = `
      <div class="error-box peek"><b>${esc(title)}</b>${detail}</div>
      <button type="button" class="btn btn-primary btn-block" data-action="locate">${ICON.pin}重新定位</button>
      <p class="note">也可以直接點地圖上的任何地方查詢那裡的轄區。</p>
      ${EMERGENCY}`;
  }

  function showResult(village, station, point, { fromGps, accuracy, fromHash }) {
    const v = village.properties;
    const parent = station.parent != null ? STATIONS[station.parent] : null;
    const bureau = station.bureau != null ? STATIONS[station.bureau] : null;
    const tel = phone(station.tel);
    const d = distance(point[0], point[1], station.lat, station.lng);
    const near = nearestPost(point[0], point[1]);
    const navUrl = `https://www.google.com/maps/dir/?api=1&destination=${station.lat},${station.lng}&travelmode=walking`;
    const orgLine = [parent && parent.id !== bureau?.id ? parent.name : null, bureau?.name].filter(Boolean).join('・');
    const where = `${v.cn} ${v.t}${v.v ? ` ${v.v}` : ''}`;
    const src = fromGps ? (accuracy ? `定位誤差約 ${fmtDist(accuracy)}` : '目前位置') : fromHash ? '分享連結的位置' : '地圖上選的位置';
    lastResult = { point, where, station };
    document.title = `${station.name}｜找管區`;

    let nearHtml = '';
    if (near && near.s.id !== station.id) {
      const np = phone(near.s.tel);
      nearHtml = `
        <div class="nearest">
          <div class="txt"><span>${fromGps ? '離你最近的派出所（不一定是負責你這裡的）' : '離這裡最近的派出所（不一定是負責這裡的）'}</span><b>${esc(near.s.name)}</b><span>${fmtDist(near.d)}・${esc(near.s.addr)}</span></div>
          ${np ? `<a class="call" href="${np.href}" aria-label="撥打${esc(near.s.name)}">${ICON.phone}</a>` : ''}
        </div>`;
    }

    body.innerHTML = `
      <div class="peek">
        <div class="place">${ICON.pin}<span>${esc(where)}</span><span class="src">${esc(src)}</span></div>
        <p class="label">負責這裡的單位<span class="badge" title="依村里界與派出所位置推估">推估</span></p>
        <h2 class="station-name">${esc(station.name)}</h2>
      </div>
      <p class="station-sub">${esc(orgLine)}</p>
      <div class="actions">
        ${tel ? `<a class="btn btn-primary" href="${tel.href}">${ICON.phone}撥打電話</a>` : ''}
        <a class="btn btn-secondary" href="${navUrl}" target="_blank" rel="noopener">${ICON.nav}導航前往</a>
      </div>
      <ul class="facts">
        ${tel ? `<li><span class="k">電話</span><span class="v"><a href="${tel.href}">${esc(tel.shown)}</a></span></li>` : ''}
        <li><span class="k">地址</span><span class="v">${esc(station.addr)}</span></li>
        <li><span class="k">距離</span><span class="v">直線約 ${fmtDist(d)}</span></li>
        ${parent && parent.kind === 'precinct' ? `<li><span class="k">分局</span><span class="v">${esc(parent.name)}${phone(parent.tel) ? `・<a href="${phone(parent.tel).href}">${esc(phone(parent.tel).shown)}</a>` : ''}</span></li>` : ''}
      </ul>
      <div class="share-row">
        <button type="button" class="btn btn-ghost" data-action="share">${ICON.share}分享這個查詢結果</button>
      </div>
      ${nearHtml}
      ${EMERGENCY}
      <p class="note">藍色區域是推估的轄區範圍，虛線是${fromGps ? '你' : '這個位置'}所在的村里。轄區依村里界與派出所位置推估，可能和實際不同，正式轄區以各縣市警察局公告為準。<a href="#" data-action="about">怎麼算的？</a></p>`;
  }

  body.addEventListener('click', (e) => {
    const a = e.target.closest('[data-action]');
    if (!a) return;
    e.preventDefault();
    if (a.dataset.action === 'locate') locate();
    if (a.dataset.action === 'about') $('#about').showModal();
    if (a.dataset.action === 'share') share();
  });
  $('#infoBtn').addEventListener('click', () => $('#about').showModal());
  // 點對話框外面的暗色區域也能關閉
  $('#about').addEventListener('click', (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) e.currentTarget.close();
  });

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
    const url = location.href.split('#')[0] + pointHash(point);
    const text = `${where}：由「${station.name}」負責（推估）`;
    if (navigator.share) {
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

  let queryId = 0;
  async function query(lat, lng, { fromGps = false, accuracy = null, fromHash = false } = {}) {
    const id = ++queryId;
    // 網址上的座標只代表打開的那個分享連結，改查別的地方就拿掉，免得重新整理又跳回去
    if (!fromHash && location.hash) history.replaceState(null, '', location.pathname + location.search);
    showLoading('查詢轄區中…');
    setSheet('normal');
    try {
      const village = await lookup(lat, lng);
      if (id !== queryId) return;
      if (!village) {
        layers.selected.clearLayers();
        layers.me.clearLayers();
        showError('這個位置不在臺灣的村里範圍內', fromGps
          ? '目前只支援臺灣、澎湖、金門、馬祖。如果你人在臺灣，可能是定位不準，請到戶外或開啟精確位置後再試一次。'
          : '目前只支援臺灣、澎湖、金門、馬祖。請點陸地上的位置。');
        return;
      }
      const station = STATIONS[village.properties.s];
      await drawCounty(village.properties.c);
      if (id !== queryId) return;
      showResult(village, station, [lat, lng], { fromGps, accuracy, fromHash });
      await drawSelection(village, station, [lat, lng], accuracy, fromGps);
    } catch (err) {
      console.error(err);
      if (id === queryId) showError('資料載入失敗', '請檢查網路連線後再試一次。');
    }
  }

  const locateBtn = $('#locateBtn');
  function locate() {
    if (!('geolocation' in navigator)) {
      showError('這個瀏覽器不支援定位', '請改用點選地圖的方式查詢。');
      return;
    }
    if (!window.isSecureContext) {
      showError('需要 HTTPS 才能定位', '瀏覽器只允許在 https 網址或 localhost 上取得位置。請點地圖查詢。');
      return;
    }
    locateBtn.classList.add('busy');
    locateBtn.setAttribute('aria-busy', 'true');
    showLoading('正在取得你的位置…');
    setSheet('normal');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        locateBtn.classList.remove('busy');
        locateBtn.removeAttribute('aria-busy');
        const { latitude, longitude, accuracy } = pos.coords;
        query(latitude, longitude, { fromGps: true, accuracy });
      },
      (err) => {
        locateBtn.classList.remove('busy');
        locateBtn.removeAttribute('aria-busy');
        const msg = {
          1: ['沒有定位權限', '請到瀏覽器或手機設定裡允許這個網頁使用位置，再按一次定位。iPhone：設定 → 隱私權與安全性 → 定位服務 → Safari 網站。'],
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
  ready.catch(() => showError('資料載入失敗', '請檢查網路連線後重新整理頁面。'));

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

  // 離線快取：第二次打開更快，沒網路時也能查已經看過的縣市
  if ('serviceWorker' in navigator && window.isSecureContext) {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }
})();
