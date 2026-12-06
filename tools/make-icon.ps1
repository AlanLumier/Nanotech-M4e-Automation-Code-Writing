# make-icon.ps1 — 用页面 favicon 造型（深灰圆角底 + 白色 N 形折线）渲染 4 个尺寸 PNG
Add-Type -AssemblyName System.Drawing
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$outDir = Join-Path $root 'tools\icon_png'
if (Test-Path $outDir) { Remove-Item -Recurse -Force $outDir }
New-Item -ItemType Directory -Force -Path $outDir | Out-Null

function New-IconBitmap([int]$px) {
    $bmp = New-Object System.Drawing.Bitmap($px, $px, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.Clear([System.Drawing.Color]::Transparent)
    $s = $px / 32.0
    # 圆角方形底（SVG: rect 32 rx8 fill #111827）
    $d = 16.0 * $s
    $path = New-Object System.Drawing.Drawing2D.GraphicsPath
    $path.AddArc(0.0, 0.0, $d, $d, 180.0, 90.0) | Out-Null
    $path.AddArc([double]($px - $d), 0.0, $d, $d, 270.0, 90.0) | Out-Null
    $path.AddArc([double]($px - $d), [double]($px - $d), $d, $d, 0.0, 90.0) | Out-Null
    $path.AddArc(0.0, [double]($px - $d), $d, $d, 90.0, 90.0) | Out-Null
    $path.CloseFigure()
    $brush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 17, 24, 39))
    $g.FillPath($brush, $path)
    $brush.Dispose()
    # N 形折线（SVG: M11 21 V13 l10 8 v-8，白 2.6 圆头）
    $pen = New-Object System.Drawing.Pen([System.Drawing.Color]::White, [single](2.6 * $s))
    $pen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
    $pen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
    $pen.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round
    $pts = @(
        [System.Drawing.PointF]::new([single](11 * $s), [single](21 * $s)),
        [System.Drawing.PointF]::new([single](11 * $s), [single](13 * $s)),
        [System.Drawing.PointF]::new([single](21 * $s), [single](21 * $s)),
        [System.Drawing.PointF]::new([single](21 * $s), [single](13 * $s))
    )
    $g.DrawLines($pen, $pts)
    $pen.Dispose()
    $g.Dispose()
    return $bmp
}

foreach ($size in @(256, 48, 32, 16)) {
    $bmp = New-IconBitmap $size
    $bmp.Save((Join-Path $outDir "icon-$size.png"), [System.Drawing.Imaging.ImageFormat]::Png)
    $bmp.Dispose()
    "png $size ok"
}
