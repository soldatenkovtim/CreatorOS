import { NextRequest, NextResponse } from "next/server";
import { readBody } from "@/lib/server/request-body";
import { sameOrigin } from "@/lib/server/origin";
import { identity, check, ServiceError } from "@/lib/server/model";
import { database } from "@/lib/server/database";
import { registerDevice } from "@/lib/notifications/push";
import { requestLanguage } from "@/lib/i18n/request";
import { hash } from "@/lib/server/security";
import { limit } from "@/lib/auth/operations";
export async function POST(req: NextRequest) {
  const reply = (status: number, data: unknown = {}) =>
    NextResponse.json(data, {
      status,
      headers: { "Cache-Control": "no-store" },
    });
  try {
    check(
      sameOrigin(req) &&
        req.headers.get("content-type")?.startsWith("application/json"),
      "Forbidden",
      403,
    );
    const db = await database(),
      u = await identity(db, req.cookies.get("bs_session")?.value);
    check(u, "Unauthorized", 401);
    const body = await readBody(req);
    await limit(db, "push:" + u.id, 40);
    if (body.action === "remove" || body.action === "read") {
      check(
        typeof body.endpoint === "string" && body.endpoint.length <= 2048,
        "Invalid endpoint",
      );
      const id = hash(body.endpoint);
      if (body.action === "read") {
        const [r] = await db.rows(
          "SELECT reward,queue FROM push_device WHERE id=$1 AND account_id=$2",
          [id, u.id],
        );
        return reply(200, r || null);
      }
      await db.rows("DELETE FROM push_device WHERE account_id=$1 AND id=$2", [
        u.id,
        id,
      ]);
    } else if (body.action === "save")
      await registerDevice(u.id, body, await requestLanguage());
    else return reply(400);
    return reply(200);
  } catch (e) {
    return reply(e instanceof ServiceError ? e.status : 400);
  }
}
