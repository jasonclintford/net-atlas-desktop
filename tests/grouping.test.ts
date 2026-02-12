import { describe, expect, it } from "vitest";
import type { CollectorOutput, EndpointEnrichment, ExecutableMetadata } from "../src/shared/types";
import { SnapshotAssembler } from "../src/main/grouping";

const defaultMetadata: ExecutableMetadata = {
  hashSha256: "abc",
  signatureStatus: "signed",
  publisher: "Test Publisher"
};

const defaultEnrichment: EndpointEnrichment = {
  geo: { status: "not_configured" },
  asn: { status: "not_configured" }
};

describe("grouping and endpoint aggregation", () => {
  it("groups by executable path and deduplicates endpoint observations", async () => {
    const assembler = new SnapshotAssembler();

    const output1: CollectorOutput = {
      collectedAt: "2026-02-12T10:00:00.000Z",
      processes: [
        { pid: 100, name: "app.exe", path: "C:/Apps/App.exe" },
        { pid: 200, name: "other.exe", path: "C:/Apps/Other.exe" }
      ],
      connections: [
        {
          protocol: "tcp",
          pid: 100,
          localAddress: "127.0.0.1",
          localPort: 5000,
          remoteAddress: "1.1.1.1",
          remotePort: 443,
          state: "Established"
        },
        {
          protocol: "udp",
          pid: 100,
          localAddress: "127.0.0.1",
          localPort: 5001,
          remoteAddress: "1.1.1.1",
          remotePort: 443
        }
      ]
    };

    const output2: CollectorOutput = {
      collectedAt: "2026-02-12T10:00:05.000Z",
      processes: [{ pid: 100, name: "app.exe", path: "C:/Apps/App.exe" }],
      connections: [
        {
          protocol: "tcp",
          pid: 100,
          localAddress: "127.0.0.1",
          localPort: 5000,
          remoteAddress: "1.1.1.1",
          remotePort: 8443,
          state: "Established"
        }
      ]
    };

    const deps = {
      metadataResolver: {
        resolve: async () => defaultMetadata
      },
      enrichmentService: {
        enrich: async () => defaultEnrichment,
        isGeoIpConfigured: () => false,
        isAsnConfigured: () => false
      }
    };

    const firstSnapshot = await assembler.buildSnapshot(output1, deps);
    expect(firstSnapshot.groups).toHaveLength(2);

    const appGroup = firstSnapshot.groups.find((group) => group.executablePath === "C:/Apps/App.exe");
    expect(appGroup).toBeDefined();
    expect(appGroup?.processCount).toBe(1);
    expect(appGroup?.endpoints).toHaveLength(1);
    expect(appGroup?.endpoints[0].remotePorts).toEqual([443]);
    expect(appGroup?.endpoints[0].protocols).toEqual(["tcp", "udp"]);

    const secondSnapshot = await assembler.buildSnapshot(output2, deps);
    const secondGroup = secondSnapshot.groups.find((group) => group.executablePath === "C:/Apps/App.exe");

    expect(secondGroup).toBeDefined();
    expect(secondGroup?.endpoints).toHaveLength(1);
    expect(secondGroup?.endpoints[0].remotePorts).toEqual([443, 8443]);
    expect(secondGroup?.endpoints[0].firstSeen).toBe("2026-02-12T10:00:00.000Z");
    expect(secondGroup?.endpoints[0].lastSeen).toBe("2026-02-12T10:00:05.000Z");
  });
});
