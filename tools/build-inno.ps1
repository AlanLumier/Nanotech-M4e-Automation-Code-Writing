# build-inno.ps1 — 用 Inno Setup 6 生成安装程序（需先安装 Inno Setup）
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$iscc = @(
  'C:\Program Files (x86)\Inno Setup 6\ISCC.exe',
  'C:\Program Files\Inno Setup 6\ISCC.exe'
) | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $iscc) { throw '未找到 ISCC.exe，请先安装 Inno Setup 6：https://jrsoftware.org/isdl.php' }
if (-not (Test-Path (Join-Path $root 'dist\desktop\win-unpacked\纳英特M4e代码编写系统.exe'))) {
  throw '缺少 Electron 载荷，请先运行 tools\build-desktop.ps1'
}
& $iscc (Join-Path $root 'tools\m4e.iss')
if ($LASTEXITCODE -ne 0) { throw "ISCC 编译失败（exit $LASTEXITCODE）" }
$out = Join-Path $root 'dist\纳英特M4e代码编写系统安装程序.exe'
Copy-Item $out (Join-Path $root '纳英特M4e代码编写系统安装程序.exe') -Force
Get-Item $out | Select-Object FullName, Length