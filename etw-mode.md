# ETW event mode (MVP+): Net Atlas

This document extends Net Atlas with a real time event capture mode using **ETW (Event Tracing for Windows)**.

Polling `Get-NetTCPConnection` and `Get-NetUDPEndpoint` is a good MVP, but it misses:
- short lived connections
- DNS mappings (hostname to IP) that explain which service a connection is actually targeting

ETW event mode addresses this by subscribing to ETW providers and streaming structured events to the app. ETW is the built-in Windows tracing facility for user mode and kernel mode events. Microsoft describes ETW as a mechanism to trace events raised by applications and drivers, and it can be enabled and disabled dynamically.  
Sources: see `sources.md`.

## Mode selection

The app supports two acquisition modes:

- `poll` (default): PowerShell snapshot polling every N ms
- `etw` (optional): ETW streaming collector

If ETW mode cannot start due to permission or missing dependencies, the app must fall back to `poll` mode and show a clear explanation.

## Security and privacy

ETW mode MUST:
- not capture packet payloads
- capture only metadata needed for attribution and DNS correlation

## Expected privileges

Starting some ETW sessions, especially kernel sessions for network events, commonly requires administrative privileges. The app must detect insufficient privilege and degrade gracefully.  
Sources: see `sources.md`.

## Provider set

The ETW collector should attempt to subscribe to:

### Kernel provider (recommended)
Enable kernel keywords:
- Process
- ImageLoad (optional)
- NetworkTCPIP (or equivalent network keyword set supported by TraceEvent)

This provides process start events and TCP connection style events with PID correlation.

### DNS client provider
Subscribe to the Windows DNS client ETW provider for query and response style events.

Implementation should not hardcode a single event id. Instead:
- enable the provider at Informational level
- parse event payload fields defensively, by name, because payload structure can vary by Windows version

## Output format

ETW collector emits newline delimited JSON (NDJSON) to stdout. Each line is one event.

Schema: `schemas/etw-event.schema.json`.

Events include at minimum:

### dns_query
- ts (ISO8601 UTC)
- pid
- processName (best effort)
- queryName
- queryType (A, AAAA, SRV, etc) when available
- result (unknown at query time)

### dns_response
- ts
- pid
- queryName
- queryType when available
- answers: list of IPs and TTL when available
- status (success or error code)

### tcp_connect
- ts
- pid
- localAddress, localPort
- remoteAddress, remotePort
- direction (outbound)
- protocol = tcp

Optional events:
- tcp_accept (inbound accept)
- udp_send or udp_endpoint (if available and low noise)

## Correlation rules inside the app

The Electron main process maintains an in-memory correlation cache:

- DNS cache:
  key: queryName + queryType
  value: answers + ts
  expiry: TTL if present else a default of 5 minutes

- Connection to hostname attachment:
  When a connection appears to a remote IP, try to map that IP to the most recent DNS answer from any process, and also by the same PID when available.

The UI should show hostname as:
- strong match: resolved by same PID in last 60 seconds
- weak match: resolved by any PID in last 5 minutes

## Performance guidance

- Default ETW session buffer size should be conservative, with a bounded queue in the Node main process.
- Apply backpressure by dropping low priority events if the renderer is slow.
- Provide a toggle to disable DNS capture if CPU is constrained.

## Developer workflow

### Build ETW collector
- located at `collector-etw/NetAtlas.EtwCollector`
- built as self-contained for Windows x64, output `collector-etw/bin/collector-etw.exe`
- bundled into Electron resources on `npm run dist:portable`

### Run in dev
- `npm run dev:etw` runs the app with ETW mode enabled.
