#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/tool-env.sh"
cd "$project_root"
version="$(node -p "JSON.parse(require('fs').readFileSync('src-tauri/tauri.conf.json', 'utf8')).version")"
if [[ ! -f src-tauri/gen/android/gradlew ]]; then npx tauri android init; fi
node scripts/prepare-icons.mjs
npx tauri android build --apk --target aarch64 --target x86_64
mkdir -p artifacts
unsigned_apk="$(find src-tauri/gen/android/app/build/outputs/apk -name '*universal*release-unsigned.apk' -print -quit)"
if [[ -z "$unsigned_apk" ]]; then unsigned_apk="$(find src-tauri/gen/android/app/build/outputs/apk -name '*release-unsigned.apk' -print -quit)"; fi
if [[ -z "$unsigned_apk" ]]; then printf 'Unsigned APK not found\n' >&2; exit 1; fi
# Android updates require the same signing key.
mkdir -p .secrets
chmod 700 .secrets
if [[ ! -f .secrets/release.jks ]]; then
  openssl rand -hex 24 > .secrets/signing-password
  chmod 600 .secrets/signing-password
  keytool -genkeypair -keystore .secrets/release.jks -storepass:file .secrets/signing-password -keypass:file .secrets/signing-password -alias veggie-link -keyalg RSA -keysize 3072 -validity 10000 -dname 'CN=Veggie Link, O=Local Games, C=CN'
  chmod 600 .secrets/release.jks
fi
mkdir -p .cache/apk
"$ANDROID_HOME/build-tools/36.0.0/zipalign" -f -P 16 4 "$unsigned_apk" .cache/apk/veggie-link-aligned.apk
"$ANDROID_HOME/build-tools/36.0.0/apksigner" sign --v4-signing-enabled false --ks .secrets/release.jks --ks-key-alias veggie-link --ks-pass file:.secrets/signing-password --out "artifacts/veggie-link-$version-android.apk" .cache/apk/veggie-link-aligned.apk
"$ANDROID_HOME/build-tools/36.0.0/apksigner" verify --verbose "artifacts/veggie-link-$version-android.apk"
