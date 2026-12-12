# trust-publisher.ps1 — 把本项目的自签发布者证书加入当前用户的信任存储
# 作用：安装包/主程序的“未知发布者”变为证书上的名称（AlanLumier / 纳英特M4e代码编写系统）。
# 不需要管理员权限，但 Windows 会弹出一次安全警告，需点「是」。
$ErrorActionPreference = 'Stop'
$cer = Join-Path $PSScriptRoot 'm4e-codesign.cer'
if (-not (Test-Path $cer)) { throw "缺少证书文件: $cer" }

Write-Output '正在导入到「受信任的根证书颁发机构」...'
Import-Certificate -FilePath $cer -CertStoreLocation Cert:\CurrentUser\Root | Out-Null

Write-Output '正在导入到「受信任的发布者」...'
Import-Certificate -FilePath $cer -CertStoreLocation Cert:\CurrentUser\TrustedPublisher | Out-Null

$cert = Get-ChildItem Cert:\CurrentUser\My -CodeSigningCert | Where-Object { $_.Subject -like '*M4e*' } | Select-Object -First 1
if ($cert) {
    Write-Output "当前发布者证书: $($cert.Subject)"
    Write-Output "指纹: $($cert.Thumbprint)"
}
Write-Output '完成。重新运行安装程序时，发布者应显示为证书名称。'
