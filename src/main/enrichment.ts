import fs from "node:fs";
import path from "node:path";
import * as maxmind from "maxmind";
import type { EndpointEnrichment } from "../shared/types";

export type LookupFn = (ip: string) => Record<string, unknown> | null | undefined;

interface EnrichmentInit {
  cityLookup: LookupFn | undefined;
  asnLookup: LookupFn | undefined;
}

export class EnrichmentService {
  private readonly cityLookup: LookupFn | undefined;
  private readonly asnLookup: LookupFn | undefined;
  private readonly cache = new Map<string, EndpointEnrichment>();

  public constructor(init?: Partial<EnrichmentInit>) {
    this.cityLookup = init?.cityLookup;
    this.asnLookup = init?.asnLookup;
  }

  public static async fromDataDir(dataDir: string): Promise<EnrichmentService> {
    const cityPath = path.join(dataDir, "GeoLite2-City.mmdb");
    const asnPath = path.join(dataDir, "GeoLite2-ASN.mmdb");

    let cityLookup: LookupFn | undefined;
    let asnLookup: LookupFn | undefined;

    if (fs.existsSync(cityPath)) {
      try {
        const cityReader = await maxmind.open<Record<string, unknown>>(cityPath);
        cityLookup = (ip: string) => cityReader.get(ip);
      } catch {
        cityLookup = undefined;
      }
    }

    if (fs.existsSync(asnPath)) {
      try {
        const asnReader = await maxmind.open<Record<string, unknown>>(asnPath);
        asnLookup = (ip: string) => asnReader.get(ip);
      } catch {
        asnLookup = undefined;
      }
    }

    return new EnrichmentService({ cityLookup, asnLookup });
  }

  public isGeoIpConfigured(): boolean {
    return typeof this.cityLookup === "function";
  }

  public isAsnConfigured(): boolean {
    return typeof this.asnLookup === "function";
  }

  public async enrich(ip: string): Promise<EndpointEnrichment> {
    const cached = this.cache.get(ip);
    if (cached) {
      return cached;
    }

    const enrichment = this.lookup(ip);
    this.cache.set(ip, enrichment);
    return enrichment;
  }

  private lookup(ip: string): EndpointEnrichment {
    const base: EndpointEnrichment = {
      geo: {
        status: this.cityLookup ? "not_found" : "not_configured"
      },
      asn: {
        status: this.asnLookup ? "not_found" : "not_configured"
      }
    };

    if (this.cityLookup) {
      const cityResult = this.cityLookup(ip);
      if (cityResult) {
        const country = ((cityResult.country as { names?: { en?: string } } | undefined)?.names?.en ?? undefined);
        const subdivisions = (cityResult.subdivisions as Array<{ names?: { en?: string } }> | undefined) ?? [];
        const region = subdivisions[0]?.names?.en;
        const city = ((cityResult.city as { names?: { en?: string } } | undefined)?.names?.en ?? undefined);
        const location = cityResult.location as { latitude?: number; longitude?: number } | undefined;

        const geo: EndpointEnrichment["geo"] = { status: "ok" };
        if (country !== undefined) {
          geo.country = country;
        }
        if (region !== undefined) {
          geo.region = region;
        }
        if (city !== undefined) {
          geo.city = city;
        }
        if (location?.latitude !== undefined) {
          geo.latitude = location.latitude;
        }
        if (location?.longitude !== undefined) {
          geo.longitude = location.longitude;
        }

        base.geo = geo;
      }
    }

    if (this.asnLookup) {
      const asnResult = this.asnLookup(ip);
      if (asnResult) {
        const number = asnResult.autonomous_system_number as number | undefined;
        const org = asnResult.autonomous_system_organization as string | undefined;

        const asn: EndpointEnrichment["asn"] = { status: "ok" };
        if (number !== undefined) {
          asn.number = number;
        }
        if (org !== undefined) {
          asn.org = org;
        }

        base.asn = asn;
      }
    }

    return base;
  }
}
