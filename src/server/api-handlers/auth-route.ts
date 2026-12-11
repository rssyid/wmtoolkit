import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, extractClientIp } from "@/server/rate-limit";

export interface AuthPostHandlerDeps {
  checkRateLimit?: typeof checkRateLimit;
  extractClientIp?: typeof extractClientIp;
  nextAuthPost?: (req: NextRequest) => Promise<Response>;
}

async function defaultNextAuthPost(req: NextRequest): Promise<Response> {
  const { handlers } = await import("@/auth");
  return handlers.POST(req);
}

export async function handleAuthPost(
  req: NextRequest,
  deps: AuthPostHandlerDeps = {}
): Promise<Response> {
  const checkRateLimitFn = deps.checkRateLimit ?? checkRateLimit;
  const extractClientIpFn = deps.extractClientIp ?? extractClientIp;
  const nextAuthPostFn = deps.nextAuthPost ?? defaultNextAuthPost;

  if (req.nextUrl.pathname.endsWith("/callback/credentials")) {
    const ip = extractClientIpFn(req);
    const limitCheck = await checkRateLimitFn(`login:ip:${ip}`, {
      limit: 30,
      windowMs: 15 * 60 * 1000,
    });
    if (!limitCheck.allowed) {
      return NextResponse.json(
        {
          error:
            "Terlalu banyak percobaan masuk dari alamat IP ini. Tunggu beberapa menit lalu coba lagi.",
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

  return nextAuthPostFn(req);
}
