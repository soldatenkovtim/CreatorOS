import { requestLanguage } from "@/lib/i18n/request";
import { authEvent } from "@/lib/auth/events";
import { deliver, mailReady } from "@/lib/auth/mail";
import { returnPath } from "@/lib/auth/return";
import { database } from "@/lib/server/database";
import { identity } from "@/lib/server/model";
import { message } from "@/lib/i18n/messages";
import { readBody } from "@/lib/server/request-body";
import { sameOrigin } from "@/lib/server/origin";
import { after, NextRequest, NextResponse } from "next/server";
import { ZodError } from "zod";
import { mutate, ServiceError } from "@/lib/server/service";
export const runtime = "nodejs";
export async function POST(req: NextRequest) {
  const language = await requestLanguage();
  function json(
    body: { error?: string; ok?: boolean; id?: unknown; code?: unknown },
    status = 200,
  ) {
    if (body.error) body = { ...body, error: message(language, body.error) };
    return NextResponse.json(body, {
      status,
      headers: { "Cache-Control": "private, no-store" },
    });
  }
  if (!sameOrigin(req))
    return json({ error: "Недопустимый источник запроса" }, 403);
  if (!req.headers.get("content-type")?.startsWith("application/json"))
    return json({ error: "Требуется JSON" }, 415);
  try {
    const input = await readBody(req);
    if (!input || typeof input.action !== "string")
      return json({ error: "Не указано действие" }, 400);
    const token = req.cookies.get("bs_session")?.value;
    const client = process.env.VERCEL
      ? req.headers.get("x-vercel-forwarded-for") || "vercel"
      : "local";
    const isAuth = input.action === "register" || input.action === "login";
    const context =
      returnPath(typeof input.next === "string" ? input.next : null) || "";
    const result = await mutate(
      input.action,
      input.payload,
      token,
      client,
      req.cookies.get("bs_ref")?.value,
      req.cookies.get("bs_acq_choice")?.value === "yes"
        ? req.cookies.get("bs_acq")?.value
        : undefined,
    ).catch(async (e) => {
      if (isAuth && e instanceof ServiceError && e.status !== 429)
        await authEvent(
          await database(),
          "auth.failed",
          "email",
          null,
          context,
        );
      throw e;
    });
    if (isAuth && result.token) {
      const db = await database(),
        user = await identity(db, result.token);
      await authEvent(db, "auth.completed", "email", user?.id ?? null, context);
      if (input.action === "register" && user?.email && mailReady()) {
        const { id, email } = user;
        after(async () => {
          try {
            await deliver(id, email!, "verify", language);
          } catch {
            console.error("Verification delivery failed");
          }
        });
      }
    }
    const response = json({ ok: true, id: result.id, code: result.code });
    if (result.token || result.clearSession)
      response.cookies.set("bs_session", result.token || "", {
        httpOnly: true,
        sameSite: "lax",
        secure: req.nextUrl.protocol === "https:",
        path: "/",
        maxAge: result.clearSession ? 0 : 30 * 86400,
      });
    return response;
  } catch (e) {
    if (e instanceof ServiceError) return json({ error: e.message }, e.status);
    if (e instanceof ZodError)
      return json(
        {
          error:
            "Проверьте поля формы: " +
            e.issues.map((i) => i.path.join(".")).join(", "),
        },
        400,
      );
    console.error(
      "Backstage action failed",
      e instanceof Error ? e.name : "unknown",
    );
    return json(
      { error: "Не удалось выполнить действие. Повторите попытку." },
      500,
    );
  }
}
