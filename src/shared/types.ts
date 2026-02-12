export type Protocol = "tcp" | "udp";

export interface CollectorHost {
  computerName?: string;
  os?: string;
  timeZone?: string;
  [key: string]: unknown;
}

export interface CollectorProcess {
  pid: number;
  ppid?: number | null;
  name: string | null;
  path?: string | null;
  commandLine?: string | null;
  startTime?: string | null;
  user?: string | null;
  error?: string;
  [key: string]: unknown;
}

export interface CollectorConnection {
  protocol: Protocol;
  pid: number;
  localAddress: string;
  localPort: number;
  remoteAddress?: string | null;
  remotePort?: number | null;
  state?: string | null;
  createdAt?: string | null;
  [key: string]: unknown;
}

export interface CollectorOutput {
  collectedAt: string;
  host?: CollectorHost;
  processes: CollectorProcess[];
  connections: CollectorConnection[];
}

export type SignatureStatus = "signed" | "unsigned" | "unknown";

export interface ExecutableMetadata {
  hashSha256: string | null;
  signatureStatus: SignatureStatus;
  publisher: string | null;
}

export interface EndpointEnrichment {
  geo: {
    status: "ok" | "not_configured" | "not_found";
    country?: string;
    region?: string;
    city?: string;
    latitude?: number;
    longitude?: number;
  };
  asn: {
    status: "ok" | "not_configured" | "not_found";
    number?: number;
    org?: string;
  };
}

export interface ConnectionView extends CollectorConnection {
  processName: string | null;
  executablePath: string;
}

export interface RemoteEndpointView {
  remoteIp: string;
  remotePorts: number[];
  protocols: Protocol[];
  firstSeen: string;
  lastSeen: string;
  enrichment: EndpointEnrichment;
}

export interface ExecutableGroup {
  id: string;
  executablePath: string;
  processCount: number;
  hashSha256: string | null;
  signatureStatus: SignatureStatus;
  publisher: string | null;
  processes: CollectorProcess[];
  connections: ConnectionView[];
  endpoints: RemoteEndpointView[];
}

export interface AppSnapshot {
  mode: "poll" | "etw";
  collectedAt: string;
  groups: ExecutableGroup[];
  error: string | null;
  enrichmentConfigured: {
    geoIp: boolean;
    asn: boolean;
  };
}

export type ExportFormat = "json" | "csv";

export interface ExportResult {
  ok: boolean;
  path?: string;
  message?: string;
}

export interface NetAtlasApi {
  getSnapshot: () => Promise<AppSnapshot | null>;
  onSnapshot: (listener: (snapshot: AppSnapshot) => void) => () => void;
  exportGroup: (groupId: string, format: ExportFormat) => Promise<ExportResult>;
}
