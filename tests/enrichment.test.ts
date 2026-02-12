import { describe, expect, it } from "vitest";
import { EnrichmentService } from "../src/main/enrichment";

describe("enrichment service", () => {
  it("returns not_configured when mmdb readers are missing", async () => {
    const service = new EnrichmentService();
    const result = await service.enrich("8.8.8.8");

    expect(result.geo.status).toBe("not_configured");
    expect(result.asn.status).toBe("not_configured");
  });

  it("returns city and asn data when lookups are configured", async () => {
    const service = new EnrichmentService({
      cityLookup: () => ({
        country: { names: { en: "United States" } },
        city: { names: { en: "Ashburn" } },
        subdivisions: [{ names: { en: "Virginia" } }],
        location: { latitude: 39.0438, longitude: -77.4874 }
      }),
      asnLookup: () => ({
        autonomous_system_number: 15169,
        autonomous_system_organization: "Google LLC"
      })
    });

    const result = await service.enrich("8.8.8.8");

    expect(result.geo.status).toBe("ok");
    expect(result.geo.country).toBe("United States");
    expect(result.geo.region).toBe("Virginia");
    expect(result.geo.city).toBe("Ashburn");
    expect(result.asn.status).toBe("ok");
    expect(result.asn.number).toBe(15169);
    expect(result.asn.org).toBe("Google LLC");
  });
});
