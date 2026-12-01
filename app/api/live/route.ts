import { browserLanguage } from "@/lib/i18n/locale";
import type { NextRequest } from "next/server";
import { z } from "zod";
import { sameOrigin } from "@/lib/server/origin";
import { readBody } from "@/lib/server/request-body";
import { identity, check } from "@/lib/server/model";
import { hash } from "@/lib/server/security";
import { database } from "@/lib/server/database";
import { assignWinner, createPool, managerWorkspace } from "@/lib/live/stock";
import { liveAction } from "@/lib/live/engine";
import { json, failure } from "@/lib/live/http";
import { postSessionChat } from "@/lib/integrations/twitch-chat";
export async function POST(req: NextRequest) {
  if (!sameOrigin(req))
    return json({ error: "Недопустимый источник запроса" }, 403);
  if (!req.headers.get("content-type")?.startsWith("application/json"))
    return json({ error: "Требуется JSON" }, 415);
  try {
    const token = req.cookies.get("bs_session")?.value,
      db = await database(),
      user = await identity(db, token);
    check(user, "Войдите в аккаунт", 401);
    const { action, payload } = z
      .object({
        action: z.string().min(1).max(24),
        payload: z.record(z.string(), z.unknown()),
      })
      .parse(await readBody(req));
    const bucket = hash(
      "live:" + user.id + (action === "share" ? ":chat" : ""),
    );
    const [rate] = await db.rows<{ n: number }>(
      `INSERT INTO rate_window VALUES($1,1,now()+interval '1 minute') ON CONFLICT(bucket) DO UPDATE SET count=CASE WHEN rate_window.expires<=now() THEN 1 ELSE rate_window.count+1 END,expires=CASE WHEN rate_window.expires<=now() THEN excluded.expires ELSE rate_window.expires END RETURNING count AS n`,
      [bucket],
    );
    check(
      rate.n <= (action === "share" ? 4 : 90),
      "Слишком много запросов. Повторите через минуту.",
      429,
    );
    if (action === "pool")
      return json({ ok: true, ...(await createPool(token, payload)) });
    if (action === "assign")
      return json({ ok: true, ...(await assignWinner(token, payload)) });
    if (action === "share") {
      const { id } = z.object({ id: z.uuid() }).parse(payload),
        manager = await managerWorkspace(db, token);
      const [session] = await db.rows(
        "SELECT id FROM live_session WHERE id=$1 AND workspace_id=$2 AND status='open' AND (ends IS NULL OR ends>now()) AND settings->>'source'='public'",
        [id, manager.workspace],
      );
      check(session, "Приём по ссылке недоступен", 409);
      await postSessionChat(manager.workspace, id);
      return json({ ok: true, id });
    }
    return json({
      ok: true,
      ...(await liveAction(
        action,
        payload,
        token,
        browserLanguage(req.headers.get("accept-language")),
      )),
    });
  } catch (e) {
    return failure(e);
  }
}
