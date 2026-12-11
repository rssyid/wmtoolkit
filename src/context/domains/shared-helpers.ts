import type { InitialAppStateResult } from "@/server/initial-state";
import type {
  DailyProgressRecord,
  Project,
  SPKContract,
  WeeklyProgressRecord,
} from "@/types";
import { getTodayWibDateKey } from "@/lib/wib-date";

export type InitialAppStatePayload = Extract<InitialAppStateResult, { success: true }>;

export function formatErrorMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

export function getTodayDateString(now?: Date): string {
  return getTodayWibDateKey(now);
}

export interface SpkProgressSummary {
  spk?: SPKContract;
  targetVolume: number;
  realizedVolume: number;
  remainingVolume: number;
  percentComplete: number;
  unit: string;
}

/**
 * Menghitung ringkasan progres volume SPK secara murni berdasarkan mode progres
 * tiap WBS (`Daily` memakai `dailyProgress` non-`WEEKLY`, `Weekly` memakai
 * `weeklyProgress`), selaras dengan `computeUnifiedRealizedVolume` agar tidak
 * terjadi penghitungan ganda.
 */
export function computeSpkProgressSummary(params: {
  spkId: string;
  spkContracts: readonly SPKContract[];
  projects: readonly Project[];
  dailyProgress: readonly DailyProgressRecord[];
  weeklyProgress: readonly WeeklyProgressRecord[];
}): SpkProgressSummary {
  const { spkId, spkContracts, projects, dailyProgress, weeklyProgress } = params;
  const spk = spkContracts.find((s) => s.id === spkId);
  const targetVolume = spk?.targetVolume || 0;
  const unit = spk?.unit || "Unit";

  const workItemModeById = new Map<string, "Daily" | "Weekly">();
  const scopeProjects = spk
    ? projects.filter((p) => p.id === spk.projectId)
    : projects;
  for (const project of scopeProjects) {
    for (const wi of project.workItems || []) {
      workItemModeById.set(wi.id, wi.progressMode === "Weekly" ? "Weekly" : "Daily");
    }
  }

  const resolveMode = (workItemId?: string): "Daily" | "Weekly" => {
    const targetWorkItemId = workItemId || spk?.workItemId;
    if (targetWorkItemId && workItemModeById.has(targetWorkItemId)) {
      return workItemModeById.get(targetWorkItemId)!;
    }
    return "Daily";
  };

  let rawRealized = 0;

  for (const dp of dailyProgress) {
    if (dp.spkId !== spkId) continue;
    if (dp.periodType === "WEEKLY") continue;
    if (resolveMode(dp.workItemId) !== "Daily") continue;
    rawRealized += Number(dp.actualVolume || 0);
  }

  for (const wp of weeklyProgress) {
    if (wp.spkId !== spkId) continue;
    if (resolveMode(wp.workItemId) !== "Weekly") continue;
    rawRealized += Number(wp.actualVolume || 0);
  }

  const realizedVolume = Math.round(rawRealized * 1000) / 1000;
  const remainingVolume = Math.max(
    0,
    Math.round((targetVolume - realizedVolume) * 1000) / 1000
  );
  const percentComplete =
    targetVolume > 0
      ? Math.min(100, Math.round((realizedVolume / targetVolume) * 100))
      : 0;

  return {
    spk,
    targetVolume,
    realizedVolume,
    remainingVolume,
    percentComplete,
    unit,
  };
}
