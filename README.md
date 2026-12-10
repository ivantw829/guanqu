# 找管區

> 這裡歸哪個派出所管？

**網址：https://cop.asdtw.org/**

手機優先的網頁：定位使用者現在的位置，查出這裡歸哪個派出所（分駐所）、哪個分局管，並在地圖上畫出轄區範圍。也可以直接點地圖上任何地方查詢。

- 純靜態網站，沒有後端，位置只在瀏覽器裡計算，不會上傳。
- 可以分享查詢結果：分享連結是網址後面加上 `#緯度,經度`，打開就會查同一個位置（只有按「分享」時才會產生）。
- 可加到手機主畫面當 App 用；有離線快取，第二次打開更快，沒網路時也能查看過的縣市（底圖除外）。
- 支援臺灣本島、澎湖、金門、馬祖。
- 預設底圖是 [OpenFreeMap](https://openfreemap.org/) 的 Positron 向量地圖（標籤改成只顯示中文），可切換成 Liberty、國土測繪中心電子地圖或衛星影像；裝置不支援 WebGL 時自動改用國土測繪中心電子地圖。

## 轄區怎麼算的

目前沒有全國統一的「派出所轄區界線」開放資料，所以轄區是**推估**的：

1. 派出所座標落在哪個村里，那個村里就歸它。
2. 其他村里歸「同一鄉鎮市區內，離村里中心最近的派出所」。
3. 鄉鎮市區內沒有派出所時，改找同縣市最近的。

網頁上會標示「推估」，並提醒正式轄區以各縣市警察局公告為準。之後若取得某些縣市官方的「派出所轄區 vs 村里」對照表，可以在 `scripts/build-data.mjs` 第 3 步覆蓋推估結果。

## Logo

「區」字的外框「匚」裡放一根黃色定位針，針頭的洞是方形的「口」，呼應「區」裡面的「品」，意思是「你在這個管區裡」。品牌色是深藍 `#0d2554`、藍 `#1e4fd6`、黃 `#fbbf24`。原始檔在 `scripts/brand/`，改完執行 `npm run brand` 重新產生各尺寸圖示與分享預覽圖。

## 資料來源

| 資料 | 來源 |
| --- | --- |
| 派出所位置、電話、上級分局 | 內政部警政署〈各縣(市)警察(分)局暨所屬分駐(派出)所地址資料〉，[data.gov.tw #5958](https://data.gov.tw/dataset/5958)（TWD97 TM2 座標） |
| 村里界 | 內政部國土測繪中心〈村里界圖(TWD97經緯度)〉，[data.gov.tw #7438](https://data.gov.tw/dataset/7438) |
| 底圖 | OpenFreeMap（OpenMapTiles／OpenStreetMap 資料）、國土測繪中心通用版電子地圖與正射影像 WMTS |

## 開發

```bash
npm install
npm run fetch-data     # 下載原始資料到 raw/（不進 git）
npm run build-data     # 產生 public/data/（約 10 MB，依縣市切檔，前端只載入需要的縣市）
npm run serve          # http://localhost:8730/
npm run check          # 檢查 JS 語法
npm run brand          # 重新產生圖示與分享預覽圖（需要 macOS 的 Google Chrome）
```

- `public/` 就是整個網站。推到 `main` 後，GitHub Actions（`.github/workflows/pages.yml`）會自動部署到 GitHub Pages。**定位功能需要 HTTPS**（localhost 除外）。
- Leaflet、MapLibre GL 與 maplibre-gl-leaflet 放在 `public/vendor/`（`npm run vendor` 從 node_modules 複製），不依賴外部 CDN。

### 檔案

```
public/
  index.html  style.css  app.js     網頁本體
  sw.js                             離線快取（service worker）
  data/index.json                   各縣市範圍
  data/stations.json                全部警察單位
  data/v/<縣市代碼>.json             村里面＋推估的負責派出所
  data/z/<縣市代碼>.json             依派出所合併後的轄區面
scripts/
  brand/                            logo 原始檔與 build.sh（產生 favicon、主畫面圖示、og-image.jpg）
  fetch-data.sh                     下載原始資料
  build-data.mjs                    座標轉換、村里歸屬推估、簡化與切檔（用 mapshaper、proj4）
```

## 授權

程式碼以 [MIT 授權](LICENSE)釋出。`public/data/` 裡的派出所與村里資料轉製自政府開放資料，依[政府資料開放授權條款](https://data.gov.tw/license)使用；底圖資料各依其來源的授權條款（OpenStreetMap 為 ODbL）。
