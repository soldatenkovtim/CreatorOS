import type { NextRequest } from "next/server";
import { dashboard } from "@/lib/live/dashboard";
import { json, failure } from "@/lib/live/http";
export async function GET(req: NextRequest) {
  try {
    return json({
      data: await dashboard(req.cookies.get("bs_session")?.value),
    });
  } catch (e) {
    return failure(e);
  }
}
