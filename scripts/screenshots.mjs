// 重新產生截圖：README 用的 docs/screenshots/，以及分享預覽圖（og-image.jpg）裡的手機畫面
// scripts/brand/app-screenshot.png。需要 macOS 的 Google Chrome，並先執行 npm run serve。
//
//   npm run screenshots              全部
//   npm run screenshots -- og        只產生名稱含「og」的（可用名稱的一部分篩選）
//
// 分享預覽圖的手機畫面更新後，再執行 npm run brand 重新產生 public/og-image.jpg。
//
// 用 Chrome DevTools Protocol 模擬手機與桌機的畫面尺寸，打開分享連結（#緯度,經度）後截圖。

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = process.env.SITE || 'http://localhost:8730/';
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PORT = 9333;

const SHOTS = [
  { name: 'readme-mobile', file: 'docs/screenshots/mobile-taipei.png', hash: '#25.04200,121.51270', width: 390, height: 844, scale: 2, mobile: true },
  { name: 'readme-desktop', file: 'docs/screenshots/desktop-kaohsiung.png', hash: '#22.62650,120.30140', width: 1280, height: 800, scale: 1, mobile: false },
  // og.html 裡手機框的螢幕是 308 × 692 CSS 像素，截 324 × 702 的 2 倍圖，寬度剛好填滿
  { name: 'og-phone', file: 'scripts/brand/app-screenshot.png', hash: '#25.04020,121.55180', width: 324, height: 702, scale: 2, mobile: true },
].filter((s) => !process.argv[2] || s.name.includes(process.argv[2]));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

try {
  await fetch(SITE);
} catch {
  console.error(`連不到 ${SITE}，請先在另一個終端機執行 npm run serve`);
  process.exit(1);
}

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'guanqu-shot-'));
const chrome = spawn(CHROME, [
  '--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`,
  '--hide-scrollbars', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', 'about:blank',
], { stdio: 'ignore' });

try {
  let target;
  for (let i = 0; i < 50 && !target; i++) {
    await sleep(200);
    target = await fetch(`http://127.0.0.1:${PORT}/json/list`).then((r) => r.json()).then((l) => l.find((t) => t.type === 'page')).catch(() => null);
  }
  if (!target) throw new Error('Chrome 沒有啟動');

  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let seq = 0;
  const pending = new Map();
  ws.onmessage = (e) => {
    const msg = JSON.parse(e.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message)); else resolve(msg.result);
    }
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++seq;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });

  await send('Page.enable');
  for (const s of SHOTS) {
    await send('Emulation.setDeviceMetricsOverride', { width: s.width, height: s.height, deviceScaleFactor: s.scale, mobile: s.mobile });
    await send('Emulation.setTouchEmulationEnabled', { enabled: s.mobile });
    await send('Page.navigate', { url: 'about:blank' });
    await send('Page.navigate', { url: SITE + s.hash });
    // 等查詢結果出現，再多等一下讓底圖圖磚載完
    for (let i = 0; i < 60; i++) {
      await sleep(250);
      const { result } = await send('Runtime.evaluate', { expression: '!!document.querySelector(".station-name")', returnByValue: true });
      if (result.value) break;
    }
    await sleep(4000);
    const { data } = await send('Page.captureScreenshot', { format: 'png' });
    fs.mkdirSync(path.dirname(path.join(ROOT, s.file)), { recursive: true });
    fs.writeFileSync(path.join(ROOT, s.file), Buffer.from(data, 'base64'));
    console.log(s.file);
  }
  ws.close();
} finally {
  const exited = new Promise((r) => chrome.once('exit', r));
  chrome.kill();
  await Promise.race([exited, sleep(5000)]);
  fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
