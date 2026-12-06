# build-package.ps1 — 生成《纳英特M4e代码编写系统V3.1安装包.exe》
# 流程：整理载荷目录 -> 压缩 -> 以资源内嵌进 C# 安装器 -> csc 编译 -> 自测校验
# 打包产物只在 dist\ 下，运行源文件零改动。
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$build   = 'dist\build'
$payload = "$build\payload"
$exe     = 'dist\纳英特M4e代码编写系统V3.1安装包.exe'
$csc     = Join-Path $env:windir 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'

if (Test-Path $build) { Remove-Item -Recurse -Force $build }
New-Item -ItemType Directory -Force -Path "$payload\assets\css", "$payload\assets\js\core" | Out-Null

# 软件本体（UTF-8 原样，浏览器直接可用）
Copy-Item index.html, more.html, README.md, '服务条款.txt', '使用指南.docx', '算法说明.docx', '纳英特M4e代码编写系统V3.1.html' $payload
Copy-Item assets\css\*.css "$payload\assets\css"
Copy-Item assets\js\*.js "$payload\assets\js"
Copy-Item assets\js\core\*.js "$payload\assets\js\core"

# 卸载脚本面向 cmd（GBK），单独转码进载荷
$gbk = [System.Text.Encoding]::GetEncoding(936)
$uninstallText = [System.IO.File]::ReadAllText((Join-Path $root 'tools\uninstall.bat'))
[System.IO.File]::WriteAllText((Join-Path $root "$payload\uninstall.bat"), $uninstallText, $gbk)

Compress-Archive -Path "$payload\*" -DestinationPath "$build\payload.zip" -CompressionLevel Optimal

# 条款文本以 UTF-8 内嵌，安装界面直接读取展示
Copy-Item '服务条款.txt' "$build\terms.txt"

if (Test-Path $exe) { Remove-Item -Force $exe }
& $csc /nologo /target:winexe /out:$exe `
    /reference:System.Windows.Forms.dll /reference:System.Drawing.dll `
    /reference:System.IO.Compression.dll /reference:System.IO.Compression.FileSystem.dll `
    "/resource:$build\payload.zip,payload.zip" "/resource:$build\terms.txt,terms.txt" `
    'tools\installer\Installer.cs'
if ($LASTEXITCODE -ne 0) { throw "csc 编译失败（exit $LASTEXITCODE）" }

# 自测：静默安装到项目内临时目录（不建快捷方式），核对关键文件与条款可读
$testDir = Join-Path $root 'dist\selftest'
if (Test-Path $testDir) { Remove-Item -Recurse -Force $testDir }
$env:M4E_INSTALL_DIR = $testDir
$env:M4E_NO_SHORTCUT = '1'
try {
    $p = Start-Process -FilePath (Join-Path $root $exe) -ArgumentList '/S' -Wait -PassThru
    if ($p.ExitCode -ne 0) { throw "静默安装退出码 $($p.ExitCode)" }
    $required = @(
        'index.html', 'more.html', '服务条款.txt', 'uninstall.bat',
        'assets\css\app.css', 'assets\js\app.js', 'assets\js\core\state.js'
    )
    foreach ($f in $required) {
        if (-not (Test-Path -LiteralPath (Join-Path $testDir $f))) { throw "安装结果缺少 $f" }
    }
    $termsHead = (Get-Content -LiteralPath (Join-Path $testDir '服务条款.txt') -TotalCount 1 -Encoding UTF8)
    if ($termsHead -notmatch '服务条款') { throw '条款内容校验失败' }
    $count = (Get-ChildItem $testDir -Recurse -File).Count
    Write-Output "SELFTEST PASS: $count files, terms readable"
} finally {
    Remove-Item env:M4E_INSTALL_DIR -ErrorAction SilentlyContinue
    Remove-Item env:M4E_NO_SHORTCUT -ErrorAction SilentlyContinue
    if (Test-Path $testDir) { Remove-Item -Recurse -Force $testDir }
}

Get-Item $exe | Select-Object Name, Length
