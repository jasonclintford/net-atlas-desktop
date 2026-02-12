import type { NetAtlasApi } from "@shared/types";

declare global {
  interface Window {
    netAtlas: NetAtlasApi;
  }
}

export {};
