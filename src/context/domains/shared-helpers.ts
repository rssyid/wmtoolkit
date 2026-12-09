import type { InitialAppStateResult } from "@/server/initial-state";

export type InitialAppStatePayload = Extract<InitialAppStateResult, { success: true }>;

export function formatErrorMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

export function getTodayDateString(): string {
  return new Date().toISOString().split("T")[0];
}
