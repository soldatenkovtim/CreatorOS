import { after, NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { sameOrigin } from "@/lib/server/origin";
import { readBody } from "@/lib/server/request-body";
import { database } from "@/lib/server/database";
import { identity, check, ServiceError } from "@/lib/server/model";
import { deliver, mailReady } from "@/lib/auth/mail";
import { limit, manage, redeem } from "@/lib/auth/operations";
import { authText, type AuthKey } from "@/lib/auth/text";
import { authEvent } from "@/lib/auth/events";
import { requestLanguage } from "@/lib/i18n/request";
export async function POST(req: NextRequest) {
  const lang = await requestLanguage(),
    t = authText(lang);
  const reply = (key: AuthKey, status = 200) =>
    NextResponse.json(
      { message: t(key) },
      { status, headers: { "Cache-Control": "no-store" } },
    );
  try {
    check(
      sameOrigin(req) &&
        req.headers.get("content-type")?.startsWith("application/json"),
      "failed",
      403,
    );
    const p = await readBody(req),
      action = z
        .enum([
          "forgot",
          "resend",
          "addEmail",
          "verify",
          "reset",
          "add",
          "change",
          "unlink",
          "revoke",
        ])
        .parse(p.action);
    const db = await database(),
      session = req.cookies.get("bs_session")?.value,
      user = await identity(db, session);
    const client = process.env.VERCEL
      ? req.headers.get("x-vercel-forwarded-for") || "vercel"
      : "local";
    await limit(db, [client, user?.id || "", action].join("/"), 20);
    if (["forgot", "resend", "addEmail"].includes(action)) {
      check(mailReady(), "mailOff", 503);
      if (action !== "forgot") check(user, "wrong", 401);
      const address = z
        .email()
        .max(254)
        .parse(action === "resend" ? user?.email : p.email)
        .toLowerCase();
      await limit(db, action + ":" + address, 5);
      if (action === "forgot") {
        await authEvent(db, "password_reset.requested", "email");
        after(async () => {
          try {
            const [account] = await db.rows<{ id: string }>(
              "SELECT id FROM account WHERE email=$1 AND password IS NOT NULL",
              [address],
            );
            if (account) await deliver(account.id, address, "reset", lang);
          } catch {
            console.error("Password recovery delivery failed");
          }
        });
      } else {
        check(action !== "addEmail" || !user!.email, "invalid", 409);
        await deliver(
          user!.id,
          address,
          action === "resend" ? "verify" : "add",
          lang,
        );
      }
      return reply("sent");
    }
    if (action === "reset" || action === "add" || action === "verify")
      await redeem(action, p.token, p.newPassword, session,lang);
    else await manage(action, session, p.password, p.newPassword,lang);
    return reply("done");
  } catch (e) {
    const key =
      e instanceof ServiceError &&
      ["invalid", "busy", "wrong", "unlinkHint", "mailOff"].includes(e.message)
        ? (e.message as AuthKey)
        : "failed";
    return reply(
      key,
      e instanceof ServiceError
        ? e.status
        : e instanceof z.ZodError
          ? 400
          : 500,
    );
  }
}
