#!/usr/bin/env bash
# 下載原始開放資料到 raw/（之後執行 node scripts/build-data.mjs）
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p raw/villages
api() { curl -sfL "https://data.gov.tw/api/v2/rest/dataset/$1" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>console.log(JSON.parse(s).result.distribution[0].resourceDownloadUrl))'; }

echo "下載派出所地址資料（data.gov.tw #5958）…"
curl -sfL -o raw/stations.zip "$(api 5958)"
rm -f raw/PoliceAddress*.csv
unzip -oq raw/stations.zip -d raw

echo "下載村里界圖（data.gov.tw #7438）…"
url="$(api 7438)"
curl -sfL -o raw/villages.zip "$(node -e 'console.log(encodeURI(process.argv[1]))' "$url")"
rm -rf raw/villages && mkdir -p raw/villages
unzip -oq raw/villages.zip -d raw/villages
echo "完成"
