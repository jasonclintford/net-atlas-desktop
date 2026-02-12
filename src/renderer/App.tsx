import { useEffect, useMemo, useState } from "react";
import type { AppSnapshot, ExecutableGroup, ExportFormat } from "@shared/types";

type ViewTab = "group" | "processes";

interface ProcessTaskRow {
  pid: number;
  name: string | null;
  executablePath: string;
  commandLine: string | null;
  groupId: string;
  connectionCount: number;
  tcpCount: number;
  udpCount: number;
  remoteEndpointCount: number;
  signatureStatus: ExecutableGroup["signatureStatus"];
  publisher: string | null;
}

function formatMaybe(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === "") {
    return "-";
  }

  return String(value);
}

function shortHash(hash: string | null): string {
  if (!hash) {
    return "-";
  }

  return `${hash.slice(0, 16)}...`;
}

function signatureLabel(status: ExecutableGroup["signatureStatus"]): string {
  if (status === "signed") {
    return "signed";
  }

  if (status === "unsigned") {
    return "unsigned";
  }

  return "unknown";
}

function normalizeRemoteAddress(value: string | null | undefined): string | null {
  if (!value) {
    return null;
  }

  const trimmed = value.trim();
  if (!trimmed || trimmed === "0.0.0.0" || trimmed === "::" || trimmed === "*" || trimmed === "[::]") {
    return null;
  }

  return trimmed;
}

function buildProcessRows(snapshot: AppSnapshot): ProcessTaskRow[] {
  const rows: ProcessTaskRow[] = [];

  for (const group of snapshot.groups) {
    const statsByPid = new Map<
      number,
      {
        total: number;
        tcp: number;
        udp: number;
        remoteIps: Set<string>;
        sampleName: string | null;
      }
    >();

    for (const connection of group.connections) {
      const existing =
        statsByPid.get(connection.pid) ??
        {
          total: 0,
          tcp: 0,
          udp: 0,
          remoteIps: new Set<string>(),
          sampleName: connection.processName ?? null
        };

      existing.total += 1;
      if (connection.protocol === "tcp") {
        existing.tcp += 1;
      }
      if (connection.protocol === "udp") {
        existing.udp += 1;
      }

      const remoteIp = normalizeRemoteAddress(connection.remoteAddress);
      if (remoteIp) {
        existing.remoteIps.add(remoteIp);
      }

      statsByPid.set(connection.pid, existing);
    }

    const processByPid = new Map<number, ExecutableGroup["processes"][number]>();
    for (const process of group.processes) {
      processByPid.set(process.pid, process);
    }

    const allPids = new Set<number>([...processByPid.keys(), ...statsByPid.keys()]);
    for (const pid of allPids) {
      const process = processByPid.get(pid);
      const stats = statsByPid.get(pid);

      rows.push({
        pid,
        name: process?.name ?? stats?.sampleName ?? null,
        executablePath: process?.path && process.path.trim().length > 0 ? process.path : group.executablePath,
        commandLine: process?.commandLine ?? null,
        groupId: group.id,
        connectionCount: stats?.total ?? 0,
        tcpCount: stats?.tcp ?? 0,
        udpCount: stats?.udp ?? 0,
        remoteEndpointCount: stats?.remoteIps.size ?? 0,
        signatureStatus: group.signatureStatus,
        publisher: group.publisher
      });
    }
  }

  rows.sort((a, b) => {
    if (b.connectionCount !== a.connectionCount) {
      return b.connectionCount - a.connectionCount;
    }

    const nameCompare = (a.name ?? "").localeCompare(b.name ?? "");
    if (nameCompare !== 0) {
      return nameCompare;
    }

    return a.pid - b.pid;
  });

  return rows;
}

export function App(): JSX.Element {
  const [snapshot, setSnapshot] = useState<AppSnapshot | null>(null);
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ViewTab>("group");
  const [exportMessage, setExportMessage] = useState<string>("");

  useEffect(() => {
    let active = true;

    void window.netAtlas.getSnapshot().then((initial) => {
      if (!active || !initial) {
        return;
      }

      setSnapshot(initial);
      if (initial.groups.length > 0) {
        setSelectedGroupId(initial.groups[0].id);
      }
    });

    const unsubscribe = window.netAtlas.onSnapshot((nextSnapshot) => {
      setSnapshot(nextSnapshot);
      setExportMessage("");
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!snapshot || snapshot.groups.length === 0) {
      setSelectedGroupId(null);
      return;
    }

    if (!selectedGroupId || !snapshot.groups.some((group) => group.id === selectedGroupId)) {
      setSelectedGroupId(snapshot.groups[0].id);
    }
  }, [snapshot, selectedGroupId]);

  const selectedGroup = useMemo(() => {
    if (!snapshot || !selectedGroupId) {
      return null;
    }

    return snapshot.groups.find((group) => group.id === selectedGroupId) ?? null;
  }, [snapshot, selectedGroupId]);

  const processRows = useMemo(() => {
    if (!snapshot) {
      return [];
    }

    return buildProcessRows(snapshot);
  }, [snapshot]);

  const handleExport = async (format: ExportFormat): Promise<void> => {
    if (!selectedGroup) {
      return;
    }

    const result = await window.netAtlas.exportGroup(selectedGroup.id, format);
    if (result.ok) {
      setExportMessage(`Exported ${format.toUpperCase()} to ${result.path}`);
      return;
    }

    setExportMessage(result.message ?? "Export failed");
  };

  if (!snapshot) {
    return (
      <div className="app-shell loading">
        <h1>Net Atlas</h1>
        <p>Waiting for first collector snapshot...</p>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div>
          <h1>Net Atlas</h1>
          <p className="muted">Collected at {snapshot.collectedAt}</p>
        </div>
        <div className="status-row">
          <span className="status-chip">Mode: {snapshot.mode}</span>
          <span className="status-chip">GeoIP: {snapshot.enrichmentConfigured.geoIp ? "configured" : "not configured"}</span>
          <span className="status-chip">ASN: {snapshot.enrichmentConfigured.asn ? "configured" : "not configured"}</span>
        </div>
      </header>

      {snapshot.error ? <div className="error-banner">Collector error: {snapshot.error}</div> : null}

      {!snapshot.enrichmentConfigured.geoIp || !snapshot.enrichmentConfigured.asn ? (
        <div className="info-banner">
          GeoIP/ASN databases are optional. Add `data/GeoLite2-City.mmdb` and `data/GeoLite2-ASN.mmdb` to enable enrichment.
        </div>
      ) : null}

      <main className="content-grid">
        <section className="panel groups-panel">
          <h2>Executable Groups</h2>
          <div className="list-scroll">
            {snapshot.groups.map((group) => (
              <button
                key={group.id}
                className={`group-item ${group.id === selectedGroupId ? "selected" : ""}`}
                onClick={() => {
                  setSelectedGroupId(group.id);
                  setActiveTab("group");
                }}
              >
                <div className="group-title">{group.executablePath}</div>
                <div className="group-sub">Processes: {group.processCount}</div>
                <div className="group-sub">SHA-256: {shortHash(group.hashSha256)}</div>
                <div className="group-sub">Signature: {signatureLabel(group.signatureStatus)}</div>
                <div className="group-sub">Publisher: {formatMaybe(group.publisher)}</div>
              </button>
            ))}
          </div>
        </section>

        <section className="panel details-panel">
          <div className="tab-row">
            <button
              className={`tab-btn ${activeTab === "group" ? "active" : ""}`}
              onClick={() => {
                setActiveTab("group");
              }}
            >
              Executable Details
            </button>
            <button
              className={`tab-btn ${activeTab === "processes" ? "active" : ""}`}
              onClick={() => {
                setActiveTab("processes");
              }}
            >
              Network Processes
            </button>
          </div>

          {activeTab === "processes" ? (
            <>
              <div className="details-header">
                <h2>Network Processes</h2>
              </div>
              <p className="muted">Task-manager style view of all processes with active network endpoints in this snapshot.</p>

              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>PID</th>
                      <th>Executable Path</th>
                      <th>Connections</th>
                      <th>TCP</th>
                      <th>UDP</th>
                      <th>Remote IPs</th>
                      <th>Signature</th>
                      <th>Publisher</th>
                    </tr>
                  </thead>
                  <tbody>
                    {processRows.map((row) => (
                      <tr
                        key={`${row.groupId}-${row.pid}`}
                        className="clickable-row"
                        onClick={() => {
                          setSelectedGroupId(row.groupId);
                          setActiveTab("group");
                        }}
                        title="Open this process in Executable Details"
                      >
                        <td>{formatMaybe(row.name)}</td>
                        <td>{row.pid}</td>
                        <td className="path-cell">{row.executablePath}</td>
                        <td>{row.connectionCount}</td>
                        <td>{row.tcpCount}</td>
                        <td>{row.udpCount}</td>
                        <td>{row.remoteEndpointCount}</td>
                        <td>{signatureLabel(row.signatureStatus)}</td>
                        <td>{formatMaybe(row.publisher)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : !selectedGroup ? (
            <p className="muted">No executable group selected.</p>
          ) : (
            <>
              <div className="details-header">
                <h2>{selectedGroup.executablePath}</h2>
                <div className="export-actions">
                  <button onClick={() => void handleExport("json")}>Export JSON</button>
                  <button onClick={() => void handleExport("csv")}>Export CSV</button>
                </div>
              </div>
              {exportMessage ? <p className="muted">{exportMessage}</p> : null}

              <h3>Live Connections</h3>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>PID</th>
                      <th>Name</th>
                      <th>Protocol</th>
                      <th>Local</th>
                      <th>Remote</th>
                      <th>State</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedGroup.connections.map((connection, index) => (
                      <tr key={`${connection.pid}-${connection.localPort}-${connection.remoteAddress ?? "unknown"}-${index}`}>
                        <td>{connection.pid}</td>
                        <td>{formatMaybe(connection.processName)}</td>
                        <td>{connection.protocol}</td>
                        <td>{connection.localAddress}:{connection.localPort}</td>
                        <td>
                          {formatMaybe(connection.remoteAddress)}
                          {connection.remotePort != null ? `:${connection.remotePort}` : ""}
                        </td>
                        <td>{formatMaybe(connection.state)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <h3>Aggregated Remote Endpoints (Session)</h3>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Remote IP</th>
                      <th>Ports</th>
                      <th>Protocols</th>
                      <th>First Seen</th>
                      <th>Last Seen</th>
                      <th>Country</th>
                      <th>City</th>
                      <th>ASN</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedGroup.endpoints.map((endpoint) => (
                      <tr key={endpoint.remoteIp}>
                        <td>{endpoint.remoteIp}</td>
                        <td>{endpoint.remotePorts.join(", ") || "-"}</td>
                        <td>{endpoint.protocols.join(", ") || "-"}</td>
                        <td>{endpoint.firstSeen}</td>
                        <td>{endpoint.lastSeen}</td>
                        <td>{formatMaybe(endpoint.enrichment.geo.country)}</td>
                        <td>{formatMaybe(endpoint.enrichment.geo.city)}</td>
                        <td>{formatMaybe(endpoint.enrichment.asn.org)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      </main>
    </div>
  );
}
