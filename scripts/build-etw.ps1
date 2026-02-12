$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$project = Join-Path $root "collector-etw\NetAtlas.EtwCollector"
$outDir = Join-Path $root "collector-etw\bin"
$outExe = Join-Path $outDir "collector-etw.exe"

$dotnetCmd = Get-Command dotnet -ErrorAction SilentlyContinue
if ($dotnetCmd) {
  $dotnet = $dotnetCmd.Source
} else {
  $fallback = "C:\Program Files\dotnet\dotnet.exe"
  if (Test-Path $fallback) {
    $dotnet = $fallback
  } else {
    throw "dotnet SDK not found. Install .NET 8 SDK and retry."
  }
}

& $dotnet publish $project -c Release -r win-x64 --self-contained true /p:PublishSingleFile=true /p:IncludeNativeLibrariesForSelfExtract=true

$publishExe = Join-Path $project "bin\Release\net8.0\win-x64\publish\NetAtlas.EtwCollector.exe"
if (-not (Test-Path $publishExe)) {
  throw "Expected publish output not found: $publishExe"
}

New-Item -ItemType Directory -Force -Path $outDir | Out-Null
Copy-Item $publishExe $outExe -Force
Write-Host "ETW collector ready at $outExe"
