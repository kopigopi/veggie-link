#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
target=.tools/downloads/android16-x86_64.zip
mkdir -p .tools/downloads
if [[ -f "$target" ]]; then exit 0; fi
for attempt in {1..12}; do
  printf 'Android image resume attempt %s\n' "$attempt"
  if curl -fL --http1.1 --connect-timeout 15 --speed-time 20 --speed-limit 1024 -C - https://dl.google.com/android/repository/sys-img/google_apis/x86_64-36_r07.zip -o "$target.part"; then
    if ! printf '%s  %s\n' c6bf44bdcd885bb902b4ba752d111a073ad7a817 "$target.part" | sha1sum -c -; then
      rm -f "$target.part"
      exit 1
    fi
    mv "$target.part" "$target"
    exit 0
  fi
done
exit 1
