#!/usr/bin/env bash
# 打包 Android App（APK）
#   npm run apk            debug 版：自己裝在手機或模擬器上測試，輸出 ./guanqu-debug.apk
#   npm run apk -- release 正式版：需要 android/keystore.properties（或 ANDROID_KEYSTORE_* 環境變數），輸出 ./guanqu.apk
# 需要 JDK 21 與 Android SDK。GitHub Actions 發版用的是 .github/workflows/android.yml，不經過這個腳本。
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
TYPE="${1:-debug}"

# Capacitor 9 需要 JDK 21 以上；環境裡的 JAVA_HOME 版本太舊（例如別的專案設成 17）就改找 21
java_major() { "$1/bin/java" -version 2>&1 | sed -n 's/.*version "\([0-9]*\).*/\1/p' | head -1; }
if [ -z "${JAVA_HOME:-}" ] || [ "$(java_major "$JAVA_HOME")" -lt 21 ] 2>/dev/null; then
  JAVA_HOME=""
  [ -x /usr/libexec/java_home ] && JAVA_HOME="$(/usr/libexec/java_home -v 21 2>/dev/null || true)"
  [ -z "$JAVA_HOME" ] && [ -d "/Applications/Android Studio.app/Contents/jbr/Contents/Home" ] && JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home"
  [ -n "$JAVA_HOME" ] || { echo "找不到 JDK 21，請安裝（例如 brew install --cask zulu@21）"; exit 1; }
  export JAVA_HOME
fi
echo "JAVA_HOME：$JAVA_HOME"
if [ -z "${ANDROID_HOME:-}" ]; then
  for d in "$HOME/Library/Android/sdk" "$HOME/Android/Sdk"; do [ -d "$d" ] && export ANDROID_HOME="$d" && break; done
fi
[ -n "${ANDROID_HOME:-}" ] || { echo "找不到 Android SDK，請設定 ANDROID_HOME"; exit 1; }
printf 'sdk.dir=%s\n' "$ANDROID_HOME" > android/local.properties

node scripts/build-app.mjs
npx cap sync android
if [ "$TYPE" = release ]; then
  (cd android && ./gradlew --no-daemon assembleRelease)
  cp android/app/build/outputs/apk/release/app-release.apk guanqu.apk
  echo "完成：guanqu.apk（$(du -h guanqu.apk | cut -f1)）"
else
  (cd android && ./gradlew --no-daemon assembleDebug)
  cp android/app/build/outputs/apk/debug/app-debug.apk guanqu-debug.apk
  echo "完成：guanqu-debug.apk（$(du -h guanqu-debug.apk | cut -f1)）"
fi
