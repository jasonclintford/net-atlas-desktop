import { describe, expect, it } from "vitest";
import type { ExecutableGroup } from "../src/shared/types";
import { buildGroupCsvExport, buildGroupJsonExport } from "../src/main/exporter";

const groupFixture: ExecutableGroup = {
  id: "path:c:/apps/app.exe",
  executablePath: "C:/Apps/App.exe",
  processCount: 1,
  hashSha256: "abc123",
  signatureStatus: "signed",
  publisher: "Example Publisher",
  processes: [{ pid: 100, name: "app.exe", path: "C:/Apps/App.exe" }],
  connections: [
    {
      protocol: "tcp",
      pid: 100,
      localAddress: "127.0.0.1",
      localPort: 5000,
      remoteAddress: "1.1.1.1",
      remotePort: 443,
      state: "Established",
      processName: "app.exe",
      executablePath: "C:/Apps/App.exe"
    }
  ],
  endpoints: [
    {
      remoteIp: "1.1.1.1",
      remotePorts: [443],
      protocols: ["tcp"],
      firstSeen: "2026-02-12T10:00:00.000Z",
      lastSeen: "2026-02-12T10:00:05.000Z",
      enrichment: {
        geo: {
          status: "ok",
          country: "Australia",
          city: "Sydney"
        },
        asn: {
          status: "ok",
          number: 13335,
          org: "Cloudflare, Inc."
        }
      }
    }
  ]
};

describe("export formatting", () => {
  it("builds JSON export with raw data", () => {
    const json = buildGroupJsonExport(groupFixture, "2026-02-12T11:00:00.000Z");
    const parsed = JSON.parse(json) as { generatedAt: string; executableGroup: ExecutableGroup };

    expect(parsed.generatedAt).toBe("2026-02-12T11:00:00.000Z");
    expect(parsed.executableGroup.connections).toHaveLength(1);
    expect(parsed.executableGroup.processes).toHaveLength(1);
  });

  it("builds CSV export with expected columns and row count", () => {
    const csv = buildGroupCsvExport(groupFixture);
    const lines = csv.split("\n");

    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain("remoteIp,remotePorts,protocols");
    expect(lines[1]).toContain("1.1.1.1");
    expect(lines[1]).toContain("443");
  });
});
