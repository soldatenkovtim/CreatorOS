import { browserLanguage } from "@/lib/i18n/locale";
import { message } from "@/lib/i18n/messages";
import { readBody } from "@/lib/server/request-body";
import { sameOrigin } from "@/lib/server/origin";
import { NextRequest, NextResponse } from "next/server";
import { ZodError } from "zod";
import { mutate, ServiceError } from "@/lib/server/service";
export const runtime = "nodejs";
export async function POST(req: NextRequest) {
  const language = browserLanguage(req.headers.get("accept-language"));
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
    const result = await mutate(
      input.action,
      input.payload,
      token,
      client,
      req.cookies.get("bs_ref")?.value,
      req.cookies.get("bs_acq_choice")?.value === "yes"
        ? req.cookies.get("bs_acq")?.value
        : undefined,
    );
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
