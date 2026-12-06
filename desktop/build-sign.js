const { execFileSync } = require("child_process");

// 用系统自带 PowerShell Set-AuthenticodeSignature 做自签名（不依赖 winCodeSign 的 signtool）。
// 证书为 tools/build-desktop.ps1 生成的自签证书。自签尽力而为：失败也不阻断打包。
// 整段命令写成单行，避免管道符与分号拼接出错。
module.exports = async function (configuration) {
    const script =
        "$ErrorActionPreference='SilentlyContinue'; " +
        "$c = Get-ChildItem Cert:\\CurrentUser\\My -CodeSigningCert | Where-Object { $_.Subject -like '*M4e*' } | Select-Object -First 1; " +
        "if (-not $c) { Write-Output 'status=no-cert'; exit 0 }; " +
        "$r = Set-AuthenticodeSignature -FilePath $env:M4E_TARGET -Certificate $c; " +
        "Write-Output ('status=' + $r.Status)";
    try {
        const out = execFileSync("powershell", ["-NoProfile", "-Command", script], {
            env: Object.assign({}, process.env, { M4E_TARGET: configuration.file }),
            encoding: "utf8",
            stdio: ["ignore", "pipe", "pipe"],
        });
        console.log("  [sign] " + String(out).trim() + "  " + configuration.file);
    } catch (err) {
        console.log("  [sign] skipped: " + (err.message || err));
    }
};
