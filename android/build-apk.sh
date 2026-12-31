#!/usr/bin/env bash
# Builds a signed APK without Gradle. Needs JDK 17, Android build-tools 34, platform android-34.
#
# Signing key: a permanent keystore kept OUTSIDE the repo (default /workspace/.keys/release.jks),
# so every build carries the same signature and updates install over the previous version.
# Password comes from KS_PASS, or from KS_PASS_FILE (default /workspace/.keys/pass.txt).
#
# Packaging note: classes.dex is added to the aapt2-produced APK in place. Re-zipping the whole
# APK would deflate resources.arsc, and Android 11+ (targetSdk 30+) refuses to install an APK
# whose resources.arsc is compressed ("App not installed").
set -euo pipefail

BT=${BT:-$ANDROID_HOME/build-tools/34.0.0}
PLAT=${PLAT:-$ANDROID_HOME/platforms/android-34/android.jar}
OUT=${OUT:-build}
KS=${KS:-/workspace/.keys/release.jks}
KS_PASS_FILE=${KS_PASS_FILE:-/workspace/.keys/pass.txt}
ALIAS=${ALIAS:-muqabla}
MANIFEST=${MANIFEST:-AndroidManifest.xml}
MIN_SDK=${MIN_SDK:-24}

if [ -n "${KS_PASS:-}" ]; then
  PASSARG="env:KS_PASS"
elif [ -f "$KS_PASS_FILE" ]; then
  PASSARG="file:$KS_PASS_FILE"
else
  echo "No signing password: set KS_PASS or provide $KS_PASS_FILE" >&2
  exit 1
fi

rm -rf "$OUT/assets" "$OUT/apk"
mkdir -p "$OUT/assets/www" "$OUT/classes" "$OUT/dex"
cp -r ../app/* "$OUT/assets/www/"

RESARG=()
if [ -d res ]; then
  "$BT/aapt2" compile --dir res -o "$OUT/res.zip"
  RESARG=("$OUT/res.zip")
fi

"$BT/aapt2" link -o "$OUT/base.apk" -I "$PLAT" --manifest "$MANIFEST" -A "$OUT/assets" \
  "${RESARG[@]}" --min-sdk-version "$MIN_SDK" --target-sdk-version 34
javac -encoding UTF-8 -classpath "$PLAT" -d "$OUT/classes" $(find java -name '*.java')
"$BT/d8" --lib "$PLAT" --min-api "$MIN_SDK" --output "$OUT/dex" $(find "$OUT/classes" -name '*.class')

# add the dex to the aapt2 APK without repackaging (keeps resources.arsc stored)
cp "$OUT/base.apk" "$OUT/app-unsigned.apk"
OUT_ABS=$(cd "$OUT" && pwd)
( cd "$OUT/dex" && zip -q -X "$OUT_ABS/app-unsigned.apk" classes.dex )
"$BT/zipalign" -f -p 4 "$OUT/app-unsigned.apk" "$OUT/app-aligned.apk"

if [ ! -f "$KS" ]; then
  mkdir -p "$(dirname "$KS")"
  if [ "$PASSARG" = "env:KS_PASS" ]; then
    keytool -genkeypair -keystore "$KS" -alias "$ALIAS" -keyalg RSA -keysize 2048 -validity 10000 \
      -storepass "$KS_PASS" -keypass "$KS_PASS" -dname "CN=Hazem Ibrahim, O=Athar, C=EG"
  else
    keytool -genkeypair -keystore "$KS" -alias "$ALIAS" -keyalg RSA -keysize 2048 -validity 10000 \
      -storepass:file "$KS_PASS_FILE" -keypass:file "$KS_PASS_FILE" \
      -dname "CN=Hazem Ibrahim, O=Athar, C=EG"
  fi
fi

"$BT/apksigner" sign --ks "$KS" --ks-key-alias "$ALIAS" --ks-pass "$PASSARG" \
  --min-sdk-version 21 \
  --v1-signing-enabled true --v2-signing-enabled true --v3-signing-enabled true \
  --out "$OUT/muqabla.apk" "$OUT/app-aligned.apk"
echo "built $OUT/muqabla.apk"
