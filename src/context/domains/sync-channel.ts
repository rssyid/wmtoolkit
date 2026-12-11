export type SyncScope = "PROJECTS" | "MASTER_DATA" | "NOTIFICATIONS" | "COLLAB" | "ALL";

export interface StateSyncMessage {
  type: "STATE_UPDATED";
  scope: SyncScope;
  projectId?: string;
  ts: number;
}

export interface PendingSyncBatch {
  scopes: Set<SyncScope>;
  collabProjectIds: Set<string>;
}

export interface SyncFlushPlan {
  fullRefresh: boolean;
  refreshProjects: boolean;
  refreshMasterData: boolean;
  refreshNotifications: boolean;
  collabProjectIdsToRefresh: string[];
}

export const SYNC_CHANNEL_NAME = "wm-toolkit-state-sync";
export const SYNC_STORAGE_KEY = "wm_toolkit_sync_ping";

export function createPendingSyncBatch(): PendingSyncBatch {
  return {
    scopes: new Set<SyncScope>(),
    collabProjectIds: new Set<string>(),
  };
}

export function accumulateSyncScope(
  batch: PendingSyncBatch,
  scope: SyncScope,
  projectId?: string
): void {
  if (scope === "ALL") {
    batch.scopes.add("ALL");
    return;
  }

  if (scope === "COLLAB") {
    const trimmedProjectId = projectId?.trim();
    if (trimmedProjectId) {
      batch.scopes.add("COLLAB");
      batch.collabProjectIds.add(trimmedProjectId);
    } else {
      batch.scopes.add("ALL");
    }
    return;
  }

  batch.scopes.add(scope);
}

export function resolveSyncFlushPlan(
  batch: PendingSyncBatch,
  loadedCollabProjects: Readonly<Record<string, boolean>> = {}
): SyncFlushPlan {
  const collabProjectIdsToRefresh: string[] = [];
  let hasUnloadedCollabProject = false;

  for (const projectId of batch.collabProjectIds) {
    if (loadedCollabProjects[projectId]) {
      collabProjectIdsToRefresh.push(projectId);
    } else {
      hasUnloadedCollabProject = true;
    }
  }

  if (batch.scopes.has("ALL")) {
    return {
      fullRefresh: true,
      refreshProjects: false,
      refreshMasterData: false,
      refreshNotifications: false,
      collabProjectIdsToRefresh,
    };
  }

  return {
    fullRefresh: false,
    refreshProjects: batch.scopes.has("PROJECTS") || hasUnloadedCollabProject,
    refreshMasterData: batch.scopes.has("MASTER_DATA"),
    refreshNotifications: batch.scopes.has("NOTIFICATIONS"),
    collabProjectIdsToRefresh,
  };
}

export function broadcastStateSync(scope: SyncScope, projectId?: string): void {
  if (typeof window === "undefined") return;
  const payload: StateSyncMessage = {
    type: "STATE_UPDATED",
    scope,
    ...(projectId ? { projectId } : {}),
    ts: Date.now(),
  };

  if (typeof BroadcastChannel !== "undefined") {
    let channel: BroadcastChannel | null = null;
    try {
      channel = new BroadcastChannel(SYNC_CHANNEL_NAME);
      channel.postMessage(payload);
      return;
    } catch {
      // Lanjut ke fallback localStorage jika BroadcastChannel gagal dipakai
    } finally {
      try {
        channel?.close();
      } catch {
        // Abaikan error saat menutup kanal
      }
    }
  }

  try {
    window.localStorage.setItem(SYNC_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Abaikan jika localStorage tidak tersedia
  }
}
