param([string]$Project = [System.IO.Path]::GetDirectoryName($PSScriptRoot))
$ErrorActionPreference = 'Stop'
$script = (Resolve-Path -LiteralPath (Join-Path $Project 'scripts\start-windows-emulator.ps1')).ProviderPath
$action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -ExecutionPolicy Bypass -File `"$script`""
$user = (Get-CimInstance Win32_ComputerSystem).UserName
if (!$user) { throw 'No interactive Windows user is logged in' }
$principal = New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Limited
Register-ScheduledTask -TaskName VeggieLink-EmulatorQA -Action $action -Principal $principal -Force | Out-Null
Start-ScheduledTask -TaskName VeggieLink-EmulatorQA
Write-Output 'After QA, stop the emulator with adb emu kill and unregister VeggieLink-EmulatorQA.'
