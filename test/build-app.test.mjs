import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

test('專案放在含中文和空白的路徑時，也能整理出 App 的網頁', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), '程式 專案-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const write = (rel) => { fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true }); fs.writeFileSync(path.join(dir, rel), '{}'); };
  ['public/data/index.json', 'public/app.js', 'public/sw.js', 'public/s/abc/index.html'].forEach(write);
  fs.mkdirSync(path.join(dir, 'scripts'));
  const script = path.join(dir, 'scripts', 'build-app.mjs');
  fs.copyFileSync(fileURLToPath(new URL('../scripts/build-app.mjs', import.meta.url)), script);
  execFileSync(process.execPath, [script]);
  assert.deepEqual(fs.readdirSync(path.join(dir, 'app-www')).sort(), ['app.js', 'data']);
});
