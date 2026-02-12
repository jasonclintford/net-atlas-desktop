import path from "node:path";
import { promises as fs } from "node:fs";
import { app, BrowserWindow, dialog, ipcMain, Menu } from "electron";
import { runCollector } from "./collector";
import { buildGroupCsvExport, buildGroupJsonExport } from "./exporter";
import { ExecutableMetadataResolver } from "./executableMeta";
import { EnrichmentService } from "./enrichment";
import { SnapshotAssembler } from "./grouping";
import { getCollectorSchemaPath, getCollectorScriptPath, getDataDirPath } from "./paths";
import { CollectorSchemaValidator } from "./schema";
import type { AppSnapshot, ExportFormat, ExportResult } from "../shared/types";

const POLL_INTERVAL_MS = 1500;
const MAX_BACKOFF_MS = 10000;

let latestSnapshot: AppSnapshot | null = null;
let pollTimer: NodeJS.Timeout | null = null;
let pollStopped = false;
let consecutiveErrors = 0;

const metadataResolver = new ExecutableMetadataResolver();
const snapshotAssembler = new SnapshotAssembler();

let enrichmentService: EnrichmentService;
let schemaValidator: CollectorSchemaValidator;

function broadcastSnapshot(snapshot: AppSnapshot): void {
  for (const window of BrowserWindow.getAllWindows()) {
    window.webContents.send("netatlas:snapshot", snapshot);
  }
}

function sanitizeFilename(value: string): string {
  const stripped = value.replace(/[\\/:*?"<>|]+/g, "_").trim();
  return stripped.length > 0 ? stripped : "net-atlas-export";
}

function scheduleNextPoll(delayMs: number): void {
  if (pollStopped) {
    return;
  }

  if (pollTimer) {
    clearTimeout(pollTimer);
  }

  pollTimer = setTimeout(() => {
    void pollCollector();
  }, delayMs);
}

function collectorErrorMessage(error: unknown): string {
  const base = error instanceof Error ? error.message : String(error);
  return `${base}. Try running the app as Administrator if process metadata is restricted.`;
}

async function pollCollector(): Promise<void> {
  const scriptPath = getCollectorScriptPath();

  try {
    const rawOutput = await runCollector(scriptPath, 10000);
    const validated = schemaValidator.validate(rawOutput);

    latestSnapshot = await snapshotAssembler.buildSnapshot(validated, {
      metadataResolver,
      enrichmentService,
      mode: "poll",
      error: null
    });

    consecutiveErrors = 0;
    broadcastSnapshot(latestSnapshot);
    scheduleNextPoll(POLL_INTERVAL_MS);
  } catch (error) {
    consecutiveErrors += 1;

    const message = collectorErrorMessage(error);
    const now = new Date().toISOString();

    latestSnapshot =
      latestSnapshot ??
      {
        mode: "poll",
        collectedAt: now,
        groups: [],
        error: message,
        enrichmentConfigured: {
          geoIp: enrichmentService.isGeoIpConfigured(),
          asn: enrichmentService.isAsnConfigured()
        }
      };

    latestSnapshot = {
      ...latestSnapshot,
      collectedAt: now,
      error: message
    };

    broadcastSnapshot(latestSnapshot);

    const delay = Math.min(POLL_INTERVAL_MS * Math.pow(2, consecutiveErrors), MAX_BACKOFF_MS);
    scheduleNextPoll(delay);
  }
}

async function handleExport(groupId: string, format: ExportFormat): Promise<ExportResult> {
  if (!latestSnapshot) {
    return { ok: false, message: "No snapshot available yet." };
  }

  const group = latestSnapshot.groups.find((candidate) => candidate.id === groupId);
  if (!group) {
    return { ok: false, message: "Selected executable group was not found." };
  }

  const extension = format === "json" ? "json" : "csv";
  const defaultName = `${sanitizeFilename(path.basename(group.executablePath))}.${extension}`;

  const chosen = await dialog.showSaveDialog({
    title: "Export Net Atlas data",
    defaultPath: defaultName,
    filters: [
      {
        name: extension.toUpperCase(),
        extensions: [extension]
      }
    ]
  });

  if (chosen.canceled || !chosen.filePath) {
    return { ok: false, message: "Export canceled." };
  }

  const content =
    format === "json"
      ? buildGroupJsonExport(group, new Date().toISOString())
      : buildGroupCsvExport(group);

  await fs.writeFile(chosen.filePath, content, "utf8");
  return { ok: true, path: chosen.filePath };
}

function createWindow(): BrowserWindow {
  const preloadPath = path.join(__dirname, "..", "preload", "index.js");

  const window = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 1080,
    minHeight: 700,
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  const devServerUrl = process.env.VITE_DEV_SERVER_URL;
  if (devServerUrl) {
    void window.loadURL(devServerUrl);
  } else {
    const indexPath = path.join(__dirname, "..", "..", "renderer", "index.html");
    void window.loadFile(indexPath);
  }

  return window;
}

async function bootstrap(): Promise<void> {
  Menu.setApplicationMenu(null);

  schemaValidator = new CollectorSchemaValidator(getCollectorSchemaPath());
  enrichmentService = await EnrichmentService.fromDataDir(getDataDirPath());

  createWindow();
  void pollCollector();
}

ipcMain.handle("netatlas:get-snapshot", async () => latestSnapshot);
ipcMain.handle("netatlas:export-group", async (_event, groupId: string, format: ExportFormat) => {
  return handleExport(groupId, format);
});

app.whenReady().then(() => {
  void bootstrap();
});

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});

app.on("before-quit", () => {
  pollStopped = true;
  if (pollTimer) {
    clearTimeout(pollTimer);
  }
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
