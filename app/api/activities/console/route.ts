import type { NextRequest } from "next/server";
import { consoleState } from "@/lib/activities/read";
import { json, failure } from "@/lib/live/http";
export async function GET(req: NextRequest) {
  try {
    return json({
      data: await consoleState(req.cookies.get("bs_session")?.value),
    });
  } catch (e) {
    return failure(e);
  }
}
