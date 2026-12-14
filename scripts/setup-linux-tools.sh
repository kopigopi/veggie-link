#!/usr/bin/env bash
set -euo pipefail
project_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
tool_root="$project_root/.tools"
mkdir -p "$tool_root/downloads" "$tool_root/sysroot" "$tool_root/bin"
cd "$tool_root/downloads"
apt-get download llvm-19 lld-19 llvm-19-runtime llvm-19-linker-tools clang-19 libclang-cpp19 libclang1-19 libclang-common-19-dev
for package in ./*.deb; do dpkg-deb -x "$package" "$tool_root/sysroot"; done
for tool in llvm-rc llvm-cvtres llvm-ar llvm-lib llvm-dlltool; do ln -sf "$tool_root/sysroot/usr/lib/llvm-19/bin/$tool" "$tool_root/bin/$tool"; done
ln -sf "$tool_root/sysroot/usr/lib/llvm-19/bin/lld-link" "$tool_root/bin/lld-link"
ln -sf "$tool_root/sysroot/usr/lib/llvm-19/bin/clang" "$tool_root/bin/clang-cl"
