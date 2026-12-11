import { NextResponse } from "next/server";
import { measureServerTiming } from "@/server/perf-logger";

export interface HealthHandlerDeps {
  pingDb?: () => Promise<unknown>;
}

async function defaultPingDb(): Promise<unknown> {
  const { db } = await import("@/server/db");
  return db.$queryRaw`SELECT 1`;
}

export async function handleHealthGet(deps: HealthHandlerDeps = {}): Promise<NextResponse> {
  const pingDb = deps.pingDb ?? defaultPingDb;
  try {
    const { headerValue } = await measureServerTiming("db_ping", () => pingDb());
    return NextResponse.json(
      { status: "sehat" },
      { status: 200, headers: { "Server-Timing": headerValue } }
    );
  } catch (err) {
    console.error("Pemeriksaan kesehatan gagal menghubungi database:", err);
    return NextResponse.json({ status: "terganggu" }, { status: 503 });
  }
}
