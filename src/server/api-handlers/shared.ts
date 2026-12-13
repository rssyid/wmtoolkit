import type { SessionUser } from "@/server/auth-guard";

/**
 * Mengambil pengguna sesi aktif secara lazy agar handler API tetap mudah diuji dengan dependency injection.
 */
export async function defaultGetCurrentUser(): Promise<SessionUser | null> {
  const { getCurrentUser } = await import("@/server/auth-guard");
  return getCurrentUser();
}
