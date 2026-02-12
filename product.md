# Product requirements: Net Atlas

## User story

On Windows, a user wants to select or observe a running executable and see:

- Which remote IPs it connects to
- What local and remote ports are used
- Whether connections are TCP or UDP
- Where those IPs appear to be located (GeoIP) and which organisation owns them (ASN/org)
- Basic exportable evidence for later analysis

## MUST requirements (MVP)

### Process and executable inventory
- Show a list of running processes grouped by executable path.
- For each executable group, show:
  - executable path
  - process count
  - SHA-256 hash of the executable
  - Authenticode signature status (signed or not) and publisher when available

### Live network view
- Show current TCP connections with:
  - local address, local port
  - remote address, remote port
  - state
  - owning process (PID, name)
- Show UDP endpoints with:
  - local address, local port
  - remote address, remote port when available (or “unknown” when not available)
  - owning process (PID, name)

### Endpoint aggregation
- For a selected executable group, show a deduplicated list of remote endpoints observed:
  - remote IP
  - set of remote ports seen
  - protocols seen
  - first seen, last seen timestamps (within the current app session)

### Enrichment
- Offline GeoIP and ASN enrichment:
  - If `data/GeoLite2-City.mmdb` exists, show country, region, city, approximate lat/long.
  - If `data/GeoLite2-ASN.mmdb` exists, show ASN number and ASN org.
- Enrichment must be cached, and missing databases must not break the app.

### Export
- Export selected executable group view as:
  - JSON (full fidelity, includes raw connections)
  - CSV (flat endpoints table)

### Privacy and safety
- Do not capture payload content.
- Default to local-only processing. Online reputation lookups must be off by default and clearly indicated.

### Packaging
- Produce a Windows portable single executable using electron-builder `portable` target.

## SHOULD requirements (MVP+)

- Reverse DNS (PTR) lookups with caching and a rate limit.
- “New endpoint” highlighting (endpoints first seen in last N minutes).
- Filters: protocol, port, country, ASN org.
- Timeline view (within session) for connections.


## ETW event mode (MVP+)

- SHOULD support an optional ETW streaming mode as specified in `etw-mode.md`.
- MUST fall back to polling if ETW mode cannot start.

## Nice-to-have (later)

- ETW-based event capture (TCP connect events, DNS client events) for short-lived connections.
- Optional firewall rule suggestions (generate command snippets, not enforce).
