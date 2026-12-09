import { NextResponse } from "next/server";
import { db } from "@/server/db";
import { measureServerTiming } from "@/server/perf-logger";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { headerValue } = await measureServerTiming("db_ping", () => db.$queryRaw`SELECT 1`);
    return NextResponse.json(
      { status: "sehat" },
      { status: 200, headers: { "Server-Timing": headerValue } }
    );
  } catch (err) {
    console.error("Pemeriksaan kesehatan gagal menghubungi database:", err);
    return NextResponse.json({ status: "terganggu" }, { status: 503 });
  }
}
