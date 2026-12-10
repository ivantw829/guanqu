#!/usr/bin/env bash
# 重新產生圖示與分享預覽圖（需要 macOS 的 Google Chrome 與 sips）
#   npm run brand
#
# 原始檔：
#   icon.svg            圓角版，網頁 favicon、頂部標題列
#   icon-fullbleed.svg  滿版，手機主畫面（iOS、Android 一般圖示）
#   icon-maskable.svg   圖案縮在安全範圍內的滿版，給 Android 可裁切圖示
#   mark.svg            單色標誌（Safari 釘選分頁）
#   og.html             分享預覽圖版面；app-screenshot.png 是裡面的手機畫面
#
# Logo 的意思：「區」字的外框「匚」裡放一根定位針，針頭的洞是方形的「口」，
# 呼應「區」裡面的「品」，也就是「你在這個管區裡」。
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
svg_png() { # svg_png <svg> <輸出 png>（512×512）
  printf '<html><body style="margin:0"><img src="file://%s" width="512" height="512" style="display:block"></body></html>' "$PWD/$1" > "$TMP/page.html"
  shot 512 512 "file://$TMP/page.html" "$2"
}

cp icon.svg mark.svg "$OUT/"

svg_png icon-fullbleed.svg "$OUT/icon-512.png"
sips -z 192 192 "$OUT/icon-512.png" --out "$OUT/icon-192.png" >/dev/null
sips -z 180 180 "$OUT/icon-512.png" --out "$OUT/apple-touch-icon.png" >/dev/null

svg_png icon-maskable.svg "$OUT/icon-maskable-512.png"
sips -z 192 192 "$OUT/icon-maskable-512.png" --out "$OUT/icon-maskable-192.png" >/dev/null

svg_png icon.svg "$TMP/round.png"
sips -z 32 32 "$TMP/round.png" --out "$OUT/favicon-32.png" >/dev/null

# 分享預覽圖：先截 PNG，再轉成檔案小很多的 JPG
shot 1200 630 "file://$PWD/og.html" "$TMP/og.png"
sips -s format jpeg -s formatOptions 86 "$TMP/og.png" --out "$OUT/og-image.jpg" >/dev/null

ls -la "$OUT"/icon* "$OUT"/mark.svg "$OUT"/apple-touch-icon.png "$OUT"/favicon-32.png "$OUT"/og-image.jpg
