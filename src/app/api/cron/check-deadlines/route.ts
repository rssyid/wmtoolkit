import { NextRequest } from "next/server";
import {
  handleCronCheckDeadlinesGet,
  handleCronCheckDeadlinesPost,
} from "@/server/api-handlers/cron-check-deadlines";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  return handleCronCheckDeadlinesGet(req);
}

export async function POST(req: NextRequest) {
  return handleCronCheckDeadlinesPost(req);
}
