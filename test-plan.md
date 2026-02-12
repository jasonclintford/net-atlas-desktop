# Test plan: Net Atlas

## Automated tests (must)

### Collector output schema tests
- Given sample collector output JSON, validate it against `schemas/collector-output.schema.json`.

### Grouping tests
- Given a mixed list of connections with different PIDs and executable paths:
  - groups are created correctly
  - remote endpoint aggregation deduplicates IPs and accumulates ports and protocols

### Enrichment tests
- If mmdb files are absent:
  - enrichment returns “not configured” and does not throw
- If mmdb files are present (use small test mmdb fixtures or mock):
  - returns country and ASN for known IPs

### Export tests
- JSON export includes raw connections and process metadata.
- CSV export contains expected columns and correct row count.

## Manual tests (must)

- Run `npm run dev` and confirm:
  - process list renders
  - live connections update every interval
  - selecting a process group shows aggregated endpoints

- Build portable exe and confirm:
  - app launches without installation
  - collector runs correctly from packaged resources
  - export works

## Regression checks

- Polling continues after transient collector failure.
- UI does not freeze when large numbers of connections exist.
