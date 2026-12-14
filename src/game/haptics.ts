import { invoke, isTauri } from '@tauri-apps/api/core';

export function matchHaptic() {
  if (!isTauri() || !/Android/i.test(navigator.userAgent)) return;
  void invoke('match_haptic').catch(() => {});
}
