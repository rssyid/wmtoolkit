import { NextRequest } from "next/server";
import { handleUploadPresignPost } from "@/server/api-handlers/upload-presign";

export const maxDuration = 30;

export async function POST(req: NextRequest) {
  return handleUploadPresignPost(req);
}
