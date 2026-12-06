# build-desktop.ps1 — 生成《纳英特M4e代码编写系统V3.1安装程序.exe》（Electron + NSIS）
# 前置：desktop\ 已完成 npm install（electron / electron-builder）
# 说明：打包全程把 TMP/TEMP 与缓存重定向到 dist\ 内，避开杀软对系统目录写入的拦截。
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location (Join-Path $root 'desktop')

# 1) 刷新应用本体副本（源码有改动时重新拷贝）
$appDir = 'app'
if (Test-Path $appDir) { Remove-Item -Recurse -Force $appDir }
New-Item -ItemType Directory -Force -Path "$appDir\assets\css", "$appDir\assets\js\core" | Out-Null
Copy-Item ..\index.html, ..\more.html, ..\服务条款.txt, ..\使用指南.docx, ..\算法说明.docx, ..\纳英特M4e代码编写系统V3.1.html $appDir
Copy-Item ..\assets\css\*.css "$appDir\assets\css"
Copy-Item ..\assets\js\*.js "$appDir\assets\js"
Copy-Item ..\assets\js\core\*.js "$appDir\assets\js\core"

# 2) 服务条款 UTF-8 -> RTF（NSIS 许可页用，全字符转义避免编码问题）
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

# 3) 编译安装包（缓存与临时目录全部指向 dist\）
$proj = Join-Path $root 'dist'
New-Item -ItemType Directory -Force -Path "$proj\tmp", "$proj\appdata" | Out-Null
$env:TMP = "$proj\tmp"
$env:TEMP = "$proj\tmp"
$env:LOCALAPPDATA = "$proj\appdata"
$env:APPDATA = "$proj\appdata\Roaming"
New-Item -ItemType Directory -Force -Path $env:APPDATA | Out-Null
$env:ELECTRON_MIRROR = 'https://npmmirror.com/mirrors/electron/'
$env:ELECTRON_BUILDER_BINARIES_MIRROR = 'https://cdn.npmmirror.com/binaries/electron-builder-binaries/'

npx electron-builder --win --x64 --config.electronDist=node_modules/electron/dist
if ($LASTEXITCODE -ne 0) { throw "electron-builder 失败（exit $LASTEXITCODE）" }

$exe = Join-Path $proj 'desktop\纳英特M4e代码编写系统V3.1安装程序.exe'
if (-not (Test-Path $exe)) { throw '未生成安装包' }
Get-Item $exe | Select-Object FullName, Length
Write-Output 'OK: 安装包已生成；双击运行即可看到「条款阅读 -> 选择目录 -> 安装」向导。'
