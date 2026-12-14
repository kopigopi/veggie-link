#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
powershell="${POWERSHELL:-powershell.exe}"
windows_root="$("$powershell" -NoProfile -Command 'Join-Path $env:LOCALAPPDATA "VeggieLinkDev"' | tr -d '\r')"
adb_path="$(wslpath -u "$windows_root")/android-sdk/platform-tools/adb.exe"
python3 scripts/qa-android.py --adb "$adb_path" "$@"
