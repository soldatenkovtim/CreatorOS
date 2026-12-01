import { readAnnouncement } from "./announcements";
import { database } from "../server/database";
import { check, identity } from "../server/model";
import { advance, iso, type Row } from "./core";
import { advanceLiveSessions } from "../live/engine";
import { advanceActivities } from "./engine";
import { twitchChatStatus, streamSnapshot } from "../integrations/twitch-chat";
import type { ConsoleData, Snapshot, Entry, Item, FeedItem } from "./types";
export const emptyConsole: ConsoleData = {
  items: [],
  presets: [],
  legacy: [],
  attention: [],
  stream: null,
  connected: false,
  chat: false,
  canManage: false,
  demo: true,
};
export async function activityState(
  id: string,
  view: "public" | "control" | "overlay",
  token?: string,
): Promise<Snapshot> {
  const db = await database(),
    user = view === "overlay" ? null : await identity(db, token);
  const snapshot = await db.transaction(async (tx) => {
    const [s] = await tx.rows<Row>(
      "SELECT * FROM activity_session WHERE id=$1 FOR UPDATE",
      [id],
    );
    check(s, "Активность не найдена", 404);
    const staff =
      user?.workspaceId === s.workspace_id &&
      ["creator", "manager", "moderator", "admin"].includes(user.role);
    const control = view === "control";
    check(!control || staff, "Доступ закрыт", 403);
    check(control || s.status !== "draft", "Активность не опубликована", 404);
    await advance(tx, s);
    const [space] = await tx.rows<{
      name: string;
      slug: string;
      avatar: string;
    }>("SELECT name,slug,avatar FROM workspace WHERE id=$1", [s.workspace_id]);
    const [count] = await tx.rows<{ n: number }>(
      "SELECT count(*)::int AS n FROM activity_entry WHERE session_id=$1 AND status IN ('voted','waiting','called','confirmed','in_progress','completed')",
      [id],
    );
    const entries = await tx.rows<Entry & { mine: boolean }>(
      `WITH sorted AS (SELECT e.*,CASE WHEN status='waiting' THEN row_number() OVER(PARTITION BY status ORDER BY rank,id)::int ELSE 0 END AS position FROM activity_entry e WHERE session_id=$1)
 SELECT e.id,a.name,e.status,e.position,e.deadline,e.choices,e.fields,(e.account_id=$2) AS mine FROM sorted e JOIN account a ON a.id=e.account_id WHERE $3::boolean OR e.account_id=$2 OR ($4::boolean AND e.status IN ('called','in_progress','confirmed')) ORDER BY e.rank,e.id`,
      [id, user?.id ?? null, control, s.kind === "queue"],
    );
    const clean = (e: Entry) => ({
      id: e.id,
      name: e.name,
      status: e.status,
      position: e.position,
      deadline: iso(e.deadline),
      fields: e.fields,
      choices: e.choices,
    });
    const me = entries.find((e) => e.mine);
    let totals: number[] | null = null;
    if (
      s.kind === "poll" &&
      (control || s.config.showResults || s.status === "completed")
    ) {
      totals = Array(s.config.options.length).fill(0);
      const votes = await tx.rows<{ choice: number; n: number }>(
        "SELECT c.value::int AS choice,count(*)::int AS n FROM activity_entry e CROSS JOIN LATERAL jsonb_array_elements_text(e.choices) c(value) WHERE e.session_id=$1 AND e.status='voted' GROUP BY c.value",
        [id],
      );
      for (const v of votes) totals![v.choice] = v.n;
    }
    const events = control
      ? await tx.rows<{ type: string; created: string }>(
          "SELECT type,created FROM activity_event WHERE activity_id=$1 ORDER BY created DESC,id DESC LIMIT 20",
          [id],
        )
      : [];
    const verified = !!(
      user &&
      (
        await tx.rows("SELECT 1 FROM twitch_identity WHERE account_id=$1", [
          user.id,
        ])
      ).length
    );
    return {
      id,
      kind: s.kind,
      title: s.title,
      status: s.status,
      community: space.name,
      slug: space.slug,
      avatar: space.avatar,
      created: iso(s.created)!,
      starts: iso(s.starts),
      ends: iso(s.ends),
      count: count.n,
      config: s.config,
      canManage: !!(control && user && user.role !== "moderator"),
      verified,
      signedIn: !!user,
      me: me ? clean(me) : null,
      entries: control
        ? entries.map((e) => ({ ...clean(e), choices: [] }))
        : entries
            .filter(
              (e) =>
                s.kind === "queue" &&
                ["called", "in_progress", "confirmed"].includes(e.status),
            )
            .map((e) => ({ ...clean(e), fields: {}, choices: [] })),
      totals,
      events: events.map((e) => ({ ...e, created: iso(e.created)! })),
      now: new Date().toISOString(),
      workspace: s.workspace_id,
      chat: false,
    };
  });
  const { workspace, ...state } = snapshot;
  return {
    ...state,
    chat:
      view === "control" &&
      state.canManage &&
      (await twitchChatStatus(workspace)).canSend,
  };
}
const itemsSql = `SELECT s.id,s.kind,s.title,s.status,w.name AS community,s.starts,s.ends,s.created,(SELECT count(*)::int FROM activity_entry WHERE session_id=s.id AND status IN ('voted','waiting','called','confirmed','in_progress','completed')) AS count FROM activity_session s JOIN workspace w ON w.id=s.workspace_id`;
function dates(x: Item) {
  return {
    ...x,
    starts: iso(x.starts),
    ends: iso(x.ends),
    created: iso(x.created)!,
  };
}
export async function consoleState(token?: string): Promise<ConsoleData> {
  const db = await database(),
    u = await identity(db, token);
  check(u?.workspaceId, "Требуется пространство автора", 403);
  await advanceActivities();
  await advanceLiveSessions();
  const ws = u.workspaceId;
  const items = await db.rows<Item>(
    itemsSql +
      " WHERE s.workspace_id=$1 ORDER BY CASE WHEN s.status IN ('open','paused','closed') THEN 0 WHEN s.status='scheduled' THEN 1 ELSE 2 END,s.created DESC",
    [ws],
  );
  const legacy = await db.rows<ConsoleData["legacy"][number]>(
    "SELECT s.id,s.title,s.status,s.ends,(SELECT count(*)::int FROM live_entry WHERE session_id=s.id AND status='admitted') AS count FROM live_session s WHERE s.workspace_id=$1 AND s.status IN ('open','closed','drawing') ORDER BY s.created DESC",
    [ws],
  );
  const presets = await db.rows<ConsoleData["presets"][number]>(
    "SELECT id,name,kind,title,config FROM activity_preset WHERE workspace_id=$1 ORDER BY name",
    [ws],
  );
  const issues = await db.rows<{
    id: string;
    title: string;
    review: boolean;
    waiting: boolean;
  }>(
    `SELECT s.id,s.title,EXISTS(SELECT 1 FROM activity_entry WHERE session_id=s.id AND status='review') AS review,EXISTS(SELECT 1 FROM activity_entry WHERE session_id=s.id AND status='waiting') AND NOT EXISTS(SELECT 1 FROM activity_entry WHERE session_id=s.id AND status IN ('called','confirmed','in_progress')) AS waiting FROM activity_session s WHERE workspace_id=$1 AND status IN ('open','paused','closed')`,
    [ws],
  );
  const attention = issues
    .filter((x) => x.review || x.waiting)
    .map((x) => ({
      label:
        (x.review ? "Заявки на проверку · " : "Вызовите следующего · ") +
        x.title,
      href: "/creator/activities/" + x.id,
    }));
  const unresolved = await db.rows<{
    id: string;
    title: string;
    review: boolean;
  }>(
    `SELECT s.id,s.title,EXISTS(SELECT 1 FROM live_entry WHERE session_id=s.id AND status='review') AS review FROM live_session s WHERE workspace_id=$1 AND status<>'cancelled' AND (EXISTS(SELECT 1 FROM live_entry WHERE session_id=s.id AND status='review' AND s.status='open') OR EXISTS(SELECT 1 FROM live_result WHERE session_id=s.id AND status='pending' AND reveal_at<=now())) ORDER BY s.created DESC LIMIT 20`,
    [ws],
  );
  for (const x of unresolved)
    attention.push({
      label:
        (x.review ? "Заявки на проверку · " : "Ожидает подтверждения · ") +
        x.title,
      href: "/creator/live/" + x.id,
    });
  for (const x of items) {
    if (
      x.ends &&
      ["open", "paused"].includes(x.status) &&
      +new Date(x.ends) - Date.now() < 60000
    )
      attention.push({
        label: "Скоро завершится · " + x.title,
        href: "/creator/activities/" + x.id,
      });
    if (
      x.kind === "poll" &&
      x.status === "completed" &&
      x.ends &&
      Date.now() - +new Date(x.ends) < 600000
    )
      attention.push({
        label: "Голосование завершено · " + x.title,
        href: "/creator/activities/" + x.id,
      });
  }
  const [integration] = await db.rows<{ external_id: string }>(
    "SELECT external_id FROM integration WHERE workspace_id=$1 AND provider='twitch'",
    [ws],
  );
  const chat = await twitchChatStatus(ws);
  const [studio] = await db.rows<{ slug: string }>(
    "SELECT slug FROM workspace WHERE id=$1",
    [ws],
  );
  if (integration && !chat.connected)
    attention.push({
      label: "Чат Twitch не подключён",
      href: "/creator/integrations",
    });
  return {
    announcement: await readAnnouncement(studio.slug),
    items: items.map(dates),
    legacy: legacy.map((x) => ({ ...x, ends: iso(x.ends) })),
    presets,
    attention,
    connected: !!integration,
    stream: integration ? await streamSnapshot(integration.external_id) : null,
    chat: chat.connected,
    canManage: ["creator", "manager"].includes(u.role),
    demo: false,
  };
}
export async function activityFeed(token?: string) {
  const db = await database(),
    u = await identity(db, token);
  await advanceActivities();
  await advanceLiveSessions();
  return db.rows<FeedItem>(
    `WITH feed AS (SELECT s.id,s.title,s.kind,s.status,w.name AS community,w.slug,s.created,s.starts,
 coalesce(e.status,le.status,CASE WHEN ce.account_id IS NOT NULL THEN 'joined' END) AS mine,
 EXISTS(SELECT 1 FROM following f WHERE f.account_id=$1 AND f.workspace_id=w.id) AS followed
 FROM activity_catalog s JOIN workspace w ON w.id=s.workspace_id
 LEFT JOIN activity_entry e ON e.session_id=s.id AND e.account_id=$1
 LEFT JOIN twitch_identity t ON t.account_id=$1
 LEFT JOIN live_entry le ON le.session_id=s.id AND le.identity_key='twitch:'||t.twitch_id
 LEFT JOIN entry ce ON ce.reward_id=s.id AND ce.account_id=$1)
 SELECT id,title,kind,status,community,slug,mine,followed,to_char(starts AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"') AS starts FROM feed
 WHERE status IN ('open','scheduled','paused') OR (mine IS NOT NULL AND status<>'draft')
 ORDER BY followed DESC,created DESC LIMIT 300`,
    [u?.id ?? null],
  );
}
