# Build and packaging guide: Net Atlas

## Prerequisites

- Windows 10 or 11
- Node.js 20+ (LTS)
- Git
- PowerShell 5.1 or PowerShell 7 (either is acceptable for MVP)

## GeoIP databases (optional)

To enable offline GeoIP and ASN enrichment:

1) Download MaxMind GeoLite2 City and GeoLite2 ASN databases.
2) Place them at:
   - `data/GeoLite2-City.mmdb`
   - `data/GeoLite2-ASN.mmdb`

The app must run without these files, but should show enrichment when present.

Packaging behavior:
- `npm run dist:portable` now stages and bundles all database files found under `data/` (for example `.mmdb`, `.dat`, `.csv`, `.json`) into app resources.
- If `GeoLite2-City.mmdb` or `GeoLite2-ASN.mmdb` are in nested folders inside `data/`, they are normalized to `data/GeoLite2-City.mmdb` and `data/GeoLite2-ASN.mmdb` before packaging.

## Development

- `npm install`
- `npm run dev`

## Tests

- `npm test`

## Portable build

Use electron-builder and build the Windows `portable` target.

- `npm run dist:portable`

Expected result:
- a single portable `.exe` artifact under `dist/`

## Packaging notes

- Use electron-builder `win.target = ["portable"]`.
- Prefer a deterministic artifact name that includes app version and arch.
- Ensure the PowerShell collector script is bundled into the app resources and runnable at runtime.

## Permission notes

Some process paths and command lines require elevated rights. The app must degrade gracefully:
- if a PID metadata lookup fails, show PID and process name, and leave path as “access denied”.
