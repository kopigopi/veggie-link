param([int]$Width, [int]$Height)
$ErrorActionPreference = 'Stop'
$qaExecutable = Join-Path $env:LOCALAPPDATA 'VeggieLinkDev\app\veggie-link.exe'
$app = Get-Process -Name 'veggie-link' | Where-Object { $_.Path -eq $qaExecutable } | Select-Object -First 1
if (!$app -or !$app.MainWindowHandle) { throw 'Dedicated QA game window is not running' }
Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class GameWindow {
  [DllImport("user32.dll", SetLastError=true)]
  public static extern bool MoveWindow(IntPtr window, int x, int y, int width, int height, bool repaint);
}
'@
if (![GameWindow]::MoveWindow($app.MainWindowHandle, 20, 20, $Width, $Height, $true)) {
  throw 'Game window resize failed'
}
