import { NextRequest, NextResponse } from "next/server";
import { handlers } from "@/auth";
import { checkRateLimit, extractClientIp } from "@/server/rate-limit";

export const GET = handlers.GET;

export async function POST(req: NextRequest) {
  if (req.nextUrl.pathname.endsWith("/callback/credentials")) {
    const ip = extractClientIp(req);
    const limitCheck = checkRateLimit(`login:ip:${ip}`, {
      limit: 20,
      windowMs: 15 * 60 * 1000,
    });
    if (!limitCheck.allowed) {
      return NextResponse.json(
        {
          error:
            "Terlalu banyak percobaan login dari alamat IP ini. Silakan coba lagi beberapa menit lagi.",
        },
        {
          status: 429,
          headers: {
            "Retry-After": String(limitCheck.retryAfterSeconds),
          },
        }
      );
    }
  }

  return handlers.POST(req);
}
