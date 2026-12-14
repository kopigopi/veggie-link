param([ValidateSet('Start', 'Close', 'Maximize', 'Restore', 'Minimize', 'Inspect')][string]$Action)
$ErrorActionPreference = 'Stop'
$qaExecutable = Join-Path $env:LOCALAPPDATA 'VeggieLinkDev\app\veggie-link.exe'
$app = Get-Process -Name 'veggie-link' -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $qaExecutable } | Select-Object -First 1
if ($Action -eq 'Start') {
  if ($app) { throw 'Dedicated QA game is already running' }
  Start-Process $qaExecutable | Out-Null
  exit
}
if (!$app) { throw 'Dedicated QA game is not running' }
Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class GameWindowState {
  public delegate bool WindowCallback(IntPtr window, IntPtr parameter);
  [DllImport("user32.dll")]
  public static extern bool EnumWindows(WindowCallback callback, IntPtr parameter);
  [DllImport("user32.dll")]
  public static extern uint GetWindowThreadProcessId(IntPtr window, out uint processId);
  [DllImport("user32.dll")]
  public static extern int GetWindowTextLength(IntPtr window);
  [DllImport("user32.dll")]
  public static extern bool ShowWindow(IntPtr window, int command);
  [DllImport("user32.dll", SetLastError=true)]
  public static extern bool PostMessage(IntPtr window, uint message, IntPtr wparam, IntPtr lparam);
  [DllImport("user32.dll")]
  public static extern bool IsIconic(IntPtr window);
  public static IntPtr FindGameWindow(uint processId) {
    IntPtr found = IntPtr.Zero;
    EnumWindows((window, parameter) => {
      uint owner;
      GetWindowThreadProcessId(window, out owner);
      if (owner == processId && GetWindowTextLength(window) > 0) {
        found = window;
        return false;
      }
      return true;
    }, IntPtr.Zero);
    return found;
  }
}
'@
$gameHandle = [GameWindowState]::FindGameWindow($app.Id)
if ($gameHandle -eq [IntPtr]::Zero) { throw 'Dedicated QA game window is not running' }
if ($Action -eq 'Inspect') {
  @{ minimized = [GameWindowState]::IsIconic($gameHandle); handle = $gameHandle.ToInt64() } | ConvertTo-Json -Compress
  exit
}
if ($Action -eq 'Close') {
  # SC_CLOSE follows the native title-bar and taskbar close path, including minimized windows.
  if (![GameWindowState]::PostMessage($gameHandle, 0x0112, [IntPtr]0xF060, [IntPtr]::Zero)) {
    throw 'Game window close failed'
  }
  if (!$app.WaitForExit(10000)) { throw 'Game did not exit after closing its window' }
  exit
}
$command = switch ($Action) { 'Maximize' { 3 } 'Restore' { 9 } 'Minimize' { 6 } }
[GameWindowState]::ShowWindow($gameHandle, $command) | Out-Null
