#!/usr/bin/env bash
# Build in an isolated staging area. No Gradle daemon or third-party build plugins.
set -euo pipefail
cd "$(dirname "$0")/.."
sdk="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
tools="${ANDROID_TOOLS:-$sdk/build-tools/35.0.0}"
api="${ANDROID_JAR:-$sdk/platforms/android-35/android.jar}"
for path in "$tools"/{aapt2,apksigner,zipalign,d8} "$api"; do
  test -f "$path" || { echo "Missing Android SDK file $path" >&2; exit 1; }
done
export JAVA_TOOL_OPTIONS="${JAVA_TOOL_OPTIONS:-} -XX:ActiveProcessorCount=1 -Xmx1024m"
version="$(node -p 'require("./package.json").version')"
code="$(node -p 'require("./package.json").version.split(".").reduce((n,v)=>n*100+Number(v),0)')"
mkdir -p tmp output/android
work="$(mktemp -d "$PWD/tmp/apk.XXXXXXXX")"
trap 'python3 -c "import shutil,sys; shutil.rmtree(sys.argv[1])" "$work"' EXIT
out="$PWD/output/android/Mira-$version.apk"
mkdir -p "$work"/{classes,dex,assets}
cp docs/*.js docs/{app,library,studio}.css docs/index.html docs/manifest.webmanifest "$work/assets/"
cp -R docs/assets docs/vendor "$work/assets/"
cp LICENSE "$work/assets/LICENSE.txt"
"$tools/aapt2" compile --dir android/res -o "$work/resources.zip"
"$tools/aapt2" link -o "$work/base.apk" -I "$api" --manifest android/AndroidManifest.xml \
  --version-name "$version" --version-code "$code" -A "$work/assets" "$work/resources.zip"
javac -encoding UTF-8 -source 8 -target 8 -bootclasspath "$api:$tools/core-lambda-stubs.jar" \
  -d "$work/classes" android/src/io/github/oreo/mira/*.java
jar cf "$work/host.jar" -C "$work/classes" .
"$tools/d8" --min-api 29 --release --lib "$api" --thread-count 1 --output "$work/dex" "$work/host.jar"
python3 - "$work" <<'PY'
from pathlib import Path
import zipfile,sys
root=Path(sys.argv[1])
with zipfile.ZipFile(root/'base.apk','a',zipfile.ZIP_DEFLATED) as apk:
    apk.write(root/'dex/classes.dex','classes.dex')
    items=set(apk.namelist())
    assert not any(i.startswith(('assets/shots/','assets/tmp/')) for i in items)
    assert not any(i.endswith('.webp') for i in items), "unexpected photo in APK"
    for entry in ['index.html','app.js','assets/icon.svg','lut.js','effect.worker.js','vendor/fzstd/index.js','vendor/mediapipe/face.task',
                  'vendor/mediapipe/pose.task','vendor/mediapipe/lite.task',
                  'vendor/mediapipe/selfie.tflite','vendor/mediapipe/vision_wasm_internal.wasm']:
        assert 'assets/'+entry in items, entry
PY
"$tools/zipalign" -f 4 "$work/base.apk" "$work/aligned.apk"
if [ -z "${MIRA_KEYSTORE:-}" ]; then
  echo "Temporary local test key. Use MIRA_KEYSTORE for updates."
  export MIRA_PASSWORD="$(openssl rand -hex 24)"
  MIRA_KEYSTORE="$work/test.p12"
  keytool -genkeypair -alias mira -keyalg RSA -keysize 3072 -validity 10950 -storetype PKCS12 \
    -keystore "$MIRA_KEYSTORE" -storepass:env MIRA_PASSWORD -dname "CN=Mira local test" -noprompt
fi
: "${MIRA_PASSWORD:?Set the key password in the environment}"
"$tools/apksigner" sign --ks "$MIRA_KEYSTORE" --ks-key-alias mira --ks-pass env:MIRA_PASSWORD \
  --v4-signing-enabled false --out "$work/package.apk" "$work/aligned.apk"
"$tools/zipalign" -c 4 "$work/package.apk"
"$tools/apksigner" verify --verbose --print-certs "$work/package.apk"
"$tools/aapt2" dump badging "$work/package.apk" | grep -E '^(package:|sdkVersion:|targetSdkVersion:|uses-permission:|launchable-activity:)'
cp "$work/package.apk" "$out"
echo "Created $out"
