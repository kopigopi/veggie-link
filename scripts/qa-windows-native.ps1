param([string]$Project = [System.IO.Path]::GetDirectoryName($PSScriptRoot), [switch]$WindowStateOnly)
$ErrorActionPreference = 'Stop'
$root = Join-Path $env:LOCALAPPDATA 'VeggieLinkDev'
$nodeDir = Join-Path $root 'node'
New-Item -ItemType Directory -Force $nodeDir | Out-Null
$node = Join-Path $nodeDir 'node-v24.21.0-win-x64\node.exe'
if (!(Test-Path $node)) { Expand-Archive -Force -LiteralPath (Join-Path $Project '.tools\downloads\node-windows.zip') -DestinationPath $nodeDir }
$env:SCREENSHOT_DIR = Join-Path $Project 'artifacts\qa\windows'
if (!$WindowStateOnly) {
  & $node (Join-Path $Project 'scripts\qa-windows.mjs')
  if($LASTEXITCODE -ne 0) { throw 'Windows Playwright checks failed' }
}
$ErrorActionPreference = 'Continue'
& $node (Join-Path $Project 'scripts\qa-windows-window-state.mjs')
$ErrorActionPreference = 'Stop'
if($LASTEXITCODE -ne 0) { throw 'Windows window persistence checks failed' }
