$ErrorActionPreference = 'Stop'

$repoRoot = Resolve-Path (Join-Path $PSScriptRoot '..')
$sourceDir = Join-Path $repoRoot 'output\style-covers-mini'

if (-not (Test-Path $sourceDir)) {
  throw "Source directory not found: $sourceDir"
}

$files = Get-ChildItem -Path $sourceDir -File -Filter *.jpg | Sort-Object Name
if (-not $files.Count) {
  throw "No JPG files found in $sourceDir"
}

foreach ($file in $files) {
  $cloudPath = "style-covers/$($file.Name)"
  Write-Host "upload $($file.Name) -> $cloudPath"
  tcb storage upload $file.FullName $cloudPath
  if ($LASTEXITCODE -ne 0) {
    throw "Upload failed for $($file.Name)"
  }
}
