import { handleHealthGet } from "@/server/api-handlers/health";

export const dynamic = "force-dynamic";

export async function GET() {
  return handleHealthGet();
}
