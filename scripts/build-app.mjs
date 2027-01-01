// 準備 Android App 內建的網頁：把 public/ 複製到 app-www/（不進 git），
// 去掉 App 用不到的東西：給搜尋引擎的文字頁（c/ t/ s/）和介紹頁（about/），App 裡改連到網站；
// sitemap.xml、robots.txt、404.html、分享預覽圖，以及 service worker（App 內建檔案就是離線版）。
import { cpSync, rmSync, existsSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

// 用 fileURLToPath：專案放在含中文或空白的路徑時，URL 的 pathname 會是編碼過的字串
const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const src = join(root, 'public');
const out = join(root, 'app-www');
const SKIP = new Set(['c', 't', 's', 'about', 'sitemap.xml', 'robots.txt', '404.html', 'og-image.jpg', 'sw.js', 'CNAME']);

if (!existsSync(join(src, 'data', 'index.json'))) {
  console.error('找不到 public/data/index.json，請先執行 npm run build-data');
  process.exit(1);
}
rmSync(out, { recursive: true, force: true });
cpSync(src, out, {
  recursive: true,
  filter: (p) => {
    const rel = relative(src, p);
    if (!rel) return true;
    const top = rel.split(sep)[0];
    return !SKIP.has(top) && !rel.endsWith('.DS_Store');
  },
});
console.log(`已產生 ${relative(root, out)}/`);
