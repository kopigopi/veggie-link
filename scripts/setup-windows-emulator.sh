#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
powershell="${POWERSHELL:-powershell.exe}"
mkdir -p .tools/downloads
download() {
  local file="$1" checksum="$2" url="$3"
  if [[ -f "$file" ]]; then return; fi
  curl -fL --http1.1 --retry 3 "$url" -o "$file.part"
  printf '%s  %s\n' "$checksum" "$file.part" | sha1sum -c -
  mv "$file.part" "$file"
}
download .tools/downloads/emulator-windows.zip 488ed747e82de7e9bb5247becd1ac043c7e5e85d https://dl.google.com/android/repository/emulator-windows_x64-16428233.zip
download .tools/downloads/platform-tools-windows.zip e03e78b1d80b396f1c3358e31251cb31740e1110 https://dl.google.com/android/repository/platform-tools_r37.0.1-win.zip
bash scripts/download-android-image.sh
windows_root="$("$powershell" -NoProfile -Command 'Join-Path $env:LOCALAPPDATA "VeggieLinkDev"' | tr -d '\r')"
image_root="$(wslpath -u "$windows_root")/android-sdk/system-images/android-36/google_apis"
mkdir -p "$image_root"
if [[ ! -f "$image_root/x86_64/system.img" ]]; then
  unzip -q -o .tools/downloads/android16-x86_64.zip -d "$image_root"
fi
"$powershell" -NoProfile -ExecutionPolicy Bypass -File "$(wslpath -w "$PWD/scripts/setup-windows-emulator.ps1")" -Project "$(wslpath -w "$PWD")"
