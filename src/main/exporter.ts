import type { ExecutableGroup } from "../shared/types";

function csvEscape(value: string): string {
  if (value.includes(",") || value.includes("\n") || value.includes("\"")) {
    return `"${value.replace(/\"/g, "\"\"")}"`;
  }

  return value;
}

export function buildGroupJsonExport(group: ExecutableGroup, generatedAt: string): string {
  return JSON.stringify(
    {
      generatedAt,
      executableGroup: group
    },
    null,
    2
  );
}

export function buildGroupCsvExport(group: ExecutableGroup): string {
  const header = [
    "remoteIp",
    "remotePorts",
    "protocols",
    "firstSeen",
    "lastSeen",
    "country",
    "region",
    "city",
    "latitude",
    "longitude",
    "asnNumber",
    "asnOrg"
  ];

  const rows = group.endpoints.map((endpoint) => {
    const cols = [
      endpoint.remoteIp,
      endpoint.remotePorts.join(";"),
      endpoint.protocols.join(";"),
      endpoint.firstSeen,
      endpoint.lastSeen,
      endpoint.enrichment.geo.country ?? "",
      endpoint.enrichment.geo.region ?? "",
      endpoint.enrichment.geo.city ?? "",
      endpoint.enrichment.geo.latitude != null ? String(endpoint.enrichment.geo.latitude) : "",
      endpoint.enrichment.geo.longitude != null ? String(endpoint.enrichment.geo.longitude) : "",
      endpoint.enrichment.asn.number != null ? String(endpoint.enrichment.asn.number) : "",
      endpoint.enrichment.asn.org ?? ""
    ];

    return cols.map((cell) => csvEscape(cell)).join(",");
  });

  return [header.join(","), ...rows].join("\n");
}
