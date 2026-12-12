# install-local.ps1 — 本机安装助手：解除锁定、清理旧进程/旧目录、添加 Defender 排除并启动安装程序
# 用法：右键「使用 PowerShell 运行」，或在终端执行：
#   powershell -ExecutionPolicy Bypass -File tools\install-local.ps1
$ErrorActionPreference = 'Stop'
$installer = Join-Path (Split-Path -Parent $PSScriptRoot) '纳英特M4e代码编写系统V3.1安装程序.exe'
if (-not (Test-Path $installer)) { throw "未找到安装程序: $installer" }

Write-Output '1/4 解除文件锁定（去掉“来自 Internet”标记）...'
Unblock-File -Path $installer

Write-Output '2/4 结束旧版主程序与卸载器...'
Get-Process -ErrorAction SilentlyContinue |
    Where-Object { $_.ProcessName -like '*纳英特*' -or $_.ProcessName -like 'Uninstall*' } |
    Stop-Process -Force -ErrorAction SilentlyContinue

Write-Output '3/4 清理残留安装目录...'
$dir = Join-Path $env:LOCALAPPDATA 'Programs\nanotech-m4e-code-writer'
if (Test-Path $dir) { Remove-Item $dir -Recurse -Force -ErrorAction SilentlyContinue }

Write-Output '4/4 尝试添加 Defender 排除项并启动安装程序...'
try {
    Add-MpPreference -ExclusionPath (Split-Path -Parent $installer) -ErrorAction Stop
    Write-Output '已把安装包所在目录加入 Defender 排除项。'
} catch {
    Write-Output '未能自动添加排除项（需要管理员权限）：可在「Windows 安全中心 → 病毒和威胁防护 → 排除项」手动添加。'
}

Start-Process -FilePath $installer
Write-Output '安装程序已启动；如果出现 SmartScreen 提示，点「更多信息 → 仍要运行」。'
