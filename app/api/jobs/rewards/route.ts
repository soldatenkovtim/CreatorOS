import {flushMail} from "@/lib/auth/mail";
import {flushPush} from "@/lib/notifications/push";
import { renewSandbox } from "@/lib/business/billing";
import { database } from "@/lib/server/database";
import { advanceActivities } from "@/lib/activities/engine";
import { advanceLiveSessions } from "@/lib/live/engine";
import { sweepWinnerAnnouncements } from "@/lib/integrations/twitch-chat";
import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { hash } from "@/lib/server/security";
import { settleDue } from "@/lib/server/service";

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const headers = { "Cache-Control": "no-store" };
  if (
    !secret ||
    !timingSafeEqual(
      Buffer.from(hash("Bearer " + secret)),
      Buffer.from(hash(req.headers.get("authorization") || "")),
    )
  ) {
    return new NextResponse(null, { status: 403, headers });
  }
  const db = await database();
  const [run] = await db.rows<{ id: string }>(
    "INSERT INTO worker_run(job,status) VALUES('settlement','running') RETURNING id",
  );
  try {
    await settleDue();
    await advanceLiveSessions();
    await advanceActivities();
    await flushPush();
    await flushMail();
    const chat = await sweepWinnerAnnouncements();
    await db.transaction(async (tx) => {
      await renewSandbox(tx);
      await tx.rows("DELETE FROM session_record WHERE expires<=now()");
      await tx.rows("DELETE FROM rate_window WHERE expires<=now()");
      await tx.rows("DELETE FROM twitch_viewer_oauth WHERE expires<=now()");
      await tx.rows("DELETE FROM oauth_state WHERE expires<=now()");
      await tx.rows(
        "DELETE FROM worker_run WHERE started<now()-interval '30 days'",
      );
      await tx.rows(
        "UPDATE worker_run SET status='completed',finished=now() WHERE id=$1::uuid",
        [run.id],
      );
    });
    return NextResponse.json({ ok: true, chat }, { headers });
  } catch {
    await db.rows(
      "UPDATE worker_run SET status='failed',finished=now() WHERE id=$1::uuid",
      [run.id],
    );
    return NextResponse.json({ ok: false }, { status: 503, headers });
  }
}
