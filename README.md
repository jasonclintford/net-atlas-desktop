# Net Atlas

Net Atlas is a Windows desktop app that maps running processes to their network activity.

It provides:
- Executable groups with process count, SHA-256 hash, and signature metadata
- Live TCP/UDP connection views
- Session endpoint aggregation (first seen / last seen)
- Offline GeoIP + ASN enrichment from local MMDB databases
- Task-manager style `Network Processes` tab for all network-active processes
- JSON and CSV exports
- Optional ETW collector build and packaging support

## Screens and Views

- `Executable Details` tab:
  - Process groups by executable path
  - Live per-connection rows
  - Aggregated remote endpoints with enrichment
- `Network Processes` tab:
  - All processes with active endpoints in the snapshot
  - Connection counts (total/TCP/UDP), unique remote IP count, signature, publisher

## Prerequisites

- Windows 10/11
- Node.js 20+ and npm
- PowerShell 5.1+ or PowerShell 7+
- .NET 8 SDK (required for ETW collector build and portable packaging)

## Quick Start

1. Install dependencies:

```powershell
npm install
```

2. Run in development mode:

```powershell
npm run dev
```

3. Run tests:

```powershell
npm test
```

## GeoIP / ASN Database Setup (Optional)

Net Atlas reads offline MMDB files from `data/`.

Expected file names:
- `data/GeoLite2-City.mmdb`
- `data/GeoLite2-ASN.mmdb`
- `data/GeoLite2-Country.mmdb` (optional)

Helper script:

```powershell
npm run prepare:data
```

What it does:
- Ensures `data/` exists
- Auto-stages matching MMDB files from common locations (`data/`, `Downloads`, `Desktop`, `Documents`) into expected filenames when found
- Prints the exact database files that will be bundled

## Build and Package

Build app source:

```powershell
npm run build
```

Build ETW collector only:

```powershell
npm run build:etw
```

Build portable Windows executable:

```powershell
npm run dist:portable
```

Output artifact:
- `release/NetAtlas-<version>-x64.exe`

## ETW Collector Notes

ETW artifacts are built from:
- `collector-etw/NetAtlas.EtwCollector`

Packaging includes:
- `resources/collector-etw/collector-etw.exe`

If ETW cannot start (for example due to missing privileges), the app should fall back to polling mode.

## Repository Layout

- `src/main/` Electron main process, collector orchestration, grouping, export, enrichment
- `src/preload/` secure IPC bridge
- `src/renderer/` React UI
- `src/shared/` shared TypeScript models
- `collector/` PowerShell polling collector
- `collector-etw/` .NET ETW streaming collector source
- `schemas/` JSON schemas for collector/ETW event formats
- `tests/` unit tests
- `scripts/` build helper scripts

## Common Issues

- `npm` blocked by PowerShell script policy:
  - Use `npm.cmd` in PowerShell, or adjust execution policy for your environment.

- `dotnet` not found after install:
  - Open a new terminal so PATH refreshes.

- Missing GeoIP data in app:
  - Verify `data/GeoLite2-City.mmdb` and `data/GeoLite2-ASN.mmdb` exist.

## Security and Privacy

- No packet payload capture
- Local processing by default
- Optional enrichment and optional ETW mode

## License

See `LICENSE.md`.
