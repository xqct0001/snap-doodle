$ErrorActionPreference = 'Stop'

$repoRoot = Resolve-Path (Join-Path $PSScriptRoot '..')
$outputDir = Join-Path $repoRoot 'miniprogram\assets\style-covers'
$tempJson = Join-Path $env:TEMP 'snapdoodle-style-catalog.json'

New-Item -ItemType Directory -Force -Path $outputDir | Out-Null

Push-Location $repoRoot
try {
  node -e "const prompts=require('./cloudfunctions/api/prompts'); process.stdout.write(JSON.stringify(prompts.getDisplayCatalog()));" | Out-File -FilePath $tempJson -Encoding utf8
} finally {
  Pop-Location
}

$catalog = Get-Content $tempJson -Raw | ConvertFrom-Json

Add-Type -AssemblyName System.Drawing

function New-GradientBrush {
  param(
    [System.Drawing.Rectangle]$Rect,
    [string]$StartColor,
    [string]$EndColor
  )

  return New-Object System.Drawing.Drawing2D.LinearGradientBrush(
    $Rect,
    [System.Drawing.ColorTranslator]::FromHtml($StartColor),
    [System.Drawing.ColorTranslator]::FromHtml($EndColor),
    45
  )
}

function New-RoundedPath {
  param(
    [float]$X,
    [float]$Y,
    [float]$Width,
    [float]$Height,
    [float]$Radius
  )

  $path = New-Object System.Drawing.Drawing2D.GraphicsPath
  $diameter = $Radius * 2
  $path.AddArc($X, $Y, $diameter, $diameter, 180, 90)
  $path.AddArc($X + $Width - $diameter, $Y, $diameter, $diameter, 270, 90)
  $path.AddArc($X + $Width - $diameter, $Y + $Height - $diameter, $diameter, $diameter, 0, 90)
  $path.AddArc($X, $Y + $Height - $diameter, $diameter, $diameter, 90, 90)
  $path.CloseFigure()
  return $path
}

foreach ($category in $catalog.categories) {
  foreach ($style in $category.styles) {
    $bitmap = New-Object System.Drawing.Bitmap 900, 1200
    $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
    $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $graphics.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::ClearTypeGridFit

    $theme = $style.previewTheme
    if (-not $theme) {
      $theme = @{ start = '#FFE0EC'; end = '#FFF6FA'; accent = '#FF6B9D'; ink = '#2C2430' }
    }

    $backgroundRect = New-Object System.Drawing.Rectangle 0, 0, 900, 1200
    $brush = New-GradientBrush -Rect $backgroundRect -StartColor $theme.start -EndColor $theme.end
    $graphics.FillRectangle($brush, $backgroundRect)

    $accent = [System.Drawing.ColorTranslator]::FromHtml($theme.accent)
    $ink = [System.Drawing.ColorTranslator]::FromHtml($theme.ink)
    $softWhite = [System.Drawing.Color]::FromArgb(220, 255, 255, 255)
    $outlinePen = New-Object System.Drawing.Pen $softWhite, 8

    $pillBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(218, 255, 255, 255))
    $pillPath = New-RoundedPath -X 60 -Y 60 -Width 180 -Height 64 -Radius 24
    $graphics.FillPath($pillBrush, $pillPath)

    $badgeFont = New-Object System.Drawing.Font 'Segoe UI', 20, ([System.Drawing.FontStyle]::Bold)
    $titleFont = New-Object System.Drawing.Font 'Segoe UI', 36, ([System.Drawing.FontStyle]::Bold)
    $bodyFont = New-Object System.Drawing.Font 'Segoe UI', 18, ([System.Drawing.FontStyle]::Regular)
    $smallFont = New-Object System.Drawing.Font 'Segoe UI', 16, ([System.Drawing.FontStyle]::Regular)

    $textBrush = New-Object System.Drawing.SolidBrush $ink
    $accentBrush = New-Object System.Drawing.SolidBrush $accent
    $whiteBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::White)

    if ($category.icon) {
      $badgeText = [string]$category.icon
    } else {
      $badgeText = [string]$category.categoryId.ToUpper()
    }
    $graphics.DrawString($badgeText, $badgeFont, $textBrush, 86, 78)

    $framePath = New-RoundedPath -X 60 -Y 160 -Width 780 -Height 700 -Radius 40
    $graphics.DrawPath($outlinePen, $framePath)

    $circleBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(52, $accent.R, $accent.G, $accent.B))
    $graphics.FillEllipse($circleBrush, 520, 300, 240, 240)
    $graphics.FillEllipse($circleBrush, 140, 520, 170, 170)
    $graphics.FillEllipse($circleBrush, 620, 560, 110, 110)

    $title = if ($style.name.en) { [string]$style.name.en } else { [string]$style.styleId }
    $tag = if ($style.tags -and $style.tags.Count -gt 0) { [string]$style.tags[0] } else { [string]$category.name.zh }
    $desc = if ($style.description) { [string]$style.description } else { 'AI style preset preview' }

    $graphics.DrawString($title, $titleFont, $textBrush, (New-Object System.Drawing.RectangleF 80, 900, 740, 120))
    $graphics.DrawString($desc, $bodyFont, $textBrush, (New-Object System.Drawing.RectangleF 80, 988, 740, 96))
    $graphics.DrawString("Tag: $tag", $smallFont, $accentBrush, 82, 1100)
    $graphics.DrawString('Managed style cover', $smallFont, $whiteBrush, 610, 1120)

    $outputFile = Join-Path $outputDir "$($style.styleId).png"
    $bitmap.Save($outputFile, [System.Drawing.Imaging.ImageFormat]::Png)

    $pillPath.Dispose()
    $framePath.Dispose()
    $brush.Dispose()
    $outlinePen.Dispose()
    $pillBrush.Dispose()
    $badgeFont.Dispose()
    $titleFont.Dispose()
    $bodyFont.Dispose()
    $smallFont.Dispose()
    $textBrush.Dispose()
    $accentBrush.Dispose()
    $whiteBrush.Dispose()
    $circleBrush.Dispose()
    $graphics.Dispose()
    $bitmap.Dispose()
  }
}

Remove-Item $tempJson -ErrorAction SilentlyContinue
