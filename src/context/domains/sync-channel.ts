export type SyncScope = "PROJECTS" | "MASTER_DATA" | "NOTIFICATIONS" | "COLLAB" | "ALL";

export interface StateSyncMessage {
  type: "STATE_UPDATED";
  scope: SyncScope;
  projectId?: string;
  ts: number;
}

export const SYNC_CHANNEL_NAME = "wm-toolkit-state-sync";
export const SYNC_STORAGE_KEY = "wm_toolkit_sync_ping";

export function broadcastStateSync(scope: SyncScope, projectId?: string): void {
  if (typeof window === "undefined") return;
  const payload: StateSyncMessage = {
    type: "STATE_UPDATED",
    scope,
    ...(projectId ? { projectId } : {}),
    ts: Date.now(),
  };

  if (typeof BroadcastChannel !== "undefined") {
    try {
      const channel = new BroadcastChannel(SYNC_CHANNEL_NAME);
      channel.postMessage(payload);
      channel.close();
    } catch {
      // Abaikan jika BroadcastChannel tidak mendukung postMessage
    }
  }

  try {
    window.localStorage.setItem(SYNC_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Abaikan jika localStorage tidak tersedia
  }
}
