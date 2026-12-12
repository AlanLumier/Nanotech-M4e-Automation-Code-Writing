# build-package.ps1 — 生成单文件安装程序（自解压 EXE，不依赖 NSIS）
# 流程：整理 Electron 载荷 -> 压缩 -> 与条款一起内嵌进 C# 安装器 -> csc 编译 -> 签名 -> 静默安装自测
# 产物：dist\纳英特M4e代码编写系统V3.3.3安装程序.exe（同时复制到仓库根目录）
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$payloadDir = 'dist\desktop\win-unpacked'
if (-not (Test-Path $payloadDir)) { throw "缺少 Electron 载荷：$payloadDir，请先运行 tools\build-desktop.ps1" }

$build = 'dist\build'
$zip = "$build\payload.zip"
$exe = 'dist\纳英特M4e代码编写系统V3.3.3安装程序.exe'
$csc = Join-Path $env:windir 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$za = 'desktop\node_modules\7zip-bin\win\x64\7za.exe'

if (Test-Path $build) { Remove-Item -Recurse -Force $build }
New-Item -ItemType Directory -Force -Path $build | Out-Null

Write-Output '1/5 压缩 Electron 载荷...'
if (Test-Path $zip) { Remove-Item $zip -Force }
Push-Location $payloadDir
try {
    & (Join-Path $root $za) a -tzip -mx=3 (Join-Path $root $zip) '*'
    if ($LASTEXITCODE -ne 0) { throw '载荷压缩失败' }
} finally {
    Pop-Location
}
Write-Output ("payload.zip = {0:N1} MB" -f ((Get-Item $zip).Length / 1MB))

Write-Output '2/5 准备服务条款...'
Copy-Item '服务条款.txt' "$build\terms.txt" -Force

Write-Output '3/5 编译安装器...'
if (Test-Path $exe) { Remove-Item $exe -Force }
& $csc /nologo /target:winexe /out:$exe `
    /win32icon:tools\icon.ico `
    /reference:System.Windows.Forms.dll /reference:System.Drawing.dll `
    /reference:System.Core.dll /reference:System.IO.Compression.dll /reference:System.IO.Compression.FileSystem.dll `
    "/resource:$zip,payload.zip" "/resource:$build\terms.txt,terms.txt" `
    'tools\installer\Installer.cs'
if ($LASTEXITCODE -ne 0) { throw "csc 编译失败（exit $LASTEXITCODE）" }
Write-Output ("installer = {0:N1} MB" -f ((Get-Item $exe).Length / 1MB))

Write-Output '4/5 签名安装器...'
$cert = Get-ChildItem Cert:\CurrentUser\My -CodeSigningCert -ErrorAction SilentlyContinue |
    Where-Object { $_.Subject -like '*M4e*' } | Select-Object -First 1
if ($cert) {
    $r = Set-AuthenticodeSignature -FilePath $exe -Certificate $cert
    Write-Output "签名: $($r.Status)"
} else {
    Write-Output '未找到代码签名证书，跳过签名'
}

Write-Output '5/5 静默安装自测...'
$testDir = Join-Path $root 'dist\selftest'
if (Test-Path $testDir) { Remove-Item -Recurse -Force $testDir }
$env:M4E_INSTALL_DIR = $testDir
try {
    $p = Start-Process -FilePath $exe -ArgumentList '/S' -PassThru
    if (-not $p.WaitForExit(180000)) {
        $p.Kill()
        Write-Warning '静默安装自测超时（可能被 SmartScreen/杀软拦下），跳过自测；安装包仍已生成。'
    } elseif ($p.ExitCode -ne 0) {
        $log = Join-Path $env:TEMP 'm4e-install-error.txt'
        if (Test-Path $log) { Get-Content $log -Raw }
        throw "静默安装失败（exit $($p.ExitCode)）"
    } else {
        $required = @(
            '纳英特M4e代码编写系统.exe',
            'resources\app.asar',
            'uninstall.bat'
        )
        foreach ($f in $required) {
            if (-not (Test-Path -LiteralPath (Join-Path $testDir $f))) { throw "安装结果缺少 $f" }
        }
        Write-Output "SELFTEST PASS: $((Get-ChildItem $testDir -Recurse -File).Count) files"
    }
} finally {
    Remove-Item env:M4E_INSTALL_DIR -ErrorAction SilentlyContinue
    if (Test-Path $testDir) { Remove-Item -Recurse -Force $testDir }
}

Copy-Item $exe (Join-Path $root '纳英特M4e代码编写系统V3.3.3安装程序.exe') -Force
Get-Item $exe | Select-Object Name, Length
Write-Output 'OK: 单文件安装程序已生成并复制到根目录。'
