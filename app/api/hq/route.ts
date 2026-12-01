import { NextRequest, NextResponse } from "next/server";
import { database } from "@/lib/server/database";
import { hqSection } from "@/lib/business/hq";
import { ServiceError } from "@/lib/server/model";
export async function GET(req: NextRequest) {
  const headers = { "Cache-Control": "private,no-store" };
  try {
    const data = await hqSection(
      await database(),
      req.cookies.get("bs_session")?.value,
      req.nextUrl.searchParams.get("section") || "",
      req.nextUrl.searchParams.get("q") || "",
      {
        role: req.nextUrl.searchParams.get("role") || "",
        status: req.nextUrl.searchParams.get("status") || "",
      },
    );
    return NextResponse.json(
      { section: data.section, rows: data.rows },
      { headers },
    );
  } catch (e) {
    if (e instanceof ServiceError)
      return new Response(null, { status: e.status, headers });
    throw e;
  }
}
