# build-desktop.ps1 — 生成《纳英特M4e代码编写系统V3.1安装程序.exe》（Electron + NSIS）
# 两阶段流程（绕开 winCodeSign 符号链接解压在本机普通权限下必然失败的问题）：
#   1) electron-builder --dir 出解包目录
#   2) rcedit（winCodeSign 缓存里现成的）手动嵌图标 + 版本信息
#   3) 自签证书签主程序
#   4) electron-builder --prepackaged 打 NSIS 安装程序（builder 的 sign 钩子尽力签卸载器）
#   5) 给成品安装程序补签
# 前置：desktop\ 已 npm install。全程 TMP/缓存重定向到 dist\，不触碰系统目录。
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location (Join-Path $root 'desktop')
$proj = Join-Path $root 'dist'
$outDir = Join-Path $proj 'desktop4'

# 1) 刷新应用本体副本
$appDir = 'app'
if (Test-Path $appDir) { Remove-Item -Recurse -Force $appDir }
New-Item -ItemType Directory -Force -Path "$appDir\assets\css", "$appDir\assets\js\core" | Out-Null
Copy-Item ..\index.html, ..\more.html, ..\服务条款.txt, ..\使用指南.docx, ..\算法说明.docx, ..\纳英特M4e代码编写系统V3.1.html $appDir
Copy-Item ..\assets\css\*.css "$appDir\assets\css"
Copy-Item ..\assets\js\*.js "$appDir\assets\js"
Copy-Item ..\assets\js\core\*.js "$appDir\assets\js\core"

# 2) 服务条款 UTF-8 -> RTF（NSIS 许可页）
$text = [System.IO.File]::ReadAllText((Join-Path $root '服务条款.txt'), [System.Text.Encoding]::UTF8)
$sb = New-Object System.Text.StringBuilder
[void]$sb.Append('{\rtf1\ansi\deff0{\fonttbl{\f0 Microsoft YaHei;}}\f0\fs22 ')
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
[System.IO.File]::WriteAllText((Join-Path (Get-Location) 'license.rtf'), $sb.ToString(), [System.Text.Encoding]::ASCII)

# 3) 环境：缓存与临时目录全部指向 dist\；镜像源
New-Item -ItemType Directory -Force -Path "$proj\tmp", "$proj\appdata", "$proj\appdata\Roaming" | Out-Null
$env:TMP = "$proj\tmp"
$env:TEMP = "$proj\tmp"
$env:LOCALAPPDATA = "$proj\appdata"
$env:APPDATA = "$proj\appdata\Roaming"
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

# 5) 阶段一：解包目录
npx electron-builder --dir --win --x64 --config.electronDist=node_modules/electron/dist --config.directories.output=$outDir
if ($LASTEXITCODE -ne 0) { throw "electron-builder --dir 失败（exit $LASTEXITCODE）" }

$mainExe = Join-Path $outDir 'win-unpacked\纳英特M4e代码编写系统.exe'
if (-not (Test-Path $mainExe)) { throw "未找到主程序: $mainExe" }

# 6) 嵌图标 + 版本信息（rcedit 来自 winCodeSign 缓存；缺目录时先手动解压跳过 darwin 符号链接）
$cache = Join-Path $proj 'appdata\electron-builder\Cache\winCodeSign'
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
    --set-file-version '3.1.0' --set-product-version '3.1.0' | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'rcedit 嵌图标失败' }

# 7) 签主程序（自签 UnknownError=链不受本机信任，属正常，句柄已嵌入即算成功）
$r = Set-AuthenticodeSignature -FilePath $mainExe -Certificate $cert
Write-Output "主程序签名: $($r.Status) cert=$([bool]$r.SignerCertificate)"

# 8) 阶段二：NSIS 安装程序（基于已处理的解包目录）
npx electron-builder --prepackaged (Join-Path $outDir 'win-unpacked') --win --x64 --config.directories.output=$outDir
if ($LASTEXITCODE -ne 0) { throw "electron-builder --prepackaged 失败（exit $LASTEXITCODE）" }

$installer = Get-ChildItem (Join-Path $outDir '*安装程序*.exe') | Select-Object -First 1
if (-not $installer) { throw '未生成安装程序' }

# 9) 成品补签
$r2 = Set-AuthenticodeSignature -FilePath $installer.FullName -Certificate $cert
Write-Output "安装程序签名: $($r2.Status) cert=$([bool]$r2.SignerCertificate)"

Get-Item $installer.FullName | Select-Object FullName, Length
Write-Output 'OK: 安装程序已生成（含图标、版本信息、自签名）。'
