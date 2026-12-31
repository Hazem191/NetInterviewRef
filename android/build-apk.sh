#!/usr/bin/env bash
# Builds a signed APK without Gradle. Needs JDK 17, Android build-tools 34, platform android-34.
# Signing key password comes from the environment: KS_PASS=... ./build-apk.sh
set -euo pipefail

if [ -z "${KS_PASS:-}" ]; then
  echo "KS_PASS is not set. Export the keystore password first: KS_PASS=... $0" >&2
  exit 1
fi

BT=${BT:-$ANDROID_HOME/build-tools/34.0.0}
PLAT=${PLAT:-$ANDROID_HOME/platforms/android-34/android.jar}
OUT=${OUT:-build}
KS=${KS:-/tmp/muqabla-ks.jks}

rm -rf "$OUT/assets" "$OUT/apk"
mkdir -p "$OUT/assets/www" "$OUT/apk" "$OUT/classes" "$OUT/dex"
cp -r ../app/* "$OUT/assets/www/"

"$BT/aapt2" link -o "$OUT/base.apk" -I "$PLAT" --manifest AndroidManifest.xml -A "$OUT/assets" \
  --min-sdk-version 29 --target-sdk-version 34
javac -encoding UTF-8 -classpath "$PLAT" -d "$OUT/classes" $(find java -name '*.java')
"$BT/d8" --lib "$PLAT" --min-api 29 --output "$OUT/dex" $(find "$OUT/classes" -name '*.class')
(cd "$OUT/apk" && unzip -oq ../base.apk && cp ../dex/classes.dex . && zip -q -r ../app-unsigned.apk .)
"$BT/zipalign" -f 4 "$OUT/app-unsigned.apk" "$OUT/app-aligned.apk"

if [ ! -f "$KS" ]; then
  keytool -genkeypair -keystore "$KS" -alias muqabla -keyalg RSA -keysize 2048 -validity 10000 \
    -storepass "$KS_PASS" -keypass "$KS_PASS" -dname "CN=Muqabla, O=Athar, C=EG"
fi

"$BT/apksigner" sign --ks "$KS" --ks-pass "env:KS_PASS" --key-pass "env:KS_PASS" \
  --out "$OUT/muqabla.apk" "$OUT/app-aligned.apk"
echo "built $OUT/muqabla.apk"
