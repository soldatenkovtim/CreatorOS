import { checkCapacity } from "../business/core";
import { publishMessage } from "./announcements";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { database, type Connection } from "../server/database";
import { identity, check } from "../server/model";
import { advance, configuration, event, phase, type Row } from "./core";
import { handlers, moderate } from "./handlers";
import { postActivityChat } from "../integrations/twitch-chat";
const participant = new Set(["vote", "join", "ready", "leave"]);
const moderation = new Set([
  "approve",
  "reject",
  "call",
  "skip",
  "restore",
  "remove",
  "up",
  "down",
  "start",
  "finish",
]);
async function preset(tx: Connection, s: Row, label: unknown) {
  const name = z.string().trim().min(1).max(80).parse(label);
  await tx.rows(
    "INSERT INTO activity_preset VALUES($1,$2,$3,$4,$5,$6::jsonb) ON CONFLICT(workspace_id,name) DO UPDATE SET kind=excluded.kind,title=excluded.title,config=excluded.config",
    [
      randomUUID(),
      s.workspace_id,
      name,
      s.kind,
      s.title,
      JSON.stringify(s.config),
    ],
  );
}
async function create(
  tx: Connection,
  workspace: string,
  actor: string,
  input: Record<string, unknown>,
) {
  const kind = z.enum(["poll", "queue"]).parse(input.kind),
    title = z.string().trim().min(1).max(160).parse(input.title),
    config = configuration(kind, input.config);
  const starts = input.starts
    ? z.iso.datetime({ offset: true }).parse(input.starts)
    : new Date().toISOString();
  const draft = z.boolean().optional().parse(input.draft);
  if (input.starts)
    check(
      !draft && Date.parse(starts) > Date.now(),
      "Выберите будущее время запланированного запуска",
    );
  const status = draft ? "draft" : input.starts ? "scheduled" : "open";
  await checkCapacity(tx, workspace, "activity");
  const [s] = await tx.rows<Row>(
    "INSERT INTO activity_session(id,workspace_id,kind,title,config,status,starts,ends) VALUES($1,$2,$3,$4,$5::jsonb,$6,$7::timestamptz,CASE WHEN $8::int>0 THEN $7::timestamptz+$8::int*interval '1 second' END) RETURNING *",
    [
      randomUUID(),
      workspace,
      kind,
      title,
      JSON.stringify(config),
      status,
      starts,
      config.duration,
    ],
  );
  await event(tx, s, "activity.created", actor);
  if (status === "open") await event(tx, s, "activity.open", actor);
  if (input.presetName) await preset(tx, s, input.presetName);
  return s.id;
}
export async function activityAction(
  action: string,
  input: Record<string, unknown>,
  token?: string,
) {
  const db = await database(),
    user = await identity(db, token);
  check(user, "Требуется вход", 401);
  const announcement = action === "announce" || action === "unannounce";
  const request = z.uuid().parse(input.requestId),
    resource = announcement
      ? (user.workspaceId ?? "")
      : action === "create"
        ? ""
        : z.uuid().parse(input.id);
  let shareWorkspace = "";
  const id = await db.transaction(async (tx) => {
    await tx.rows("SELECT id FROM account WHERE id=$1 FOR UPDATE", [user.id]);
    const [cached] = await tx.rows<{
      operation: string;
      resource: string;
      result_id: string;
      delivery: string | null;
    }>("SELECT * FROM activity_request WHERE account_id=$1 AND request_id=$2", [
      user.id,
      request,
    ]);
    if (cached) {
      check(
        cached.operation === action && cached.resource === resource,
        "Идентификатор запроса уже использован",
        409,
      );
      if (announcement) {
        check(
          (
            await tx.rows(
              "SELECT 1 FROM membership WHERE workspace_id=$1 AND account_id=$2 AND role IN ('creator','manager')",
              [resource, user.id],
            )
          ).length,
          "Нет прав в этом пространстве",
          403,
        );
      } else if (!participant.has(action)) {
        const [current] = await tx.rows(
          "SELECT 1 FROM activity_session s JOIN membership m ON m.workspace_id=s.workspace_id WHERE s.id=$1 AND m.account_id=$2 AND (m.role IN ('creator','manager') OR (m.role='moderator' AND $3::boolean))",
          [cached.result_id, user.id, moderation.has(action)],
        );
        check(current, "Нет прав в этом пространстве", 403);
      }
      if (action === "share")
        check(
          cached.delivery === "sent",
          cached.delivery === "pending"
            ? "Отправка ещё не подтверждена"
            : "Сообщение не отправлено. Повторите отдельной отправкой.",
          409,
        );
      return cached.result_id;
    }
    let result = resource;
    const [membership] = await tx.rows<{ role: string }>(
      "SELECT role FROM membership WHERE workspace_id=$1 AND account_id=$2 FOR SHARE",
      [user.workspaceId, user.id],
    );
    if (action === "create" || announcement) {
      check(
        user.workspaceId &&
          membership &&
          ["creator", "manager"].includes(membership.role),
        "Нет прав на запуск",
        403,
      );
      result = announcement
        ? await publishMessage(
            tx,
            user.workspaceId,
            user.id,
            input,
            action === "unannounce",
          )
        : await create(tx, user.workspaceId, user.id, input);
    } else {
      const [s] = await tx.rows<Row>(
        "SELECT * FROM activity_session WHERE id=$1 FOR UPDATE",
        [resource],
      );
      check(s, "Активность не найдена", 404);
      if (!participant.has(action))
        check(
          user.workspaceId === s.workspace_id &&
            membership &&
            ((membership.role === "moderator" && moderation.has(action)) ||
              ["creator", "manager"].includes(membership.role)),
          "Нет прав в этом пространстве",
          403,
        );
      await advance(tx, s);
      if (action === "repeat")
        result = await create(tx, s.workspace_id, user.id, {
          kind: s.kind,
          title: s.title,
          config: s.config,
        });
      else if (action === "preset") await preset(tx, s, input.name);
      else if (action === "share") {
        check(s.status === "open", "Приём закрыт", 409);
        shareWorkspace = s.workspace_id;
      } else if (action === "open") {
        check(
          ["scheduled", "draft", "paused"].includes(s.status),
          "Запуск недоступен",
          409,
        );
        if (s.status !== "paused")
          await tx.rows(
            "UPDATE activity_session SET starts=now(),ends=CASE WHEN $2::int>0 THEN now()+$2::int*interval '1 second' END WHERE id=$1",
            [s.id, s.config.duration],
          );
        await phase(tx, s, "open", user.id);
      } else if (["pause", "close", "complete", "cancel"].includes(action)) {
        const allowed =
          action === "pause"
            ? ["open"]
            : action === "close"
              ? ["open", "paused"]
              : action === "complete"
                ? ["closed", "open", "paused"]
                : ["draft", "scheduled", "open", "paused", "closed"];
        check(allowed.includes(s.status), "Переход недоступен", 409);
        await phase(
          tx,
          s,
          action === "pause"
            ? "paused"
            : action === "close"
              ? "closed"
              : action === "cancel"
                ? "cancelled"
                : "completed",
          user.id,
        );
        if (s.kind === "queue" && ["completed", "cancelled"].includes(s.status))
          await tx.rows(
            "UPDATE activity_entry SET status='skipped',deadline=NULL WHERE session_id=$1 AND status IN ('waiting','called','confirmed','review','in_progress')",
            [s.id],
          );
      } else if (action === "approve" || action === "reject")
        await moderate(tx, s, user.id, action, input);
      else await handlers[s.kind](tx, s, user.id, action, input);
    }
    await tx.rows("INSERT INTO activity_request VALUES($1,$2,$3,$4,$5,$6)", [
      user.id,
      request,
      action,
      resource,
      result,
      shareWorkspace ? "pending" : null,
    ]);
    return result;
  });
  if (shareWorkspace) {
    try {
      await postActivityChat(shareWorkspace, id);
    } catch (e) {
      await db.rows(
        "UPDATE activity_request SET delivery='failed' WHERE account_id=$1 AND request_id=$2",
        [user.id, request],
      );
      throw e;
    }
    await db.rows(
      "UPDATE activity_request SET delivery='sent' WHERE account_id=$1 AND request_id=$2",
      [user.id, request],
    );
  }
  return { id };
}
export async function advanceActivities() {
  const db = await database();
  await db.transaction(async (tx) => {
    const rows = await tx.rows<Row>(
      `SELECT * FROM activity_session s WHERE (status='scheduled' AND starts<=now()) OR (status IN ('paused','open') AND ends<=now()) OR EXISTS(SELECT 1 FROM activity_entry WHERE session_id=s.id AND status='called' AND deadline<=now()) ORDER BY id LIMIT 100 FOR UPDATE SKIP LOCKED`,
    );
    for (const s of rows) await advance(tx, s);
  });
}
