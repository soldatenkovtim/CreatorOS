import type { NextRequest } from "next/server";
import { z } from "zod";
import { activityState } from "@/lib/activities/read";
import { json, failure } from "@/lib/live/http";
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const id = z.uuid().parse((await params).id),
      view = z
        .enum(["public", "control", "overlay"])
        .parse(req.nextUrl.searchParams.get("view") || "public");
    return json({
      data: await activityState(id, view, req.cookies.get("bs_session")?.value),
    });
  } catch (e) {
    return failure(e);
  }
}
