import { NextRequest, NextResponse } from "next/server";
import { database } from "@/lib/server/database";
import { identity } from "@/lib/server/model";
export async function GET(req: NextRequest) {
  const db = await database(),
    u = await identity(db, req.cookies.get("bs_session")?.value),
    q = req.nextUrl.searchParams.get("q")?.trim() || "";
  const headers = { "Cache-Control": "private, no-store" };
  if (
    !u?.workspaceId ||
    !["manager", "creator", "moderator"].includes(u.role) ||
    q.length < 2 ||
    q.length > 100
  )
    return NextResponse.json([], { headers });
  const rows = await db.rows<{ kind: string; id: string; title: string }>(
    "SELECT kind,id,title FROM activity_catalog WHERE workspace_id=$1 AND strpos(lower(title),lower($2))>0 ORDER BY (lower(title)=lower($2)) DESC,created DESC LIMIT 10",
    [u.workspaceId, q],
  );
  return NextResponse.json(
    rows.map((r) => ({
      href:
        (r.kind === "campaign"
          ? "/creator/rewards/"
          : ["queue", "poll"].includes(r.kind)
            ? "/creator/activities/"
            : "/creator/live/") + encodeURIComponent(r.id),
      label: r.title,
      group: "Live Console",
    })),
    { headers },
  );
}
