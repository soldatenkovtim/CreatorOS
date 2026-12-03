import {requestLanguage} from "@/lib/i18n/request";
import { returnPath } from "@/lib/auth/return";
import { browserLanguage } from "@/lib/i18n/locale";
import { message } from "@/lib/i18n/messages";
import { sameOrigin } from "@/lib/server/origin";
import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  configuration,
  beginTwitch,
  disconnectTwitch,
  finishTwitch,
  validateConnections,
} from "@/lib/integrations/twitch";
import { ServiceError, identity, check } from "@/lib/server/model";
import { beginViewer, finishViewer } from "@/lib/integrations/twitch-viewer";
import {
  chatWebhookAvailable,
  handleWebhook,
  retireChat,
} from "@/lib/integrations/twitch-chat";
import { database } from "@/lib/server/database";
import { hash } from "@/lib/server/security";

type Context = { params: Promise<{ operation: string }> };
const headers = {
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
};
function result(req: NextRequest, status: string) {
  const url = new URL("/creator/integrations", req.url);
  url.searchParams.set("twitch", status);
  return NextResponse.redirect(url, { status: 303, headers });
}
function failure(req: NextRequest, error: unknown) {
  const messages: Record<number, string> = {
    401: "forbidden",
    403: "forbidden",
    410: "expired",
    409: "busy",
    429: "busy",
    503: "unavailable",
  };
  return result(
    req,
    error instanceof ServiceError
      ? (messages[error.status] ?? "failed")
      : "failed",
  );
}
async function startViewer(req: NextRequest, remove = false) {
  try {
    const next = remove
      ? "/viewer/profile"
      : req.nextUrl.searchParams.get("next") || "";
    const login = await beginViewer(
      next,
      req.cookies.get("bs_session")?.value,
      remove,
      process.env.VERCEL
        ? req.headers.get("x-vercel-forwarded-for") || "vercel"
        : "local",
    );
    const response = NextResponse.redirect(login.url, { status: 303, headers });
    response.cookies.set("bs_twitch_browser", login.browser, {
      path: "/api/twitch/callback",
      httpOnly: true,
      secure: login.url.searchParams.get("redirect_uri")?.startsWith("https:"),
      sameSite: "lax",
      maxAge: 600,
    });
    return response;
  } catch (e) {
    const url = new URL("/auth/login", req.url);
    url.searchParams.set(
      "twitch",
      e instanceof ServiceError && e.status === 429 ? "busy" : "unavailable",
    );
    const next = returnPath(req.nextUrl.searchParams.get("next"));
    if (next) url.searchParams.set("next", next);
    return NextResponse.redirect(url, { status: 303, headers });
  }
}
async function receive(req: NextRequest) {
  try {
    const reader = req.body?.getReader(),
      chunks: Uint8Array[] = [];
    let size = 0;
    check(reader, "Требуется тело сообщения");
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 131072) {
        await reader.cancel();
        throw new ServiceError(413, "Сообщение слишком большое");
      }
      chunks.push(value);
    }
    const challenge = await handleWebhook(
      Buffer.concat(chunks).toString("utf8"),
      req.headers,
      req.nextUrl.searchParams.get("link") || "",
    );
    return new NextResponse(challenge, {
      status: challenge ? 200 : 204,
      headers: { ...headers, "Content-Type": "text/plain" },
    });
  } catch (e) {
    return new NextResponse(null, {
      status:
        e instanceof ServiceError
          ? e.status
          : e instanceof SyntaxError ||
              (e instanceof Error && e.name === "ZodError")
            ? 400
            : 503,
      headers,
    });
  }
}
export async function GET(req: NextRequest, { params }: Context) {
  const { operation } = await params;
  if (operation === "viewer") return startViewer(req);
  if (operation === "validate") {
    const secret = process.env.CRON_SECRET;
    if (
      !secret ||
      !timingSafeEqual(
        Buffer.from(hash("Bearer " + secret)),
        Buffer.from(hash(req.headers.get("authorization") ?? "")),
      )
    ) {
      return new NextResponse(null, { status: 403, headers });
    }
    try {
      const report = await validateConnections();
      return NextResponse.json(report, {
        status: report.failed ? 502 : 200,
        headers,
      });
    } catch {
      return NextResponse.json(
        {
          error: message(
            browserLanguage(req.headers.get("accept-language")),
            "Проверка временно недоступна",
          ),
        },
        { status: 503, headers },
      );
    }
  }
  if (operation !== "callback")
    return new NextResponse(null, {
      status: 405,
      headers: { ...headers, Allow: "POST" },
    });
  try {
    const query = req.nextUrl.searchParams;
    if (query.get("state")?.startsWith("v_")) {
      const outcome = await finishViewer(
        query.get("state") || "",
        req.cookies.get("bs_twitch_browser")?.value || "",
        query.get("error") ? null : query.get("code"),
        req.cookies.get("bs_session")?.value,
        req.cookies.get("bs_ref")?.value,
        req.cookies.get("bs_acq_choice")?.value === "yes"
          ? req.cookies.get("bs_acq")?.value
          : undefined,
        await requestLanguage(),
      );
      const response = NextResponse.redirect(new URL(outcome.next, configuration()!.redirect), {
        status: 303,
        headers,
      });
      const secure =
        process.env.TWITCH_REDIRECT_URI?.startsWith("https:") || false;
      response.cookies.set("bs_twitch_browser", "", {
        maxAge: 0,
        path: "/api/twitch/callback",
        httpOnly: true,
        sameSite: "lax",
        secure,
      });
      if (outcome.token || outcome.removed)
        response.cookies.set("bs_session", outcome.token || "", {
          maxAge: outcome.removed ? 0 : 30 * 86400,
          path: "/",
          httpOnly: true,
          sameSite: "lax",
          secure,
        });
      return response;
    }
    const status = await finishTwitch(
      req.cookies.get("bs_session")?.value ?? "",
      query.get("state") ?? "",
      query.get("error") ? null : query.get("code"),
    );
    return result(req, status);
  } catch (error) {
    if (req.nextUrl.searchParams.get("state")?.startsWith("v_"))
      return NextResponse.redirect(
        new URL("/auth/login?twitch=invalid", configuration()?.redirect ?? req.url),
        { status: 303, headers },
      );
    return failure(req, error);
  }
}
export async function POST(req: NextRequest, { params }: Context) {
  const { operation } = await params;
  if (operation === "events") return receive(req);
  if (
    !["connect", "chat-connect", "disconnect", "delete-start"].includes(
      operation,
    )
  )
    return new NextResponse(null, {
      status: 405,
      headers: { ...headers, Allow: "GET" },
    });
  if (!sameOrigin(req)) return new NextResponse(null, { status: 403, headers });
  if (operation === "delete-start") return startViewer(req, true);
  const session = req.cookies.get("bs_session")?.value;
  if (!session) return result(req, "forbidden");
  try {
    if (operation === "chat-connect") {
      check(
        chatWebhookAvailable(),
        "Требуется HTTPS и настройка EventSub",
        503,
      );
      return NextResponse.redirect(await beginTwitch(session, true), {
        status: 303,
        headers,
      });
    }
    if (operation === "connect")
      return NextResponse.redirect(await beginTwitch(session), {
        status: 303,
        headers,
      });
    const actor = await identity(await database(), session);
    check(
      actor?.workspaceId && ["creator", "manager"].includes(actor.role),
      "Недостаточно прав",
      403,
    );
    await retireChat(actor.workspaceId);
    await disconnectTwitch(session);
    return result(req, "disconnected");
  } catch (error) {
    return failure(req, error);
  }
}
