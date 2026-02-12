import type {
  AppSnapshot,
  CollectorOutput,
  ConnectionView,
  EndpointEnrichment,
  ExecutableGroup,
  ExecutableMetadata,
  Protocol,
  RemoteEndpointView
} from "../shared/types";

interface EndpointRecord {
  groupId: string;
  remoteIp: string;
  remotePorts: Set<number>;
  protocols: Set<Protocol>;
  firstSeen: number;
  lastSeen: number;
}

interface GroupTemp {
  id: string;
  executablePath: string;
  metadataPath: string | null;
  processes: CollectorOutput["processes"];
  connections: ConnectionView[];
}

interface BuildDependencies {
  metadataResolver: {
    resolve: (path: string | null) => Promise<ExecutableMetadata>;
  };
  enrichmentService: {
    enrich: (ip: string) => Promise<EndpointEnrichment>;
    isGeoIpConfigured: () => boolean;
    isAsnConfigured: () => boolean;
  };
  mode?: "poll" | "etw";
  error?: string | null;
}

function normalizePath(pathValue: string | null | undefined): string | null {
  if (!pathValue) {
    return null;
  }

  const trimmed = pathValue.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function groupIdentity(pathValue: string | null, processName: string | null, pid: number): { id: string; displayPath: string; metadataPath: string | null } {
  if (pathValue) {
    return {
      id: `path:${pathValue.toLowerCase()}`,
      displayPath: pathValue,
      metadataPath: pathValue
    };
  }

  const fallbackName = (processName && processName.trim().length > 0 ? processName : `pid-${pid}`).toLowerCase();
  return {
    id: `access:${fallbackName}`,
    displayPath: "access denied",
    metadataPath: null
  };
}

function normalizeRemoteAddress(remoteAddress: string | null | undefined): string | null {
  if (!remoteAddress) {
    return null;
  }

  const trimmed = remoteAddress.trim();
  if (!trimmed) {
    return null;
  }

  if (trimmed === "0.0.0.0" || trimmed === "::" || trimmed === "*" || trimmed === "[::]") {
    return null;
  }

  return trimmed;
}

function endpointSort(a: RemoteEndpointView, b: RemoteEndpointView): number {
  return b.lastSeen.localeCompare(a.lastSeen);
}

export class SnapshotAssembler {
  private readonly endpointHistory = new Map<string, EndpointRecord>();

  public async buildSnapshot(output: CollectorOutput, deps: BuildDependencies): Promise<AppSnapshot> {
    const collectedMs = Number.isNaN(Date.parse(output.collectedAt)) ? Date.now() : Date.parse(output.collectedAt);
    const processByPid = new Map<number, CollectorOutput["processes"][number]>();

    for (const process of output.processes) {
      processByPid.set(process.pid, process);
    }

    const groups = new Map<string, GroupTemp>();

    const ensureGroup = (pid: number, processName: string | null, processPath: string | null): GroupTemp => {
      const identity = groupIdentity(processPath, processName, pid);
      const existing = groups.get(identity.id);
      if (existing) {
        return existing;
      }

      const created: GroupTemp = {
        id: identity.id,
        executablePath: identity.displayPath,
        metadataPath: identity.metadataPath,
        processes: [],
        connections: []
      };

      groups.set(identity.id, created);
      return created;
    };

    for (const process of output.processes) {
      const normalizedPath = normalizePath(process.path ?? null);
      const group = ensureGroup(process.pid, process.name ?? null, normalizedPath);
      group.processes.push(process);
    }

    for (const connection of output.connections) {
      const process = processByPid.get(connection.pid);
      const processName = process?.name ?? null;
      const normalizedPath = normalizePath(process?.path ?? null);
      const group = ensureGroup(connection.pid, processName, normalizedPath);

      group.connections.push({
        ...connection,
        processName,
        executablePath: group.executablePath
      });

      const remoteIp = normalizeRemoteAddress(connection.remoteAddress ?? null);
      if (!remoteIp) {
        continue;
      }

      const endpointKey = `${group.id}|${remoteIp}`;
      const existingRecord = this.endpointHistory.get(endpointKey);
      if (!existingRecord) {
        const newRecord: EndpointRecord = {
          groupId: group.id,
          remoteIp,
          remotePorts: new Set<number>(),
          protocols: new Set<Protocol>(),
          firstSeen: collectedMs,
          lastSeen: collectedMs
        };

        if (typeof connection.remotePort === "number") {
          newRecord.remotePorts.add(connection.remotePort);
        }
        newRecord.protocols.add(connection.protocol);
        this.endpointHistory.set(endpointKey, newRecord);
        continue;
      }

      existingRecord.lastSeen = collectedMs;
      existingRecord.protocols.add(connection.protocol);
      if (typeof connection.remotePort === "number") {
        existingRecord.remotePorts.add(connection.remotePort);
      }
    }

    const groupViews: ExecutableGroup[] = [];

    for (const group of groups.values()) {
      const metadata = await deps.metadataResolver.resolve(group.metadataPath);
      const records = Array.from(this.endpointHistory.values()).filter((record) => record.groupId === group.id);

      const endpoints: RemoteEndpointView[] = [];
      for (const record of records) {
        const enrichment = await deps.enrichmentService.enrich(record.remoteIp);
        endpoints.push({
          remoteIp: record.remoteIp,
          remotePorts: Array.from(record.remotePorts.values()).sort((a, b) => a - b),
          protocols: Array.from(record.protocols.values()).sort(),
          firstSeen: new Date(record.firstSeen).toISOString(),
          lastSeen: new Date(record.lastSeen).toISOString(),
          enrichment
        });
      }

      endpoints.sort(endpointSort);
      group.connections.sort((a, b) => {
        const left = a.remoteAddress ?? "";
        const right = b.remoteAddress ?? "";
        return left.localeCompare(right);
      });

      groupViews.push({
        id: group.id,
        executablePath: group.executablePath,
        processCount: group.processes.length,
        hashSha256: metadata.hashSha256,
        signatureStatus: metadata.signatureStatus,
        publisher: metadata.publisher,
        processes: group.processes.sort((a, b) => a.pid - b.pid),
        connections: group.connections,
        endpoints
      });
    }

    groupViews.sort((a, b) => {
      if (b.processCount !== a.processCount) {
        return b.processCount - a.processCount;
      }

      return a.executablePath.localeCompare(b.executablePath);
    });

    return {
      mode: deps.mode ?? "poll",
      collectedAt: output.collectedAt,
      groups: groupViews,
      error: deps.error ?? null,
      enrichmentConfigured: {
        geoIp: deps.enrichmentService.isGeoIpConfigured(),
        asn: deps.enrichmentService.isAsnConfigured()
      }
    };
  }
}
