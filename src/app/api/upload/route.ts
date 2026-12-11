import { NextRequest } from "next/server";
import { handleUploadPost } from "@/server/api-handlers/upload";

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  return handleUploadPost(req);
}
