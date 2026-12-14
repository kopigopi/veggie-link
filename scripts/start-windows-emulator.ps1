$ErrorActionPreference = "Stop"
$root = Join-Path $env:LOCALAPPDATA 'VeggieLinkDev'
$env:ANDROID_HOME = Join-Path $root 'android-sdk'
$env:ANDROID_AVD_HOME = Join-Path $root 'avd'
$emulator = Join-Path $env:ANDROID_HOME 'emulator\emulator.exe'
& $emulator -accel-check
if ($LASTEXITCODE -ne 0) { throw 'Windows Hypervisor Platform must be enabled before accelerated emulator tests.' }
$process = Start-Process -FilePath $emulator -ArgumentList '-avd veggie-android16 -no-window -no-audio -no-boot-anim -no-snapshot -gpu swiftshader -feature -Vulkan -memory 3072 -cores 4 -port 5554' -RedirectStandardOutput (Join-Path $root 'emulator.log') -RedirectStandardError (Join-Path $root 'emulator-error.log') -PassThru
Write-Output "EMULATOR_PID=$($process.Id)"
