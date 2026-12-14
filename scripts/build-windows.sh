#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/tool-env.sh"
cd "$project_root"
version="$(node -p "JSON.parse(require('fs').readFileSync('src-tauri/tauri.conf.json', 'utf8')).version")"
node scripts/prepare-icons.mjs
npx tauri build --runner cargo-xwin --target x86_64-pc-windows-msvc --no-bundle
mkdir -p artifacts
cp "src-tauri/target/x86_64-pc-windows-msvc/release/veggie-link.exe" "artifacts/veggie-link-$version-windows-x64.exe"
