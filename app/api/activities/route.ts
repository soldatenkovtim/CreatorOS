import { type NextRequest } from "next/server";
import { z } from "zod";
import { sameOrigin } from "@/lib/server/origin";
import { readBody } from "@/lib/server/request-body";
import { check, identity } from "@/lib/server/model";
import { database } from "@/lib/server/database";
import { json, failure } from "@/lib/live/http";
import { activityAction } from "@/lib/activities/engine";
export async function POST(req: NextRequest) {
  try {
    check(sameOrigin(req), "Недопустимый источник запроса", 403);
    check(
      req.headers.get("content-type")?.startsWith("application/json"),
      "Требуется JSON",
      415,
    );
    const token = req.cookies.get("bs_session")?.value,
      db = await database(),
      u = await identity(db, token);
    check(u, "Требуется вход", 401);
    const { action, payload } = z
      .object({
        action: z.string().min(1).max(24),
        payload: z.record(z.string(), z.unknown()),
      })
      .parse(await readBody(req));
    const share = action === "share";
    const [r] = await db.rows<{ n: number }>(
      "INSERT INTO rate_window VALUES($1,1,now()+interval '1 minute') ON CONFLICT(bucket) DO UPDATE SET count=CASE WHEN rate_window.expires<=now() THEN 1 ELSE rate_window.count+1 END,expires=CASE WHEN rate_window.expires<=now() THEN excluded.expires ELSE rate_window.expires END RETURNING count AS n",
      ["activity:" + u.id + (share ? ":share" : "")],
    );
    check(r.n <= (share ? 4 : 90), "Слишком много запросов", 429);
    return json({
      ok: true,
      ...(await activityAction(action, payload, token)),
    });
  } catch (e) {
    return failure(e);
  }
}
