# build-desktop.ps1 — 生成《纳英特M4e代码编写系统V3.2.2安装程序.exe》（Electron + NSIS）
# 两阶段流程（绕开 winCodeSign 符号链接解压在本机普通权限下失败的问题）：
#   1) electron-builder --dir 出解包目录
#   2) rcedit（winCodeSign 缓存里现成的）手动嵌图标 + 版本信息
#   3) 自签证书签主程序
#   4) electron-builder --prepackaged 打 NSIS 安装程序
#   5) 给成品安装程序补签
# 关键修复：NSIS 的 license 路径相对 buildResources（desktop\build）解析，
#           服务条款 RTF 必须写到 desktop\build\license.rtf，写错位置会导致打包失败。
# 前置：desktop\ 已 npm install。缓存与临时目录重定向到仓库内 .cache\，不触碰系统目录。
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location (Join-Path $root 'desktop')

$outRoot = Join-Path $root 'dist'
$outDir = Join-Path $outRoot 'desktop'
$cacheRoot = Join-Path $root '.cache'

# 1) 刷新应用本体副本
$appDir = 'app'
if (Test-Path $appDir) { Remove-Item -Recurse -Force $appDir }
New-Item -ItemType Directory -Force -Path "$appDir\assets\css", "$appDir\assets\js\core" | Out-Null
Copy-Item ..\index.html, '..\服务条款.txt', '..\使用指南.docx', '..\算法说明.docx', '..\纳英特M4e代码编写系统V3.2.2.html', '..\README.md' $appDir
Copy-Item ..\assets\css\*.css "$appDir\assets\css"
Copy-Item ..\assets\js\*.js "$appDir\assets\js"
Copy-Item ..\assets\js\core\*.js "$appDir\assets\js\core"
Copy-Item ..\assets\img -Recurse "$appDir\assets\img"

# 2) 服务条款 UTF-8 -> RTF，写入 buildResources（NSIS 从这里取许可页）
$buildRes = Join-Path (Get-Location) 'build'
New-Item -ItemType Directory -Force -Path $buildRes | Out-Null
# 自定义 NSIS 脚本：安装前结束旧进程，避免卸载器文件被占用
Copy-Item (Join-Path $root 'tools\installer.nsh') (Join-Path $buildRes 'installer.nsh') -Force
$text = [System.IO.File]::ReadAllText((Join-Path $root '服务条款.txt'), [System.Text.Encoding]::UTF8)
$sb = New-Object System.Text.StringBuilder
[void]$sb.Append('{\rtf1\ansi\ansicpg936\deff0{\fonttbl{\f0\fnil\fcharset134 Microsoft YaHei;}}\f0\fs22 ')
$prevNewline = $true
foreach ($ch in $text.ToCharArray()) {
    if ($ch -eq "`r") { continue }
    if ($ch -eq "`n") { if (-not $prevNewline) { [void]$sb.Append('\par ') }; $prevNewline = $true; continue }
    $prevNewline = $false
    $code = [int]$ch
    if ($code -in 123, 125, 92) { [void]$sb.Append('\').Append([string]$ch) }
    elseif ($code -lt 128) { [void]$sb.Append([string]$ch) }
    else { [void]$sb.Append('\u').Append($code).Append('?') }
}
[void]$sb.Append('}')
$licensePath = Join-Path $buildRes 'license.rtf'
[System.IO.File]::WriteAllText($licensePath, $sb.ToString(), [System.Text.Encoding]::ASCII)
if (-not (Test-Path $licensePath)) { throw '服务条款 RTF 写入失败' }
Write-Output "许可页已生成: $licensePath ($((Get-Item $licensePath).Length) bytes)"

# 3) 环境：缓存与临时目录指向仓库内 .cache\
New-Item -ItemType Directory -Force -Path "$cacheRoot\tmp", "$cacheRoot\appdata", "$cacheRoot\appdata\Roaming" | Out-Null
$env:TMP = "$cacheRoot\tmp"
$env:TEMP = "$cacheRoot\tmp"
$env:LOCALAPPDATA = "$cacheRoot\appdata"
$env:APPDATA = "$cacheRoot\appdata\Roaming"
$env:ELECTRON_MIRROR = 'https://npmmirror.com/mirrors/electron/'
$env:ELECTRON_BUILDER_BINARIES_MIRROR = 'https://cdn.npmmirror.com/binaries/electron-builder-binaries/'

# 4) 自签代码签名证书（存在则复用）
$cert = Get-ChildItem Cert:\CurrentUser\My -CodeSigningCert -ErrorAction SilentlyContinue |
    Where-Object { $_.Subject -like '*M4e*' } | Select-Object -First 1
if (-not $cert) {
    Write-Output '生成自签代码签名证书...'
    $cert = New-SelfSignedCertificate -Type CodeSigningCert `
        -Subject 'CN=纳英特M4e代码编写系统, O=AlanLumier' `
        -CertStoreLocation Cert:\CurrentUser\My -NotAfter (Get-Date).AddYears(3)
}

# 5) 阶段一：解包目录（直接调 node CLI，避免 npx 包装脚本额外起管道）
$nodeExe = (Get-Command node).Source
& $nodeExe node_modules/electron-builder/cli.js --dir --win --x64 --config.electronDist=node_modules/electron/dist
if ($LASTEXITCODE -ne 0) { throw "electron-builder --dir 失败（exit $LASTEXITCODE）" }

$mainExe = Join-Path $outDir 'win-unpacked\纳英特M4e代码编写系统.exe'
if (-not (Test-Path $mainExe)) { throw "未找到主程序: $mainExe" }

# 6) 嵌图标 + 版本信息（rcedit 来自 winCodeSign 缓存；缺目录时先手动解压跳过 darwin 符号链接）
$cache = Join-Path $cacheRoot 'appdata\electron-builder\Cache\winCodeSign'
$rcedit = Get-ChildItem $cache -Recurse -Filter 'rcedit-x64.exe' -ErrorAction SilentlyContinue |
    Select-Object -First 1 -ExpandProperty FullName
if (-not $rcedit) {
    $za = (Resolve-Path 'node_modules\7zip-bin\win\x64\7za.exe').Path
    $arch = Get-ChildItem $cache -Filter '*.7z' -ErrorAction SilentlyContinue | Select-Object -First 1
    if (-not $arch) { throw 'winCodeSign 缓存缺失且无压缩包可解压，请联网重跑' }
    $dir = Join-Path $cache ([System.IO.Path]::GetFileNameWithoutExtension($arch.Name))
    & $za x $arch.FullName "-o$dir" -y "-xr!darwin" "-xr!linux" | Out-Null
    $rcedit = Join-Path $dir 'rcedit-x64.exe'
    if (-not (Test-Path $rcedit)) { throw 'rcedit 解压失败' }
}
& $rcedit $mainExe --set-icon (Join-Path $root 'tools\icon.ico') `
    --set-version-string 'FileDescription' '纳英特M4e代码编写系统' `
    --set-version-string 'ProductName' '纳英特M4e代码编写系统' `
    --set-version-string 'CompanyName' 'AlanLumier' `
    --set-version-string 'LegalCopyright' 'Copyright (C) 2026 AlanLumier' `
    --set-file-version '3.2.0' --set-product-version '3.2.0' | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'rcedit 嵌图标失败' }

# 7) 签主程序（自签证书链不受信任属正常，句柄已嵌入即算成功）
$r = Set-AuthenticodeSignature -FilePath $mainExe -Certificate $cert
Write-Output "主程序签名: $($r.Status) cert=$([bool]$r.SignerCertificate)"

# 8) 阶段二：NSIS 安装程序（基于已处理的解包目录）
& $nodeExe node_modules/electron-builder/cli.js --prepackaged (Join-Path $outDir 'win-unpacked') --win --x64
if ($LASTEXITCODE -ne 0) { throw "electron-builder --prepackaged 失败（exit $LASTEXITCODE）" }

$installer = Get-ChildItem (Join-Path $outDir '*安装程序*.exe') | Select-Object -First 1
if (-not $installer) { throw '未生成安装程序' }

# 9) 成品补签，并复制一份到仓库根目录，方便直接双击安装
$r2 = Set-AuthenticodeSignature -FilePath $installer.FullName -Certificate $cert
Write-Output "安装程序签名: $($r2.Status) cert=$([bool]$r2.SignerCertificate)"

$rootCopy = Join-Path $root $installer.Name
Copy-Item $installer.FullName $rootCopy -Force
Write-Output "安装程序已复制到根目录: $rootCopy"

Get-Item $installer.FullName | Select-Object FullName, Length
Write-Output 'OK: 安装程序已生成（含图标、版本信息、自签名、服务条款许可页）。'
