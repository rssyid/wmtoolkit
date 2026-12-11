import { describe, it, afterEach } from "node:test";
import assert from "node:assert/strict";
import {
  accumulateSyncScope,
  broadcastStateSync,
  createPendingSyncBatch,
  resolveSyncFlushPlan,
  SYNC_CHANNEL_NAME,
  SYNC_STORAGE_KEY,
  type StateSyncMessage,
} from "@/context/domains/sync-channel";

const originalWindow = globalThis.window;
const originalBroadcastChannel = globalThis.BroadcastChannel;

function restoreGlobals() {
  if (originalWindow === undefined) {
    delete (globalThis as { window?: unknown }).window;
  } else {
    (globalThis as { window?: unknown }).window = originalWindow;
  }

  if (originalBroadcastChannel === undefined) {
    delete (globalThis as { BroadcastChannel?: unknown }).BroadcastChannel;
  } else {
    (globalThis as { BroadcastChannel?: unknown }).BroadcastChannel = originalBroadcastChannel;
  }
}

describe("sync-channel: broadcastStateSync", () => {
  afterEach(() => {
    restoreGlobals();
  });

  it("hanya mengirim lewat BroadcastChannel dan tidak menulis localStorage saat BroadcastChannel tersedia", () => {
    const posted: Array<{ channelName: string; message: StateSyncMessage }> = [];
    let closedCount = 0;
    const storageWrites: Array<{ key: string; value: string }> = [];

    class FakeBroadcastChannel {
      name: string;
      constructor(name: string) {
        this.name = name;
      }
      postMessage(message: StateSyncMessage) {
        posted.push({ channelName: this.name, message });
      }
      close() {
        closedCount += 1;
      }
    }

    (globalThis as { window?: unknown }).window = {
      localStorage: {
        setItem(key: string, value: string) {
          storageWrites.push({ key, value });
        },
      },
    };
    (globalThis as { BroadcastChannel?: unknown }).BroadcastChannel = FakeBroadcastChannel;

    broadcastStateSync("PROJECTS");

    assert.equal(posted.length, 1);
    assert.equal(posted[0].channelName, SYNC_CHANNEL_NAME);
    assert.equal(posted[0].message.type, "STATE_UPDATED");
    assert.equal(posted[0].message.scope, "PROJECTS");
    assert.equal(closedCount, 1);
    assert.equal(storageWrites.length, 0);
  });

  it("memakai fallback localStorage ketika BroadcastChannel tidak tersedia", () => {
    const storageWrites: Array<{ key: string; value: string }> = [];

    (globalThis as { window?: unknown }).window = {
      localStorage: {
        setItem(key: string, value: string) {
          storageWrites.push({ key, value });
        },
      },
    };
    delete (globalThis as { BroadcastChannel?: unknown }).BroadcastChannel;

    broadcastStateSync("COLLAB", "prj-42");

    assert.equal(storageWrites.length, 1);
    assert.equal(storageWrites[0].key, SYNC_STORAGE_KEY);
    const parsed = JSON.parse(storageWrites[0].value) as StateSyncMessage;
    assert.equal(parsed.type, "STATE_UPDATED");
    assert.equal(parsed.scope, "COLLAB");
    assert.equal(parsed.projectId, "prj-42");
  });

  it("memakai fallback localStorage ketika BroadcastChannel gagal mengirim pesan", () => {
    const storageWrites: Array<{ key: string; value: string }> = [];
    let closedCount = 0;

    class BrokenBroadcastChannel {
      postMessage() {
        throw new Error("BroadcastChannel tidak didukung");
      }
      close() {
        closedCount += 1;
      }
    }

    (globalThis as { window?: unknown }).window = {
      localStorage: {
        setItem(key: string, value: string) {
          storageWrites.push({ key, value });
        },
      },
    };
    (globalThis as { BroadcastChannel?: unknown }).BroadcastChannel = BrokenBroadcastChannel;

    broadcastStateSync("MASTER_DATA");

    assert.equal(closedCount, 1);
    assert.equal(storageWrites.length, 1);
    const parsed = JSON.parse(storageWrites[0].value) as StateSyncMessage;
    assert.equal(parsed.scope, "MASTER_DATA");
  });

  it("tidak melakukan apa pun saat window tidak tersedia (SSR)", () => {
    delete (globalThis as { window?: unknown }).window;
    assert.doesNotThrow(() => broadcastStateSync("ALL"));
  });
});

describe("sync-channel: merge scope batch sebelum flush debounce", () => {
  it("mengakumulasi beberapa scope berbeda tanpa saling menimpa", () => {
    const batch = createPendingSyncBatch();
    accumulateSyncScope(batch, "PROJECTS");
    accumulateSyncScope(batch, "MASTER_DATA");
    accumulateSyncScope(batch, "NOTIFICATIONS");

    const plan = resolveSyncFlushPlan(batch, {});
    assert.deepEqual(plan, {
      fullRefresh: false,
      refreshProjects: true,
      refreshMasterData: true,
      refreshNotifications: true,
      collabProjectIdsToRefresh: [],
    });
  });

  it("memisahkan proyek kolaborasi yang sudah dimuat dan yang belum dimuat", () => {
    const batch = createPendingSyncBatch();
    accumulateSyncScope(batch, "COLLAB", "prj-1");
    accumulateSyncScope(batch, "COLLAB", "prj-2");
    accumulateSyncScope(batch, "COLLAB", "prj-1");

    const plan = resolveSyncFlushPlan(batch, { "prj-1": true });
    assert.deepEqual(plan, {
      fullRefresh: false,
      refreshProjects: true,
      refreshMasterData: false,
      refreshNotifications: false,
      collabProjectIdsToRefresh: ["prj-1"],
    });
  });

  it("mereduksi slice reguler ketika ALL ikut masuk tetapi tetap menyegarkan kolaborasi yang sedang dimuat", () => {
    const batch = createPendingSyncBatch();
    accumulateSyncScope(batch, "PROJECTS");
    accumulateSyncScope(batch, "MASTER_DATA");
    accumulateSyncScope(batch, "COLLAB", "prj-9");
    accumulateSyncScope(batch, "ALL");

    const plan = resolveSyncFlushPlan(batch, { "prj-9": true });
    assert.deepEqual(plan, {
      fullRefresh: true,
      refreshProjects: false,
      refreshMasterData: false,
      refreshNotifications: false,
      collabProjectIdsToRefresh: ["prj-9"],
    });
  });

  it("menganggap COLLAB tanpa projectId sebagai fullRefresh ALL", () => {
    const batch = createPendingSyncBatch();
    accumulateSyncScope(batch, "COLLAB", "   ");

    const plan = resolveSyncFlushPlan(batch, {});
    assert.deepEqual(plan, {
      fullRefresh: true,
      refreshProjects: false,
      refreshMasterData: false,
      refreshNotifications: false,
      collabProjectIdsToRefresh: [],
    });
  });

  it("mengembalikan rencana kosong ketika belum ada scope yang masuk", () => {
    const batch = createPendingSyncBatch();
    const plan = resolveSyncFlushPlan(batch, { "prj-1": true });
    assert.deepEqual(plan, {
      fullRefresh: false,
      refreshProjects: false,
      refreshMasterData: false,
      refreshNotifications: false,
      collabProjectIdsToRefresh: [],
    });
  });
});
