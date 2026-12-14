#!/usr/bin/env bash
project_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
export PATH="$project_root/.tools/bin:$project_root/.tools/cargo/bin:$PATH"
export CARGO_HTTP_MULTIPLEXING=false
export CARGO_BUILD_JOBS=4
export LD_LIBRARY_PATH="$project_root/.tools/sysroot/usr/lib/x86_64-linux-gnu${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
export XWIN_CACHE_DIR="$project_root/.tools/xwin"
export ANDROID_HOME="$project_root/.tools/android-sdk"
export NDK_HOME="$ANDROID_HOME/ndk/28.2.13676358"
export JAVA_HOME="${JAVA_HOME:-/usr/lib/jvm/java-21-openjdk-amd64}"
export GRADLE_USER_HOME="$project_root/.cache/gradle"
export PATH="$ANDROID_HOME/platform-tools:$ANDROID_HOME/cmdline-tools/latest/bin:$PATH"
