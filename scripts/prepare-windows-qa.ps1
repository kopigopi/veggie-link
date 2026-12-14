param([string]$Project = [System.IO.Path]::GetDirectoryName($PSScriptRoot))
$ErrorActionPreference = "Stop"
$root = Join-Path $env:LOCALAPPDATA 'VeggieLinkDev'
New-Item -ItemType Directory -Force $root | Out-Null
$version = (Get-Content -LiteralPath (Join-Path $Project 'src-tauri\tauri.conf.json') -Raw -Encoding UTF8 | ConvertFrom-Json).version
$appDir = Join-Path $root 'app'
New-Item -ItemType Directory -Force $appDir | Out-Null
Copy-Item -Force -LiteralPath (Join-Path $Project "artifacts\veggie-link-$version-windows-x64.exe") -Destination (Join-Path $appDir 'veggie-link.exe')
Write-Output "APP_DIR=$appDir"
