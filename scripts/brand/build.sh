#!/usr/bin/env bash
# 重新產生圖示與分享預覽圖（需要 macOS 的 Google Chrome 與 sips）
#   scripts/brand/build.sh
# 原始檔：icon.svg（圓角版，給網頁 favicon）、icon-fullbleed.svg（滿版，給手機主畫面）、
#         og.html（分享預覽圖版面）、app-screenshot.png（預覽圖裡的手機畫面）
set -euo pipefail
cd "$(dirname "$0")"
OUT=../../public
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

shot() { # shot <寬> <高> <網址> <輸出檔>
  "$CHROME" --headless --disable-gpu --hide-scrollbars --force-device-scale-factor=1 \
    --default-background-color=00000000 --window-size="$1,$2" --screenshot="$4" "$3" 2>/dev/null
}
svg_page() { # 讓 SVG 剛好填滿 512×512 視窗
  printf '<html><body style="margin:0"><img src="file://%s" width="512" height="512" style="display:block"></body></html>' "$PWD/$1" > "$TMP/$2.html"
}

cp icon.svg "$OUT/icon.svg"

svg_page icon-fullbleed.svg full
shot 512 512 "file://$TMP/full.html" "$OUT/icon-512.png"
sips -z 192 192 "$OUT/icon-512.png" --out "$OUT/icon-192.png" >/dev/null
sips -z 180 180 "$OUT/icon-512.png" --out "$OUT/apple-touch-icon.png" >/dev/null

svg_page icon.svg round
shot 512 512 "file://$TMP/round.html" "$TMP/round.png"
sips -z 32 32 "$TMP/round.png" --out "$OUT/favicon-32.png" >/dev/null

shot 1200 630 "file://$PWD/og.html" "$OUT/og-image.png"

ls -la "$OUT"/icon* "$OUT"/apple-touch-icon.png "$OUT"/favicon-32.png "$OUT"/og-image.png
