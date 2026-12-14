param([string]$Project = [System.IO.Path]::GetDirectoryName($PSScriptRoot))
$ErrorActionPreference = "Stop"
$root = Join-Path $env:LOCALAPPDATA 'VeggieLinkDev'
$sdk = Join-Path $root 'android-sdk'
$avds = Join-Path $root 'avd'
New-Item -ItemType Directory -Force $sdk, $avds | Out-Null
if (!(Test-Path (Join-Path $sdk 'emulator\emulator.exe'))) { Expand-Archive -Force -LiteralPath (Join-Path $Project '.tools\downloads\emulator-windows.zip') -DestinationPath $sdk }
if (!(Test-Path (Join-Path $sdk 'platform-tools\adb.exe'))) { Expand-Archive -Force -LiteralPath (Join-Path $Project '.tools\downloads\platform-tools-windows.zip') -DestinationPath $sdk }
$imageDir = Join-Path $sdk 'system-images\android-36\google_apis'
New-Item -ItemType Directory -Force $imageDir | Out-Null
# PowerShell Expand-Archive cannot extract the large system.img. Extract this ZIP with WSL unzip first.
if (!(Test-Path (Join-Path $imageDir 'x86_64\system.img'))) { throw "Extract .tools/downloads/android16-x86_64.zip with WSL unzip into $imageDir first (system.img exceeds Expand-Archive's file size limit)." }
$device = Join-Path $avds 'veggie-android16.avd'
New-Item -ItemType Directory -Force $device | Out-Null
@"
avd.ini.encoding=UTF-8
path=$device
target=android-36
"@ | Set-Content -Encoding ASCII (Join-Path $avds 'veggie-android16.ini')
@"
AvdId=veggie-android16
avd.ini.displayname=Veggie Link Android 16
abi.type=x86_64
hw.cpu.arch=x86_64
hw.cpu.ncore=2
hw.ramSize=2048
hw.gpu.enabled=yes
hw.gpu.mode=auto
hw.lcd.width=1080
hw.lcd.height=1920
hw.lcd.density=420
hw.keyboard=yes
hw.mainKeys=no
hw.audioInput=no
hw.audioOutput=no
disk.dataPartition.size=2G
image.sysdir.1=system-images\android-36\google_apis\x86_64\
tag.id=google_apis
tag.display=Google APIs
target=android-36
vm.heapSize=256
showDeviceFrame=no
fastboot.forceColdBoot=yes
PlayStore.enabled=false
"@ | Set-Content -Encoding ASCII (Join-Path $device 'config.ini')
$env:ANDROID_HOME = $sdk
$env:ANDROID_AVD_HOME = $avds
& (Join-Path $sdk 'emulator\emulator.exe') -accel-check
Write-Output "SDK=$sdk"
Write-Output "AVD=$avds"
