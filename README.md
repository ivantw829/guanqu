# 找管區

> 這裡歸哪個派出所管？

**網址：https://cop.asdtw.org/**

手機優先的網頁：定位使用者現在的位置，查出這裡歸哪個派出所（分駐所）、哪個分局管，並在地圖上畫出轄區範圍。也可以直接點地圖上任何地方查詢。

<p>
  <img src="docs/screenshots/mobile-taipei.png" alt="手機畫面：臺北市中正區建國里由介壽路派出所負責" width="260">
  <img src="docs/screenshots/desktop-kaohsiung.png" alt="桌機畫面：高雄市前金區長生里由自強路派出所負責" width="520">
</p>

- 純靜態網站，沒有後端，位置只在瀏覽器裡計算，不會上傳。（底圖圖磚是向 OpenFreeMap 或國土測繪中心下載的，這些服務會知道正在看的地圖區域。）
- 緊急報案：每個查詢結果都有 110 按鈕，以及**查詢地點所在縣市**的簡訊報案專線（預先填好地點，給聽語障人士或不方便出聲的人使用）；「關於」裡列出全部 22 個縣市的號碼和警政署「110視訊報案」App。
- 可以分享查詢結果：分享連結是網址後面加上 `#緯度,經度`，打開就會查同一個位置（只有按「分享」時才會產生）。
- 點在海邊、河口、港區等村里界外的地方（點地圖 500 公尺內；定位則依誤差放寬到最多 2 公里），會改用最近的村里查詢並註明。定位誤差超過 500 公尺時會提醒結果可能不準。
- 可加到手機主畫面當 App 用；有離線快取，第二次打開更快，沒網路時也能查看過的縣市（底圖除外）。
- 支援臺灣本島、澎湖、金門、馬祖。
- 預設底圖是 [OpenFreeMap](https://openfreemap.org/) 的 Positron 向量地圖（標籤改成只顯示中文），可切換成 Liberty、國土測繪中心電子地圖或衛星影像；裝置不支援 WebGL 時自動改用國土測繪中心電子地圖。

## 轄區怎麼算的

目前沒有全國統一的「派出所轄區界線」開放資料，所以轄區是**推估**的：

1. 派出所座標落在哪個村里，那個村里就歸它。
2. 同一個村里裡有兩個以上的所（多半是山區的大村里，例如梨山里有德基、梨山、松茂三個所）時，依「離哪個所近」把村里切開（Voronoi）。
3. 其他村里歸「同一鄉鎮市區內，離村里中心最近的派出所」。
4. 鄉鎮市區內沒有派出所時，改找同縣市最近的。

網頁上會標示「推估」，並提醒正式轄區以各縣市警察局公告為準。之後若取得某些縣市官方的「派出所轄區 vs 村里」對照表，可以在 `scripts/build-data.mjs` 第 3 步覆蓋推估結果。

原始資料的已知問題與處理方式（`npm run build-data` 會列出）：

- **座標錯誤**：豐丘派出所的 X、Y 填成同一個數字，改用地址裡的村里（信義鄉明德村）定位。座標不在任何村里內的所（烏坵駐在所），依地址歸到對應村里。
- **同址的所**：有 10 組派出所登記在完全相同的地址與座標（例如雲林四湖的飛沙、林厝、三條崙），多半是合署辦公，位置上分不出轄區，只有第一個會分到轄區；網頁上會註明「同址」。
- **飛地**：村里界圖另外附了瑪家鄉三和村（`Village_Sanhe.shp`），它和長治鄉、鹽埔鄉的村里重疊，建置時會先從主檔挖掉這塊。

## Logo

「區」字的外框「匚」裡放一根定位針，針頭的洞是方形的「口」，呼應「區」裡面的「品」，意思是「你在這個管區裡」。品牌色是深灰 `#3a3a3c` 和米白 `#fdf6ec`。原始檔在 `scripts/brand/`，改完執行 `npm run brand` 重新產生各尺寸圖示與分享預覽圖。分享預覽圖裡的手機畫面是 `scripts/brand/app-screenshot.png`，用 `npm run screenshots -- og` 重拍，再執行 `npm run brand`。

## 資料來源

| 資料 | 來源 |
| --- | --- |
| 派出所位置、電話、上級分局 | 內政部警政署〈各縣(市)警察(分)局暨所屬分駐(派出)所地址資料〉，[data.gov.tw #5958](https://data.gov.tw/dataset/5958)（TWD97 TM2 座標） |
| 村里界 | 內政部國土測繪中心〈村里界圖(TWD97經緯度)〉，[data.gov.tw #7438](https://data.gov.tw/dataset/7438) |
| 簡訊報案專線 | 內政部警政署〈[110聽語障人士報案專線](https://www.npa.gov.tw/ch/app/artwebsite/view?module=artwebsite&id=808&serno=d08673f4-0775-4a09-b4d8-d47c2c4edca2)〉（115-07-20 更新），寫在 `public/app.js` 的 `SMS` |
| 底圖 | OpenFreeMap（OpenMapTiles／OpenStreetMap 資料）、國土測繪中心通用版電子地圖與正射影像 WMTS |

## 開發

需要 Node.js 22 以上。

```bash
npm install
npm run fetch-data     # 下載原始資料到 raw/（不進 git）
npm run build-data     # 產生 public/data/（約 10 MB，依縣市切檔，前端只載入需要的縣市），接著執行 build-pages
npm run build-pages    # 從 public/data/ 產生縣市、鄉鎮市區、分局與派出所的文字頁和 sitemap.xml（不進 git）
npm run serve          # http://localhost:8730/
npm run check          # 檢查 JS 語法，並檢查 public/data/ 的資料完整、彼此對得上
npm run brand          # 重新產生圖示與分享預覽圖（需要 macOS 的 Google Chrome）
npm run screenshots    # 重新產生 README 截圖與分享預覽圖的手機畫面（需要 Google Chrome，並先 npm run serve）
```

- `public/` 就是整個網站。推到 `main` 後，GitHub Actions（`.github/workflows/pages.yml`）會先跑 `npm run check`，通過才部署到 GitHub Pages；PR 也會跑檢查。**定位功能需要 HTTPS**（localhost 除外）。
- `index.json` 的 `version` 是所有資料檔內容的雜湊，前端用它當資料檔網址的版本號（`?v=`）。資料一變，瀏覽器和離線快取就會改抓新檔；頁面開著很久後回到前景，也會檢查資料有沒有更新。手動改過 `public/data/` 後請重新執行 `npm run build-data`，否則 `npm run check` 會失敗。
- `build-data` 會先確認原始資料齊全，全部處理完才覆蓋 `public/data/`，中途失敗不會弄壞現有資料。
- 地圖本身搜尋引擎讀不到，所以 `build-pages` 另外產生約 2,000 個純文字頁給搜尋引擎和不想開定位的人：`/c/`（全臺列表）、`/c/<縣市代碼>/`、`/t/<鄉鎮市區代碼>/`（每個村里歸哪個所）、`/s/<代號>/`（分局、派出所的地址、電話與推估轄區）。這些頁面和 `sitemap.xml` 不進 git，GitHub Actions 部署前會重新產生；本機預覽前請先執行 `npm run build-pages`。分局、派出所的代號是「警察局/上級單位/名稱」的 FNV-1a 雜湊，`app.js` 的 `stationSlug()` 用同樣的算法連過去，單位改名或改隸屬時網址才會變。
- 簡訊報案號碼偶爾會調整，請定期對照警政署頁面更新 `public/app.js` 的 `SMS`。
- Leaflet、MapLibre GL 與 maplibre-gl-leaflet 放在 `public/vendor/`（`npm run vendor` 從 node_modules 複製），不依賴外部 CDN。

### 檔案

```
public/
  index.html  style.css  app.js     網頁本體
  sw.js                             離線快取（service worker）
  404.html  robots.txt
  pages.css                         文字頁的樣式
  c/  t/  s/  sitemap.xml           build-pages 產生的文字頁與網站地圖（不進 git）
  data/index.json                   各縣市範圍
  data/stations.json                全部警察單位
  data/v/<縣市代碼>.json             村里面＋推估的負責派出所
  data/z/<縣市代碼>.json             依派出所合併後的轄區面
scripts/
  brand/                            logo 原始檔與 build.sh（產生 favicon、主畫面圖示、og-image.jpg）
  fetch-data.sh                     下載原始資料
  build-data.mjs                    座標轉換、村里歸屬推估、簡化與切檔（用 mapshaper、proj4）
  check-data.mjs                    檢查 public/data/（npm run check 和 CI 會跑）
  build-pages.mjs                   產生文字頁與 sitemap.xml（SEO）
  screenshots.mjs                   產生 docs/screenshots/ 的截圖與 brand/app-screenshot.png
```

## 授權

程式碼以 [MIT 授權](LICENSE)釋出。`public/vendor/` 裡的 Leaflet（BSD-2-Clause）、MapLibre GL JS（BSD-3-Clause）與 maplibre-gl-leaflet（ISC）各附授權檔。`public/data/` 裡的派出所與村里資料轉製自政府開放資料，依[政府資料開放授權條款](https://data.gov.tw/license)使用；底圖資料各依其來源的授權條款（OpenStreetMap 為 ODbL）。
