import { NextRequest, after } from "next/server";
import { liveEntryPage, liveState } from "@/lib/live/engine";
import { json, failure } from "@/lib/live/http";
import { stockState } from "@/lib/live/stock";
import {
  twitchChatStatus,
  sweepWinnerAnnouncements,
} from "@/lib/integrations/twitch-chat";
import { database } from "@/lib/server/database";
import { identity } from "@/lib/server/model";
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params,
      token = req.cookies.get("bs_session")?.value,
      view = req.nextUrl.searchParams.get("view") || "public";
    if (view === "entries") {
      const q = req.nextUrl.searchParams;
      const offset = Number(q.get("offset") || 0);
      if (!Number.isSafeInteger(offset) || offset < 0)
        return json({ error: "Некорректная страница" }, 400);
      return json({
        data: await liveEntryPage(id, token, {
          q: (q.get("q") || "").slice(0, 100),
          status: q.get("status") || "all",
          offset,
        }),
      });
    }
    if (view === "stock") return json({ data: await stockState(token, id) });
    if (!["manage", "public", "overlay", "claim"].includes(view))
      return json({ error: "Неизвестный режим" }, 400);
    const data = await liveState(
      id,
      token,
      view === "manage" ? "control" : view === "overlay" ? "overlay" : "public",
    );
    const actor =
      view === "manage" ? await identity(await database(), token) : null;
    const chat = actor?.workspaceId
      ? await twitchChatStatus(actor.workspaceId)
      : undefined;
    if (
      chat?.canSend &&
      data.results.some(
        (r) => r.status !== "replaced" && Date.parse(r.revealAt) <= Date.now(),
      )
    ) {
      if (actor?.workspaceId) {
        const workspaceId = actor.workspaceId;
        after(async () => {
          try {
            await sweepWinnerAnnouncements({ workspaceId, sessionId: id });
          } catch {
            console.error("Chat notification deferred");
          }
        });
      }
    }
    return json({ data, chat, serverTime: data.serverNow });
  } catch (e) {
    return failure(e);
  }
}
