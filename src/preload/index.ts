import { contextBridge, ipcRenderer } from "electron";
import type { AppSnapshot, ExportFormat, ExportResult, NetAtlasApi } from "../shared/types";

const api: NetAtlasApi = {
  getSnapshot: async (): Promise<AppSnapshot | null> => {
    return (await ipcRenderer.invoke("netatlas:get-snapshot")) as AppSnapshot | null;
  },

  onSnapshot: (listener: (snapshot: AppSnapshot) => void): (() => void) => {
    const handler = (_event: Electron.IpcRendererEvent, snapshot: AppSnapshot) => {
      listener(snapshot);
    };

    ipcRenderer.on("netatlas:snapshot", handler);
    return () => {
      ipcRenderer.removeListener("netatlas:snapshot", handler);
    };
  },

  exportGroup: async (groupId: string, format: ExportFormat): Promise<ExportResult> => {
    return (await ipcRenderer.invoke("netatlas:export-group", groupId, format)) as ExportResult;
  }
};

contextBridge.exposeInMainWorld("netAtlas", api);
