$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$dataDir = Join-Path $root "data"

New-Item -ItemType Directory -Force -Path $dataDir | Out-Null

$searchRoots = @(
  $dataDir,
  (Join-Path $env:USERPROFILE "Downloads"),
  (Join-Path $env:USERPROFILE "Desktop"),
  (Join-Path $env:USERPROFILE "Documents")
) | Where-Object { $_ -and (Test-Path $_) } | Select-Object -Unique

function Find-LatestMatch {
  param(
    [string]$FileName
  )

  $matches = @()
  foreach ($rootPath in $searchRoots) {
    $matches += Get-ChildItem -Path $rootPath -Recurse -File -Filter $FileName -ErrorAction SilentlyContinue
  }

  return $matches | Sort-Object LastWriteTime -Descending | Select-Object -First 1
}

$standardTargets = @(
  @{ Name = "GeoLite2-City.mmdb"; Pattern = "GeoLite2-City.mmdb" },
  @{ Name = "GeoLite2-ASN.mmdb"; Pattern = "GeoLite2-ASN.mmdb" },
  @{ Name = "GeoLite2-Country.mmdb"; Pattern = "GeoLite2-Country.mmdb" }
)

foreach ($target in $standardTargets) {
  $expectedPath = Join-Path $dataDir $target.Name
  if (Test-Path $expectedPath) {
    continue
  }

  $match = Find-LatestMatch -FileName $target.Pattern

  if ($match) {
    Copy-Item $match.FullName $expectedPath -Force
    Write-Host "Staged $($target.Name) from $($match.FullName)"
  }
}

$packageCandidates = Get-ChildItem -Path $dataDir -Recurse -File |
  Where-Object { $_.Extension -in @('.mmdb', '.dat', '.csv', '.json') } |
  Sort-Object FullName

if ($packageCandidates.Count -eq 0) {
  Write-Warning "No database files found in data/. Add GeoLite2-City.mmdb and GeoLite2-ASN.mmdb to package enrichment data."
  exit 0
}

Write-Host "Database files that will be bundled:"
foreach ($file in $packageCandidates) {
  $relative = $file.FullName.Substring($root.Length + 1)
  Write-Host " - $relative"
}
