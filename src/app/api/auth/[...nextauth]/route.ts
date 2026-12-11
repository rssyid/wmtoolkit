import { NextRequest } from "next/server";
import { handlers } from "@/auth";
import { handleAuthPost } from "@/server/api-handlers/auth-route";

export const GET = handlers.GET;

export async function POST(req: NextRequest) {
  return handleAuthPost(req);
}
