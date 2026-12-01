import { NextRequest, NextResponse } from "next/server";
import { database } from "@/lib/server/database";
import { identity } from "@/lib/server/model";
import { exportAccount } from "@/lib/business/core";
export async function GET(req: NextRequest) {
  const db = await database();
  return db.transaction(async (tx) => {
    const user = await identity(tx, req.cookies.get("bs_session")?.value);
    if (!user)
      return new Response(null, {
        status: 401,
        headers: { "Cache-Control": "no-store" },
      });
    return NextResponse.json(await exportAccount(tx, user.id), {
      headers: {
        "Cache-Control": "private, no-store",
        "Content-Disposition": 'attachment; filename="backstage-export.json"',
      },
    });
  });
}
