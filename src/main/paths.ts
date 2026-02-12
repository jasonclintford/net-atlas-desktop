import path from "node:path";
import { app } from "electron";

export function getResourceRoot(): string {
  if (process.env.NET_ATLAS_ROOT) {
    return process.env.NET_ATLAS_ROOT;
  }

  if (app.isPackaged) {
    return process.resourcesPath;
  }

  return path.resolve(__dirname, "..", "..", "..");
}

export function getCollectorScriptPath(): string {
  return path.join(getResourceRoot(), "collector", "collect.ps1");
}

export function getCollectorSchemaPath(): string {
  return path.join(getResourceRoot(), "schemas", "collector-output.schema.json");
}

export function getDataDirPath(): string {
  return path.join(getResourceRoot(), "data");
}
