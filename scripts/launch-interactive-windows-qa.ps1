param([string]$Project = [System.IO.Path]::GetDirectoryName($PSScriptRoot), [switch]$WindowStateOnly)
$ErrorActionPreference = 'Stop'
$root = Join-Path $env:LOCALAPPDATA 'VeggieLinkDev'
New-Item -ItemType Directory -Force $root | Out-Null
$runner = Join-Path $root 'interactive-qa.ps1'
$taskName = 'VeggieLink-InteractiveQA'
'RUNNING' | Set-Content (Join-Path $root 'interactive-qa-result.txt')
# WSL interop starts Windows programs in Session 0. WebView2 needs the user's interactive desktop.
$body = @'
param([string]$Project, [switch]$WindowStateOnly)
$ErrorActionPreference = 'Stop'
$root = Join-Path $env:LOCALAPPDATA 'VeggieLinkDev'
$env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = '--remote-debugging-port=9222'
$env:WEBVIEW2_USER_DATA_FOLDER = Join-Path $root 'qa-webview-profile'
$statePath = Join-Path ([Environment]::GetFolderPath('ApplicationData')) 'com.veggielink.game\window-state.json'
$originalState = if (Test-Path $statePath) { [IO.File]::ReadAllBytes($statePath) } else { $null }
$app = $null
try {
  $app = Start-Process (Join-Path $root 'app\veggie-link.exe') -PassThru -RedirectStandardError (Join-Path $root 'interactive-app-error.log')
  Start-Sleep -Seconds 3
  & (Join-Path $Project 'scripts\qa-windows-native.ps1') -Project $Project -WindowStateOnly:$WindowStateOnly *> (Join-Path $root 'interactive-qa.log')
  'PASS' | Set-Content (Join-Path $root 'interactive-qa-result.txt')
} catch {
  $_ | Out-String | Set-Content (Join-Path $root 'interactive-qa-error.txt')
  'FAIL' | Set-Content (Join-Path $root 'interactive-qa-result.txt')
} finally {
  if ($app -and !$app.HasExited) { $app.CloseMainWindow() | Out-Null }
  if ($app -and !$app.HasExited) { $app.WaitForExit(10000) | Out-Null }
  if ($null -ne $originalState) { [IO.File]::WriteAllBytes($statePath, [byte[]]$originalState) }
  elseif (Test-Path $statePath) { Remove-Item $statePath }
}
'@
$body | Set-Content -Encoding UTF8 $runner
$user = (Get-CimInstance Win32_ComputerSystem).UserName
if (!$user) { throw 'No interactive Windows user is logged in' }
$Project = (Resolve-Path -LiteralPath $Project).ProviderPath
$arguments = "-NoProfile -ExecutionPolicy Bypass -File `"$runner`" -Project `"$Project`""
if ($WindowStateOnly) { $arguments += ' -WindowStateOnly' }
$action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument $arguments
$principal = New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Limited
$settings = New-ScheduledTaskSettingsSet -ExecutionTimeLimit (New-TimeSpan -Minutes 5)
Register-ScheduledTask -TaskName $taskName -Action $action -Principal $principal -Settings $settings -Force | Out-Null
Start-ScheduledTask -TaskName $taskName
Write-Output "TASK=$taskName"
Write-Output "USER=$user"
