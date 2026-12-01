import { attributionWindow } from "@/lib/business/attribution";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { database } from "@/lib/server/database";
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ code: string }> },
) {
  const { code } = await params;
  if (
    !z.uuid().safeParse(code).success ||
    !(
      await (
        await database()
      ).rows(
        "UPDATE referral_link SET visits=visits+1 WHERE code=$1::uuid RETURNING code",
        [code],
      )
    ).length
  )
    return new Response(null, { status: 404 });
  const next = req.nextUrl.searchParams.get("next") || "";
  const response = NextResponse.redirect(
    new URL(
      /^\/(?:[arc]\/[A-Za-z0-9_-]{1,100})$/.test(next)
        ? next
        : "/auth/register",
      req.url,
    ),
    303,
  );
  response.headers.set("Cache-Control", "private, no-store");
  if (!req.cookies.get("bs_ref") && !req.cookies.get("bs_session"))
    response.cookies.set("bs_ref", code, {
      httpOnly: true,
      secure: req.nextUrl.protocol === "https:",
      sameSite: "lax",
      path: "/",
      maxAge: attributionWindow() * 86400,
    });
  return response;
}
