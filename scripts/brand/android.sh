#!/usr/bin/env bash
# 產生 Android App 的圖示與啟動畫面（需要 macOS 的 Google Chrome）
#   npm run app:icons
#
# 原始檔：icon-fullbleed.svg（舊式圖示）、android-foreground.svg（可變形圖示前景，底色 #3a3a3c）、
# android-splash.svg（啟動畫面）。先輸出到 assets/，再用 @capacitor/assets 切成各尺寸放進 android/。
set -euo pipefail
cd "$(dirname "$0")"
OUT=../../assets
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
mkdir -p "$OUT"

svg_png() { # svg_png <svg 絕對路徑> <邊長> <輸出 png>
  printf '<html><body style="margin:0"><img src="file://%s" width="%s" height="%s" style="display:block"></body></html>' "$1" "$2" "$2" > "$TMP/page.html"
  "$CHROME" --headless --disable-gpu --hide-scrollbars --force-device-scale-factor=1 \
    --default-background-color=00000000 --window-size="$2,$2" --screenshot="$3" "file://$TMP/page.html" 2>/dev/null
}

svg_png "$PWD/icon-fullbleed.svg" 1024 "$OUT/icon-only.png"
svg_png "$PWD/android-foreground.svg" 1024 "$OUT/icon-foreground.png"
printf '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><rect width="1" height="1" fill="#3a3a3c"/></svg>' > "$TMP/bg.svg"
svg_png "$TMP/bg.svg" 1024 "$OUT/icon-background.png"
svg_png "$PWD/android-splash.svg" 2732 "$OUT/splash.png"
cp "$OUT/splash.png" "$OUT/splash-dark.png"

cd ../..
npx capacitor-assets generate --android --assetPath assets
