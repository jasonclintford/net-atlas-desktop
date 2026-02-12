# Design: Net Atlas

## Architecture overview

Net Atlas is split into three layers:

1) Collector (PowerShell)
- Captures live TCP and UDP endpoints with OwningProcess PID.
- Captures per-PID process metadata (path, command line, start time) via CIM.
- Emits a single JSON document to stdout.

2) Main process (Node, Electron)
- Spawns collector at an interval (polling mode MVP).
- Normalises and validates collector output against a JSON schema.
- Groups connections by executable path.
- Applies enrichment (GeoIP, ASN, DNS if enabled).
- Exposes a typed IPC API to the renderer.

3) Renderer (React)
- Presents process groups, live connections, aggregated endpoints, and endpoint details.
- Triggers exports via main process.

## Data model

See `schemas/collector-output.schema.json`.

Key domain concepts:
- ProcessInstance: PID-scoped runtime info
- ExecutableGroup: set of ProcessInstances with same executable path
- Connection: TCP connection or UDP endpoint row
- RemoteEndpoint: remote IP + observed ports + protocol set + enrichment

## Polling strategy (MVP)

- Default polling interval: 1500 ms
- Backoff when errors occur (permissions, cmdlets missing).
- Debounce UI updates to avoid excessive re-rendering.

## Enrichment strategy

- GeoIP and ASN are optional, loaded from mmdb files if present.
- DNS PTR lookups are optional, performed asynchronously with caching.

## Error handling

- If collector fails, surface:
  - last error
  - recommended fix (run as admin if necessary)
- Missing mmdb files:
  - show “GeoIP not configured” banner with link to `build.md`.

## Security posture

- No packet capture.
- No keystroke, screen, or filesystem surveillance.
- Avoid sending collected data anywhere by default.


## ETW event mode (MVP+)

See `etw-mode.md`. In this mode, the main process spawns the ETW collector and ingests NDJSON events, then merges them with the polling model for a unified UI and export.
