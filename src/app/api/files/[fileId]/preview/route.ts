import { NextRequest } from "next/server";
import { handleFilePreviewGet } from "@/server/api-handlers/file-preview";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ fileId: string }> }
) {
  return handleFilePreviewGet(req, context);
}
