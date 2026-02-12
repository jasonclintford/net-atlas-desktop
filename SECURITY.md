# Security and privacy notes

## Data collected

Net Atlas collects:
- process metadata needed for attribution (PID, executable path when accessible, command line when accessible)
- current TCP and UDP endpoint rows (local and remote IP and ports)

Net Atlas does not collect:
- packet payload content
- keystrokes, clipboard, screen content
- file system data beyond reading the executable for hashing

## Offline-first

All analysis and enrichment runs locally. Optional online reputation lookups must be disabled by default and clearly labelled.

## Safe defaults

- Polling interval defaults to 1500 ms.
- DNS PTR lookups are off by default.
