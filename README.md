<p align="center">
  <img src="./public/icon.svg" width="128" height="128" alt="找管區圖示" />
</p>

<h1 align="center">找管區</h1>

<p align="center">
  這裡歸哪個派出所管？一鍵定位，查出負責的派出所、分局與轄區範圍。
</p>

<p align="center">
  <a href="https://github.com/ivantw829/guanqu/releases/latest"><img src="https://img.shields.io/github/v/release/ivantw829/guanqu?label=%E6%9C%80%E6%96%B0%E7%89%88%E6%9C%AC&color=3a3a3c" alt="最新版本" /></a>
  <img src="https://img.shields.io/badge/Web-PWA-3a3a3c" alt="Web PWA" />
  <img src="https://img.shields.io/badge/Android-Capacitor%209-3a3a3c?logo=android&logoColor=fdf6ec" alt="Android" />
  <img src="https://img.shields.io/badge/%E5%B8%B3%E8%99%9F-%E4%B8%8D%E9%9C%80%E8%A6%81-fdf6ec" alt="不需要帳號" />
  <a href="./LICENSE"><img src="https://img.shields.io/badge/%E6%8E%88%E6%AC%8A-MIT-6e6e73" alt="MIT 授權" /></a>
</p>

<p align="center">
  <a href="https://cop.asdtw.org/"><img src="https://img.shields.io/badge/%E7%B7%9A%E4%B8%8A%E4%BD%BF%E7%94%A8-3a3a3c?style=for-the-badge&logo=googlemaps&logoColor=white" alt="線上使用" /></a>
  <a href="https://github.com/ivantw829/guanqu/releases/latest/download/guanqu.apk"><img src="https://img.shields.io/badge/%E4%B8%8B%E8%BC%89%20Android%20App-3a3a3c?style=for-the-badge&logo=android&logoColor=white" alt="下載 Android App（APK）" /></a>
  <a href="https://cop.asdtw.org/about/"><img src="https://img.shields.io/badge/%E5%B0%88%E6%A1%88%E4%BB%8B%E7%B4%B9-3a3a3c?style=for-the-badge&logo=readthedocs&logoColor=white" alt="專案介紹頁" /></a>
</p>

<p align="center">
  <img src="docs/screenshots/mobile-taipei.png" alt="手機畫面：臺北市中正區建國里由介壽路派出所負責" width="240" />
  <img src="docs/screenshots/desktop-kaohsiung.png" alt="桌機畫面：高雄市前金區長生里由自強路派出所負責" width="480" />
</p>

---

找管區（專案代號 guanqu）是手機優先的派出所轄區查詢工具，按一下定位，就能查出現在的位置歸哪個派出所（分駐所）、哪個分局管，地圖上會畫出推估的轄區範圍，也可以直接點地圖上任何地方查詢。網頁版在 <https://cop.asdtw.org/>，另外有 Android App。整個網站是純靜態網頁，沒有後端，位置只在裝置上計算，不需要帳號，也沒有任何分析追蹤。

## 目錄

- [功能](#功能)
- [安裝與使用](#安裝與使用)
- [轄區怎麼算的](#轄區怎麼算的)
- [隱私設計](#隱私設計)
- [圖示設計](#圖示設計)
- [資料來源](#資料來源)
- [技術架構](#技術架構)
- [本地開發](#本地開發)
- [部署與發版](#部署與發版)
- [贊助作者](#贊助作者)
- [授權](#授權)

## 功能

### 查詢轄區

- 一鍵定位，顯示負責的派出所、上級分局、地址、電話與直線距離，可以直接撥打電話或開啟導航。
- 地圖上會畫出派出所負責的範圍，並用虛線標出所在的村里。
- 點在海邊、河口、港區這類村里界外的地方時，會改找最近的村里並註明，點地圖時找 500 公尺內，定位時依誤差放寬到最多 2 公里。定位誤差超過 500 公尺時，會提醒結果可能不準。
- 支援臺灣本島、澎湖、金門與馬祖，共 1,688 個警察單位、7,987 個村里。

### 緊急報案

- 每個查詢結果都有 110 按鈕，以及查詢地點所在縣市的簡訊報案專線，簡訊會預先填好地點，給聽語障人士或不方便出聲的人使用。
- 「關於」裡列出全部 22 個縣市的簡訊報案號碼，也介紹警政署的「110視訊報案」App。

### 分享與其他查詢方式

- 可以分享查詢結果，連結是網址後面加上 `#緯度,經度`，打開就會查同一個位置，而且位置只有在按「分享」時才會放進連結。
- 不想開定位的話，可以依縣市、鄉鎮市區查詢全臺派出所的地址、電話，以及每個村里歸哪個派出所管。這些純文字頁同時也給搜尋引擎讀取。

### 地圖與離線

- 預設底圖是 [OpenFreeMap](https://openfreemap.org/) 的 Positron 向量地圖，標籤只顯示中文，也可以切換成 Liberty、國土測繪中心電子地圖或衛星影像。裝置不支援 WebGL 時，會自動改用國土測繪中心電子地圖。
- 網頁版有離線快取，第二次開啟更快，沒有網路或訊號很差時也能查詢看過的縣市（底圖除外）。Android App 把網頁和全部資料都打包在安裝檔裡。

## 安裝與使用

| 平台 | 方式 |
| :--- | :--- |
| 瀏覽器 | 開啟 <https://cop.asdtw.org/> 即可使用。定位功能需要 HTTPS，瀏覽器第一次會詢問是否允許使用位置。 |
| iPhone | 用 Safari 開啟網頁，按「分享 → 加入主畫面」，之後就能像 App 一樣從主畫面開啟。 |
| Android | [下載 APK](https://github.com/ivantw829/guanqu/releases/latest/download/guanqu.apk) 後點開安裝，第一次安裝時要允許瀏覽器「安裝不明的應用程式」，需要 Android 8.0 以上。新版本可以直接覆蓋安裝。 |

Android App 每次開啟時會自動檢查新版本，有更新時按「下載更新」就會下載新的安裝檔，也可以從「關於 → Android App → 檢查更新」手動檢查。用電腦看到這裡的話，可以到[介紹頁](https://cop.asdtw.org/about/#download)用手機掃描 QR code 下載。

## 轄區怎麼算的

目前沒有全國統一的派出所轄區界線開放資料，所以轄區是依下面的規則推估的：

1. 派出所座標落在哪個村里，那個村里就歸它。
2. 同一個村里裡有兩個以上的所時，依離哪個所近把村里切開（Voronoi）。這多半是山區的大村里，例如梨山里有德基、梨山、松茂三個所。
3. 其他村里歸同一鄉鎮市區內離村里中心最近的派出所。
4. 鄉鎮市區內沒有派出所時，改找同縣市最近的。

網頁上會標示「推估」，並提醒正式轄區以各縣市警察局公告為準。之後如果取得某些縣市官方的派出所轄區與村里對照表，可以在 `scripts/build-data.mjs` 第 3 步覆蓋推估結果。

原始資料有幾個已知問題，執行 `npm run build-data` 時會列出來，處理方式如下：

- 座標錯誤：豐丘派出所的 X、Y 填成同一個數字，改用地址裡的村里（信義鄉明德村）定位。烏坵駐在所的座標不在任何村里內，依地址歸到對應的村里。
- 同址的所：有 10 組派出所登記在完全相同的地址與座標，例如雲林四湖的飛沙、林厝、三條崙，多半是合署辦公，位置上分不出轄區，所以只有第一個會分到轄區，網頁上會註明「同址」。
- 飛地：村里界圖另外附了瑪家鄉三和村（`Village_Sanhe.shp`），它和長治鄉、鹽埔鄉的村里重疊，建置時會先從主檔挖掉這塊。

## 隱私設計

- 位置只在瀏覽器或手機上計算，不會傳到網站的伺服器，網站本身也沒有後端、帳號、Cookie 或分析追蹤。
- Leaflet、MapLibre GL 這些函式庫都放在網站裡，不從外部 CDN 載入。
- 地圖底圖的圖片向 OpenFreeMap 或國土測繪中心下載，這些服務會知道正在看地圖上的哪個區域，但不會知道查了什麼結果。
- 只有在按「分享」時，查詢的位置才會放進分享連結。按「簡訊報案」時，地點會預先填進簡訊，送出前都可以修改。
- Android App 每次開啟時會向 GitHub API 查詢最新版本，不會傳送位置或查詢內容，查詢失敗也不影響使用。

## 圖示設計

<img src="./public/icon.svg" width="72" height="72" alt="找管區圖示" align="right" />

圖示是「區」字的外框「匚」裡放一根定位針，針頭的洞是方形的「口」，呼應「區」裡面的「品」，意思是「你在這個管區裡」。品牌色是深灰 `#3a3a3c` 和米白 `#fdf6ec`。

原始檔放在 `scripts/brand/`，修改後執行 `npm run brand` 重新產生網頁用的各尺寸圖示與分享預覽圖，執行 `npm run app:icons` 重新產生 Android App 的圖示與啟動畫面，不要手動替換個別 PNG。分享預覽圖裡的手機畫面是 `scripts/brand/app-screenshot.png`，要先用 `npm run screenshots -- og` 重拍，再執行 `npm run brand`。

## 資料來源

| 資料 | 來源 |
| :--- | :--- |
| 派出所位置、電話、上級分局 | 內政部警政署〈各縣(市)警察(分)局暨所屬分駐(派出)所地址資料〉，[data.gov.tw #5958](https://data.gov.tw/dataset/5958)（TWD97 TM2 座標） |
| 村里界 | 內政部國土測繪中心〈村里界圖(TWD97經緯度)〉，[data.gov.tw #7438](https://data.gov.tw/dataset/7438) |
| 簡訊報案專線 | 內政部警政署〈[110聽語障人士報案專線](https://www.npa.gov.tw/ch/app/artwebsite/view?module=artwebsite&id=808&serno=d08673f4-0775-4a09-b4d8-d47c2c4edca2)〉（115-07-20 更新），寫在 `public/app.js` 的 `SMS` |
| 底圖 | OpenFreeMap（OpenMapTiles、OpenStreetMap 資料）、國土測繪中心通用版電子地圖與正射影像 WMTS |

簡訊報案號碼偶爾會調整，請定期對照警政署頁面更新 `public/app.js` 的 `SMS`。

## 技術架構

| 層級 | 技術 |
| :--- | :--- |
| 網頁 | 原生 HTML、CSS、JavaScript，沒有框架，`public/` 就是整個網站 |
| 地圖 | Leaflet 1.9、MapLibre GL JS 4（透過 maplibre-gl-leaflet 顯示向量底圖） |
| 離線支援 | 自己寫的 service worker（`public/sw.js`） |
| 資料處理 | Node.js 腳本，用 mapshaper 簡化與切檔、proj4 轉換座標 |
| Android 原生層 | Capacitor 9，加上 App 與 Share 兩個官方 Plugin |
| 部署 | GitHub Pages、GitHub Actions、GitHub Releases |

```text
public/
├── index.html  style.css  app.js   網頁本體
├── sw.js                           離線快取（service worker）
├── about/                          專案介紹頁（手寫，含 QR code）
├── pages.css                       文字頁的樣式
├── c/  t/  s/  sitemap.xml         build-pages 產生的文字頁與網站地圖（不進 git）
├── data/                           縣市範圍、警察單位、村里與轄區面（依縣市切檔）
└── vendor/                         Leaflet、MapLibre GL 與各自的授權檔
android/                            Capacitor Android 專案
assets/                             App 圖示與啟動畫面的原圖
scripts/
├── brand/                          Logo 原始檔、圖示與 QR code 產生腳本
├── fetch-data.sh                   下載原始資料
├── build-data.mjs                  座標轉換、村里歸屬推估、簡化與切檔
├── check-data.mjs                  檢查 public/data/ 的完整性
├── build-pages.mjs                 產生文字頁與 sitemap.xml
├── build-app.mjs                   把 public/ 整理成 App 用的 app-www/
├── build-apk.sh                    本機打包 APK
└── screenshots.mjs                 產生 README 截圖與分享預覽圖的手機畫面
test/                               測試（Node.js 內建的 test runner，不需要另外安裝套件）
```

`public/data/` 裡，`index.json` 記錄各縣市範圍，`stations.json` 是全部警察單位，`v/<縣市代碼>.json` 是村里面與推估的負責派出所，`z/<縣市代碼>.json` 是依派出所合併後的轄區面。網頁只會載入需要的縣市。

## 本地開發

需要 Node.js 22 以上。要打包 Android APK 的話，需要 Node.js 24 以上、JDK 21 與 Android SDK。

```bash
npm install          # 安裝相依套件
npm run fetch-data   # 下載原始資料到 raw/（不進 git）
npm run build-data   # 產生 public/data/，接著產生文字頁
npm run serve        # 啟動本機伺服器 http://localhost:8730/
```

| 指令 | 說明 |
| :--- | :--- |
| `npm run serve` | 用 Python 在 8730 埠啟動本機伺服器 |
| `npm run check` | 檢查 JavaScript 語法，確認 `public/data/` 的資料完整、彼此對得上，並執行測試 |
| `npm test` | 執行 `test/` 裡的測試（電話格式、分享連結、轄區查詢、離線快取、App 打包） |
| `npm run build-data` | 產生 `public/data/`（約 10 MB），接著執行 `build-pages` |
| `npm run build-pages` | 從 `public/data/` 產生縣市、鄉鎮市區、分局與派出所的文字頁和 `sitemap.xml` |
| `npm run vendor` | 從 `node_modules` 複製 Leaflet 與 MapLibre GL 到 `public/vendor/` |
| `npm run brand` | 重新產生網頁圖示與分享預覽圖（需要 macOS 的 Google Chrome） |
| `npm run app:icons` | 重新產生 Android App 的圖示與啟動畫面（需要 macOS 的 Google Chrome） |
| `npm run qr` | 重新產生介紹頁的 QR code（`public/about/qr.svg`，指向 `/about/#download`） |
| `npm run screenshots` | 重新產生 README 截圖與分享預覽圖的手機畫面（需要 Google Chrome，並先執行 `npm run serve`） |
| `npm run apk` | 打包 debug 版 `guanqu-debug.apk`，給自己測試用 |
| `npm run apk -- release` | 打包正式版 `guanqu.apk`，需要 `android/keystore.properties` |

送出變更前，至少要通過 `npm run check`。

開發時要注意幾件事：

- `index.json` 的 `version` 是所有資料檔內容的雜湊，前端把它當成資料檔網址的版本號（`?v=`）。資料一變，瀏覽器和離線快取就會改抓新檔，頁面開著很久後回到前景，也會檢查資料有沒有更新。手動改過 `public/data/` 後，請重新執行 `npm run build-data`，否則 `npm run check` 會失敗。
- `build-data` 會先確認原始資料齊全，全部處理完才覆蓋 `public/data/`，中途失敗不會弄壞現有資料。
- 地圖本身搜尋引擎讀不到，所以 `build-pages` 另外產生約 2,000 個純文字頁，路徑分別是 `/c/`（全臺列表）、`/c/<縣市代碼>/`、`/t/<鄉鎮市區代碼>/` 與 `/s/<代號>/`，這些頁面不進 git，本機預覽前請先執行 `npm run build-pages`。分局、派出所的代號是「警察局/上級單位/名稱」的 FNV-1a 雜湊，`app.js` 的 `stationSlug()` 用同樣的演算法連過去，所以只有單位改名或改隸屬時網址才會變。
- Android App 和網頁版的差異都寫在 `app.js` 的「Android App」段落，例如分享改用 Android 的分享選單、返回鍵先關對話框，以及文字頁與介紹頁沒有打包進 App，一律連到正式網站。

## 部署與發版

每次推送到 `main`，[pages.yml](./.github/workflows/pages.yml) 會先執行 `npm run check`，通過後產生文字頁，再把 `public/` 部署到 GitHub Pages。正式網址是 <https://cop.asdtw.org/>，pull request 也會執行同樣的檢查。

Android App 的版本號以 `package.json` 的 `version` 為準，Gradle 會讀它當 versionName，versionCode 則是 `x*10000 + y*100 + z`。發新版時執行：

```bash
npm version patch        # 例如 1.0.0 → 1.0.1，自動 commit 並打上 tag v1.0.1
git push --follow-tags   # 推送 commit 與 tag
```

推上 tag 之後，[android.yml](./.github/workflows/android.yml) 會打包並簽章 APK，建立對應的 GitHub Release 並附上 `guanqu.apk`，版本說明是上一版之後的 commit 標題，已安裝的 App 下次開啟時就會提示更新。網頁或資料更新後，網頁版推到 `main` 就會生效，App 則要發新版才會更新。

每一版 APK 都必須用同一把金鑰簽章，手機才能直接覆蓋安裝。金鑰存在 GitHub repository secrets 的 `ANDROID_KEYSTORE_BASE64`、`ANDROID_KEYSTORE_PASSWORD`、`ANDROID_KEY_ALIAS` 與 `ANDROID_KEY_PASSWORD`，沒有設定時發版流程會直接失敗，keystore 檔也請另外備份，遺失的話，使用者只能解除安裝後重裝新版。

## 贊助作者

找管區免費使用。覺得好用的話，歡迎[贊助作者](https://me.asdtw.org/sponsor)。

## 授權

程式碼以 [MIT 授權](./LICENSE)釋出，`public/vendor/` 裡的第三方函式庫則各附授權檔，包括 Leaflet（BSD-2-Clause）、MapLibre GL JS（BSD-3-Clause）與 maplibre-gl-leaflet（ISC）。`public/data/` 裡的派出所與村里資料轉製自政府開放資料，依[政府資料開放授權條款](https://data.gov.tw/license)使用，底圖資料各依其來源的授權條款，OpenStreetMap 為 ODbL。
