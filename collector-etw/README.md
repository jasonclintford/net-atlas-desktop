# ETW Collector Build

Project path: `collector-etw/NetAtlas.EtwCollector`

## Goal

Build a small Windows console executable that streams ETW events as NDJSON to stdout.

## Build Commands

Debug:

```powershell
dotnet build collector-etw/NetAtlas.EtwCollector -c Debug
```

Self-contained single-file release:

```powershell
dotnet publish collector-etw/NetAtlas.EtwCollector -c Release -r win-x64 --self-contained true /p:PublishSingleFile=true /p:IncludeNativeLibrariesForSelfExtract=true
```

## Packaging Location

Published output is staged to:
- `collector-etw/bin/collector-etw.exe`

The Electron packaging step bundles it into app resources.

## Runtime Notes

- Kernel ETW network capture usually requires elevation.
- If ETW cannot start, the desktop app should fall back to polling mode.
