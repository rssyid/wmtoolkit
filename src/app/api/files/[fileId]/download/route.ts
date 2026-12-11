import { NextRequest } from "next/server";
import { handleFileDownloadGet } from "@/server/api-handlers/file-download";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ fileId: string }> }
) {
  return handleFileDownloadGet(req, context);
}
