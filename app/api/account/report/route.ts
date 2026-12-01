import { NextRequest, NextResponse } from "next/server";
import { database } from "@/lib/server/database";
import { check, identity, ServiceError } from "@/lib/server/model";
import { advancedReport } from "@/lib/business/core";
import { message } from "@/lib/i18n/messages";
import { browserLanguage } from "@/lib/i18n/locale";
export async function GET(req: NextRequest) {
  const db = await database(),
    headers = { "Cache-Control": "private,no-store" };
  try {
    const u = await identity(db, req.cookies.get("bs_session")?.value);
    check(u, "Войдите в аккаунт", 401);
    check(u.workspaceId, "Недостаточно прав", 403);
    return NextResponse.json(await advancedReport(db, u.id, u.workspaceId), {
      headers,
    });
  } catch (e) {
    if (e instanceof ServiceError)
      return NextResponse.json(
        {
          error: message(
            browserLanguage(req.headers.get("accept-language")),
            e.message,
          ),
        },
        { status: e.status, headers },
      );
    throw e;
  }
}
