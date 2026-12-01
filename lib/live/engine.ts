import { checkCapacity } from "../business/core";
import { message } from "../i18n/messages";
import type { Language } from "../i18n/locale";
import { recentActivityCount } from "../activities/protect";
import { randomUUID, randomInt } from "node:crypto";
import { z } from "zod";
import { database, type Connection } from "../server/database";
import { identity, check, record } from "../server/model";
import { fulfilConfirmedTx } from "./stock";
import { twitchChatStatus } from "../integrations/twitch-chat";
import {
  liveDefaults,
  type LiveEntry,
  type LiveResult,
  type LiveSettings,
  type LiveState,
  type LiveSummary,
  type LiveWorkspace,
} from "./types";

const id = z.uuid();
const fields = z
  .object({
    source: z.enum(["chat", "manual", "public"]),
    method: z.enum(["instant", "roulette", "manual"]),
    winners: z.number().int().min(1).max(100),
    duration: z
      .number()
      .int()
      .refine((n) => [0, 30, 60, 180, 300].includes(n)),
    protect: z.enum(["off", "standard", "strict"]),
    keyword: z.string().trim().min(1).max(64),
    spinSeconds: z.number().int().min(2).max(30),
    confirmSeconds: z.number().int().min(0).max(86400),
    autoReroll: z.boolean(),
    excludePrevious: z.boolean(),
    minAge: z.number().int().min(0).max(3650),
    poolId: z.union([id, z.literal("")]),
    rewardLabel: z.string().trim().max(120),
  })
  .strict();
function settings(raw: unknown): LiveSettings {
  const value = fields.parse({
    ...liveDefaults,
    ...fields.partial().parse(raw ?? {}),
  });
  check(
    !value.minAge || value.source !== "manual",
    "Возраст Twitch-аккаунта недоступен при ручном добавлении",
  );
  check(
    !value.autoReroll ||
      (value.confirmSeconds > 0 && value.method !== "manual"),
    "Для автоперевыбора нужен таймер и случайный выбор",
  );
  return value;
}
type Session = LiveSummary & { workspace_id: string };
type Actor = NonNullable<Awaited<ReturnType<typeof identity>>>;
interface Subject {
  key: string;
  name: string;
  account: string | null;
  createdAt?: string;
}
const sessionColumns = "id,workspace_id,title,status,settings,created,ends";
const iso = (value: Date | string) => new Date(value).toISOString();
function summary(row: Session): LiveSummary {
  return {
    id: row.id,
    title: row.title,
    status: row.status,
    settings: row.settings,
    created: iso(row.created),
    ends: row.ends ? iso(row.ends) : null,
  };
}
async function user(db: Connection, token?: string) {
  const a = await identity(db, token);
  check(a, "Требуется авторизация", 401);
  return a;
}
async function workspace(
  db: Connection,
  a: Actor,
  roles = ["creator", "manager", "moderator"],
) {
  check(a.workspaceId, "Создайте пространство автора", 403);
  const [m] = await db.rows<{ role: string }>(
    "SELECT role FROM membership WHERE account_id=$1 AND workspace_id=$2",
    [a.id, a.workspaceId],
  );
  check(m && roles.includes(m.role), "Недостаточно прав", 403);
  return a.workspaceId;
}
async function locked(db: Connection, sessionId: string) {
  const [s] = await db.rows<Session>(
    "SELECT " + sessionColumns + " FROM live_session WHERE id=$1 FOR UPDATE",
    [sessionId],
  );
  check(s, "Розыгрыш не найден", 404);
  return s;
}
async function audit(
  db: Connection,
  s: Session,
  actor: string,
  action: string,
  detail = s.title,
) {
  await record(db, s.workspace_id, actor, "live." + action, detail);
}
async function status(db: Connection, s: Session, next: Session["status"]) {
  if (s.status === next) return;
  await db.rows("UPDATE live_session SET status=$2 WHERE id=$1", [s.id, next]);
  s.status = next;
}
async function ingest(db: Connection, s: Session, subject: Subject) {
  const [previous] = await db.rows<{ id: string }>(
    "SELECT id FROM live_entry WHERE session_id=$1 AND identity_key=$2",
    [s.id, subject.key],
  );
  if (previous) return previous.id;
  check(
    s.status === "open" && (!s.ends || Date.parse(iso(s.ends)) > Date.now()),
    "Приём участников завершён",
    409,
  );
  const { protect, minAge, excludePrevious } = s.settings;
  let state: LiveEntry["status"] = "admitted",
    reason = "";
  if (minAge) {
    if (!subject.createdAt) {
      state = "review";
      reason = "Не удалось проверить возраст Twitch-аккаунта";
    } else if (
      Date.now() - new Date(subject.createdAt).getTime() <
      minAge * 86400000
    ) {
      state = "rejected";
      reason = "Минимальный возраст Twitch-аккаунта не достигнут";
    }
  }
  if (state !== "rejected" && excludePrevious) {
    const winners = await db.rows(
      `SELECT 1 FROM live_result r JOIN live_entry e ON e.id=r.entry_id JOIN live_session s ON s.id=r.session_id
    WHERE s.workspace_id=$1 AND e.identity_key=$2 AND r.status<>'replaced' LIMIT 1`,
      [s.workspace_id, subject.key],
    );
    if (winners.length) {
      state = "rejected";
      reason = "Исключены предыдущие победители этого пространства";
    }
  }
  const organizers = await db.rows(
    `SELECT 1 FROM membership WHERE workspace_id=$1 AND account_id=$2
  UNION ALL SELECT 1 FROM integration WHERE workspace_id=$1 AND provider='twitch' AND 'twitch:'||external_id=$3 LIMIT 1`,
    [s.workspace_id, subject.account, subject.key],
  );
  if (organizers.length) {
    state = "rejected";
    reason = "Команда пространства не участвует в своём розыгрыше";
  }
  if (subject.account) {
    const blocks = await db.rows(
      "SELECT 1 FROM review_case WHERE workspace_id=$1 AND account_id=$2 AND blocked",
      [s.workspace_id, subject.account],
    );
    if (blocks.length) {
      state = "rejected";
      reason = "Участие ограничено модератором сообщества";
    }
  }
  if (state === "admitted" && protect !== "off") {
    const recent = await recentActivityCount(db, s.workspace_id, subject.key);
    if (recent + 1 >= (protect === "strict" ? 3 : 5)) {
      state = "review";
      reason =
        "Несколько заявок в разных розыгрышах сообщества за 60 секунд · live-frequency/v1";
    }
  }
  const entryId = randomUUID();
  await db.rows(
    "INSERT INTO live_entry(id,session_id,identity_key,account_id,name,status,reason) VALUES($1,$2,$3,$4,$5,$6,$7)",
    [entryId, s.id, subject.key, subject.account, subject.name, state, reason],
  );
  if (subject.account)
    await record(db, s.workspace_id, subject.account, "live.join", s.title);
  return entryId;
}
const eligibleSql = `SELECT e.id FROM live_entry e WHERE e.session_id=$1 AND e.status='admitted'
 AND NOT EXISTS(SELECT 1 FROM live_result r WHERE r.entry_id=e.id)
 AND NOT EXISTS(SELECT 1 FROM membership m WHERE m.workspace_id=$2 AND m.account_id=e.account_id)
 AND NOT EXISTS(SELECT 1 FROM integration i WHERE i.workspace_id=$2 AND i.provider='twitch' AND 'twitch:'||i.external_id=e.identity_key)
 AND NOT EXISTS(SELECT 1 FROM review_case rc WHERE rc.workspace_id=$2 AND rc.account_id=e.account_id AND rc.blocked)
 AND (NOT $3::boolean OR NOT EXISTS(SELECT 1 FROM live_result r JOIN live_entry other ON other.id=r.entry_id JOIN live_session old ON old.id=r.session_id
 WHERE old.workspace_id=$2 AND other.identity_key=e.identity_key AND r.status<>'replaced'))`;
async function afterDraw(db: Connection, s: Session) {
  const [counts] = await db.rows<{ filled: number; remaining: boolean }>(
    `SELECT
 (SELECT count(*)::int FROM live_result WHERE session_id=$1 AND status<>'replaced') AS filled,
 EXISTS(${eligibleSql}) AS remaining`,
    [s.id, s.workspace_id, s.settings.excludePrevious],
  );
  await status(
    db,
    s,
    counts.filled >= s.settings.winners || !counts.remaining
      ? "ended"
      : "closed",
  );
}
async function pick(
  db: Connection,
  s: Session,
  slot: number,
  entryId?: string,
  replacement?: string,
) {
  const eligible = await db.rows<{ id: string }>(
    eligibleSql + " ORDER BY e.id",
    [s.id, s.workspace_id, s.settings.excludePrevious],
  );
  if (!eligible.length) return false;
  const winner =
    s.settings.method === "manual"
      ? eligible.find((e) => e.id === entryId)
      : eligible[randomInt(eligible.length)];
  check(winner, "Выберите допущенного участника", 400);
  if (replacement)
    await db.rows("UPDATE live_result SET status='replaced' WHERE id=$1", [
      replacement,
    ]);
  const spin = s.settings.method === "roulette" ? s.settings.spinSeconds : 0;
  await db.rows(
    `INSERT INTO live_result(id,session_id,entry_id,slot,reveal_at,expires,status) VALUES($1,$2,$3,$4,
 now()+$5::int*interval '1 second',CASE WHEN $6::int>0 THEN now()+($5::int+$6::int)*interval '1 second' END,'pending')`,
    [randomUUID(), s.id, winner.id, slot, spin, s.settings.confirmSeconds],
  );
  if (spin) await status(db, s, "drawing");
  else await afterDraw(db, s);
  return true;
}
async function advance(db: Connection, s: Session) {
  if (s.status === "open" && s.ends && Date.parse(iso(s.ends)) <= Date.now())
    await status(db, s, "closed");
  if (s.status === "drawing") {
    const [r] = await db.rows<{ ready: boolean; slot: number }>(
      "SELECT reveal_at<=now() AS ready,slot FROM live_result WHERE session_id=$1 AND status<>'replaced' ORDER BY created DESC,id DESC LIMIT 1",
      [s.id],
    );
    if (r?.ready) await afterDraw(db, s);
  }
  if (!["closed", "ended"].includes(s.status) || !s.settings.autoReroll) return;
  const [expired] = await db.rows<{ id: string; slot: number }>(
    "SELECT id,slot FROM live_result WHERE session_id=$1 AND status='pending' AND expires<=now() ORDER BY slot LIMIT 1",
    [s.id],
  );
  if (expired) await pick(db, s, expired.slot, undefined, expired.id);
}
async function create(
  db: Connection,
  owner: Actor,
  space: string,
  cfg: LiveSettings,
  title?: string,
  language: Language = "ru",
) {
  if (cfg.poolId)
    check(
      (
        await db.rows(
          "SELECT 1 FROM live_pool WHERE id=$1 AND workspace_id=$2",
          [cfg.poolId, space],
        )
      ).length,
      "Пул наград не найден",
      404,
    );
  if (cfg.source === "chat") {
    await db.rows(
      "UPDATE live_session SET status='closed' WHERE workspace_id=$1 AND status='open' AND ends<=now()",
      [space],
    );
    check(
      !(
        await db.rows(
          "SELECT id FROM live_session WHERE workspace_id=$1 AND status='open' AND settings->>'source'='chat' AND lower(settings->>'keyword')=lower($2)",
          [space, cfg.keyword],
        )
      ).length,
      "Это кодовое слово уже используется",
      409,
    );
  }
  await checkCapacity(db, space, "activity");
  const sid = randomUUID(),
    label =
      title?.trim() ||
      message(language, cfg.method === "roulette" ? "Рулетка" : "Розыгрыш") +
        " · " +
        new Intl.DateTimeFormat(language, {
          hour: "2-digit",
          minute: "2-digit",
          timeZone: "Europe/Moscow",
        }).format(Date.now());
  await db.rows(
    `INSERT INTO live_session(id,workspace_id,title,settings,status,ends) VALUES($1,$2,$3,$4::jsonb,'open',CASE WHEN $5::int>0 THEN now()+$5::int*interval '1 second' END)`,
    [sid, space, label, JSON.stringify(cfg), cfg.duration],
  );
  await db.rows(
    "UPDATE product_event SET actor=$2 WHERE name='activity.created' AND activity_id=$1",
    [sid, owner.id],
  );
  await record(db, space, owner.id, "live.create", label);
  return sid;
}
const command = z
  .object({
    id: id.optional(),
    requestId: id.optional(),
    entryId: id.optional(),
    resultId: id.optional(),
    seconds: z.number().int().min(1).max(3600).optional(),
    status: z.enum(["admitted", "rejected"]).optional(),
    name: z.string().trim().min(1).max(80).optional(),
    title: z.string().trim().max(120).optional(),
    settings: z.unknown().optional(),
  })
  .strict();
const supported = [
  "create",
  "repeat",
  "preset",
  "join",
  "manual",
  "review",
  "close",
  "extend",
  "draw",
  "reroll",
  "cancel",
  "confirm",
];
export async function liveAction(
  action: string,
  payload: unknown,
  token?: string,
  language: Language = "ru",
): Promise<{ id: string }> {
  check(supported.includes(action), "Неизвестная операция");
  const input = command.parse(payload),
    db = await database(),
    a = await user(db, token);
  const self = action === "join" || action === "confirm",
    creating = ["repeat", "create", "preset"].includes(action);
  const dedup = [
    "create",
    "repeat",
    "preset",
    "extend",
    "draw",
    "reroll",
  ].includes(action);
  if (dedup) check(input.requestId, "Требуется идентификатор операции");
  if (!["create", "preset"].includes(action))
    check(input.id, "Требуется идентификатор сессии");
  const space = self
    ? null
    : await workspace(
        db,
        a,
        action === "review"
          ? ["creator", "manager", "moderator"]
          : ["creator", "manager"],
      );
  let cfg: LiveSettings | undefined;
  if (action === "create" || action === "preset")
    cfg = settings(input.settings);
  if (action === "repeat") {
    const [previous] = await db.rows<{ settings: LiveSettings }>(
      "SELECT settings FROM live_session WHERE id=$1 AND workspace_id=$2",
      [input.id, space],
    );
    check(previous, "Розыгрыш не найден", 404);
    cfg = settings(previous.settings);
  }
  if (action !== "preset" && cfg?.source === "chat") {
    check(
      (await twitchChatStatus(space!)).connected,
      "Подключите Twitch-чат и дождитесь подтверждения подписки",
      409,
    );
  }
  return db.transaction(async (tx) => {
    check((await identity(tx, token))?.id === a.id, "Сессия истекла", 401);
    if (!self) {
      const activeSpace = await workspace(
        tx,
        a,
        action === "review"
          ? ["creator", "manager", "moderator"]
          : ["creator", "manager"],
      );
      check(activeSpace === space, "Пространство изменилось", 409);
    }
    // Serialize all retries from this actor before consulting their request ledger.
    await tx.rows("SELECT id FROM account WHERE id=$1 FOR NO KEY UPDATE", [
      a.id,
    ]);
    if (dedup) {
      const [prior] = await tx.rows<{ id: string }>(
        "SELECT response_id AS id FROM live_request WHERE account_id=$1 AND operation=$2 AND request_id=$3",
        [a.id, action, input.requestId],
      );
      if (prior) return prior;
    }
    let response = input.id!;
    if (creating) {
      await tx.rows("SELECT id FROM workspace WHERE id=$1 FOR UPDATE", [space]);
      if (action === "preset") {
        check(input.name, "Укажите имя пресета");
        const [saved] = await tx.rows<{ id: string }>(
          "INSERT INTO live_preset VALUES($1,$2,$3,$4::jsonb) ON CONFLICT(workspace_id,name) DO UPDATE SET settings=excluded.settings RETURNING id",
          [randomUUID(), space, input.name, JSON.stringify(cfg)],
        );
        response = saved.id;
        await record(tx, space, a.id, "live.preset", input.name);
      } else
        response = await create(tx, a, space!, cfg!, input.title, language);
    } else {
      const s = await locked(tx, input.id!);
      check(self || s.workspace_id === space, "Розыгрыш не найден", 404);
      await advance(tx, s);
      if (self) {
        const [t] = await tx.rows<{
          twitch_id: string;
          display_name: string;
          created_at: string;
        }>(
          "SELECT twitch_id,display_name,created_at FROM twitch_identity WHERE account_id=$1",
          [a.id],
        );
        check(t, "Войдите через Twitch", 403);
        if (action === "join") {
          check(
            s.settings.source === "public",
            "Для этой сессии используется другой способ участия",
            409,
          );
          await ingest(tx, s, {
            key: "twitch:" + t.twitch_id,
            name: t.display_name,
            account: a.id,
            createdAt: t.created_at,
          });
        } else {
          check(input.resultId, "Выберите результат");
          const updated = await tx.rows(
            `UPDATE live_result r SET status='confirmed' FROM live_entry e WHERE r.entry_id=e.id AND r.id=$1 AND r.session_id=$2 AND e.identity_key=$3
       AND r.reveal_at<=now() AND r.status<>'replaced' AND (r.status='confirmed' OR r.expires IS NULL OR r.expires>now()) RETURNING r.id`,
            [input.resultId, s.id, "twitch:" + t.twitch_id],
          );
          check(
            updated.length && s.status !== "cancelled",
            "Подтверждение недоступно",
            403,
          );
          await tx.rows(
            "UPDATE live_entry SET account_id=$1 WHERE session_id=$2 AND identity_key=$3",
            [a.id, s.id, "twitch:" + t.twitch_id],
          );
          await fulfilConfirmedTx(tx, s.id, input.resultId, a.id);
        }
      } else if (action === "manual") {
        check(
          s.settings.source === "manual",
          "В этой сессии используется другой источник участников",
          409,
        );
        check(input.name, "Укажите имя");
        await ingest(tx, s, {
          key: "manual:" + input.name.normalize("NFKC").toLowerCase(),
          name: input.name,
          account: null,
        });
      } else if (action === "review") {
        check(input.entryId && input.status, "Выберите заявку и решение");
        check(
          ["open", "closed"].includes(s.status),
          "Проверка уже закрыта",
          409,
        );
        const changed = await tx.rows(
          "UPDATE live_entry SET status=$1,reason=CASE WHEN position('Решение модератора' IN reason)>0 THEN reason ELSE concat_ws(' · ',nullif(reason,''),'Решение модератора') END WHERE id=$2 AND session_id=$3 AND status<>$1 AND NOT EXISTS(SELECT 1 FROM live_result WHERE entry_id=$2) RETURNING id",
          [input.status, input.entryId, s.id],
        );
        if (!changed.length)
          check(
            (
              await tx.rows(
                "SELECT id FROM live_entry WHERE id=$1 AND session_id=$2 AND status=$3",
                [input.entryId, s.id, input.status],
              )
            ).length,
            "Заявка не найдена или результат уже объявлен",
            409,
          );
      } else if (action === "close") {
        check(
          s.status === "open" || s.status === "closed",
          "Приём уже завершён",
          409,
        );
        await status(tx, s, "closed");
      } else if (action === "extend") {
        check(
          ["open", "closed"].includes(s.status) &&
            !(
              await tx.rows(
                "SELECT 1 FROM live_result WHERE session_id=$1 LIMIT 1",
                [s.id],
              )
            ).length,
          "Продление недоступно",
          409,
        );
        await tx.rows(
          "UPDATE live_session SET status='open',ends=greatest(now(),coalesce(ends,now()))+$2::int*interval '1 second' WHERE id=$1",
          [s.id, input.seconds ?? 60],
        );
      } else if (action === "cancel") {
        check(
          !["ended", "drawing"].includes(s.status) &&
            !(
              await tx.rows(
                "SELECT 1 FROM live_result WHERE session_id=$1 LIMIT 1",
                [s.id],
              )
            ).length,
          "После выбора победителя отмена недоступна",
          409,
        );
        await status(tx, s, "cancelled");
      } else if (action === "draw") {
        check(["open", "closed"].includes(s.status), "Выбор недоступен", 409);
        const [count] = await tx.rows<{ n: number }>(
          "SELECT count(*)::int AS n FROM live_result WHERE session_id=$1 AND status<>'replaced'",
          [s.id],
        );
        check(count.n < s.settings.winners, "Все победители выбраны", 409);
        check(
          await pick(tx, s, count.n + 1, input.entryId),
          "Нет доступных участников",
          409,
        );
      } else if (action === "reroll") {
        check(
          ["closed", "ended"].includes(s.status) && input.resultId,
          "Перевыбор недоступен",
          409,
        );
        const [old] = await tx.rows<{ slot: number }>(
          "SELECT slot FROM live_result WHERE id=$1 AND session_id=$2 AND status='pending' AND reveal_at<=now() FOR UPDATE",
          [input.resultId, s.id],
        );
        check(old, "Этот результат нельзя заменить", 409);
        check(
          await pick(tx, s, old.slot, input.entryId, input.resultId),
          "Нет новых допущенных участников",
          409,
        );
      }
      if (!self)
        await audit(
          tx,
          s,
          a.id,
          action,
          action === "review"
            ? s.title + " · " + input.entryId + " · " + input.status
            : s.title,
        );
    }
    if (dedup)
      await tx.rows("INSERT INTO live_request VALUES($1,$2,$3,$4)", [
        a.id,
        action,
        input.requestId,
        response,
      ]);
    return { id: response };
  });
}
export async function ingestChatMessage(
  workspaceId: string,
  event: {
    id: string;
    twitchId: string;
    name: string;
    text: string;
    at?: string;
    createdAt?: string;
    followedAt?: string | null;
    subscriber?: boolean;
  },
) {
  if (
    !event.id ||
    !event.twitchId ||
    !event.name ||
    !event.text.trim() ||
    event.text.length > 512
  )
    return;
  const at = event.at ?? new Date().toISOString();
  if (!Number.isFinite(Date.parse(at))) return;
  const db = await database();
  await db.transaction(async (tx) => {
    const [s] = await tx.rows<Session>(
      `SELECT ${sessionColumns} FROM live_session WHERE workspace_id=$1 AND settings->>'source'='chat' AND status='open'
   AND created<=$3::timestamptz AND (ends IS NULL OR ends>now()) AND lower(settings->>'keyword')=lower($2) FOR UPDATE`,
      [workspaceId, event.text.trim(), at],
    );
    if (!s) return;
    const saved = await tx.rows(
      "INSERT INTO live_chat_receipt VALUES($1,$2,now()) ON CONFLICT DO NOTHING RETURNING event_id",
      [workspaceId, event.id],
    );
    if (!saved.length) return;
    const [linked] = await tx.rows<{ account_id: string; created_at: string }>(
      "SELECT account_id,created_at FROM twitch_identity WHERE twitch_id=$1",
      [event.twitchId],
    );
    await ingest(tx, s, {
      key: "twitch:" + event.twitchId,
      name: event.name.slice(0, 100),
      account: linked?.account_id ?? null,
      createdAt: linked?.created_at ?? event.createdAt,
    });
  });
}
export async function liveState(
  sessionId: string,
  token?: string,
  audience: "public" | "control" | "overlay" = "public",
): Promise<LiveState> {
  const db = await database();
  id.parse(sessionId);
  return db.transaction(async (tx) => {
    const s = await locked(tx, sessionId);
    const a = audience === "overlay" ? null : await identity(tx, token);
    const [permission] =
      a && a.workspaceId === s.workspace_id
        ? await tx.rows<{ role: string }>(
            "SELECT role FROM membership WHERE workspace_id=$1 AND account_id=$2",
            [s.workspace_id, a.id],
          )
        : [];
    const canManage =
        permission?.role === "creator" || permission?.role === "manager",
      canReview = canManage || permission?.role === "moderator",
      control = audience === "control";
    if (control) check(canReview, "Нет доступа к управлению", 403);
    await advance(tx, s);
    const [w] = await tx.rows<LiveState["workspace"]>(
      "SELECT name,slug,avatar FROM workspace WHERE id=$1",
      [s.workspace_id],
    );
    const [counts] = await tx.rows<LiveState["counts"]>(
      `SELECT count(*)::int AS total,count(*) FILTER(WHERE status='admitted')::int AS admitted,count(*) FILTER(WHERE status='review')::int AS review FROM live_entry WHERE session_id=$1`,
      [s.id],
    );
    const entries = await tx.rows<LiveEntry>(
      control
        ? "SELECT id,name,status,reason,created FROM live_entry WHERE session_id=$1 ORDER BY created DESC,id LIMIT 125"
        : "SELECT id,name,status,'' AS reason,created FROM live_entry WHERE session_id=$1 AND status='admitted' ORDER BY created DESC,id LIMIT 64",
      [s.id],
    );
    const wheelEntries = await tx.rows<LiveEntry>(
      "SELECT id,name,status,'' AS reason,created FROM live_entry WHERE session_id=$1 AND status='admitted' ORDER BY id LIMIT 12",
      [s.id],
    );
    const results = await tx.rows<LiveResult>(
      `SELECT r.id,e.id AS "entryId",e.name,r.slot,r.created,r.reveal_at AS "revealAt",r.expires,r.status FROM live_result r JOIN live_entry e ON e.id=r.entry_id WHERE r.session_id=$1 ORDER BY r.created,r.id`,
      [s.id],
    );
    const [t] = a
      ? await tx.rows<{ twitch_id: string }>(
          "SELECT twitch_id FROM twitch_identity WHERE account_id=$1",
          [a.id],
        )
      : [];
    const [mine] = t
      ? await tx.rows<{ id: string; status: LiveEntry["status"] }>(
          "SELECT id,status FROM live_entry WHERE session_id=$1 AND identity_key=$2",
          [s.id, "twitch:" + t.twitch_id],
        )
      : [];
    const view = summary(s);
    if (!control)
      view.settings = { ...view.settings, poolId: "", autoReroll: false };
    return {
      ...view,
      workspace: w,
      serverNow: new Date().toISOString(),
      counts,
      wheelEntries: wheelEntries.map((e) => ({
        ...e,
        created: iso(e.created),
      })),
      entries: entries.map((e) => ({ ...e, created: iso(e.created) })),
      results: results.map((r) => ({
        ...r,
        created: iso(r.created),
        revealAt: iso(r.revealAt),
        expires: r.expires ? iso(r.expires) : null,
      })),
      me: {
        authenticated: !!a,
        twitch: !!t,
        entryId: mine?.id ?? null,
        status: mine?.status ?? null,
      },
      canManage: control && canManage,
      canReview: control && canReview,
    };
  });
}
export async function liveWorkspace(token?: string): Promise<LiveWorkspace> {
  const db = await database(),
    a = await user(db, token),
    space = await workspace(db, a);
  const rows = await db.rows<Session>(
    "SELECT " +
      sessionColumns +
      " FROM live_session WHERE workspace_id=$1 ORDER BY created DESC,id DESC",
    [space],
  );
  for (const s of rows) {
    if (
      (s.status === "open" &&
        s.ends &&
        Date.parse(iso(s.ends)) <= Date.now()) ||
      s.status === "drawing"
    ) {
      await db.transaction(async (tx) => {
        const current = await locked(tx, s.id);
        await advance(tx, current);
        s.status = current.status;
      });
    }
  }
  const presets = await db.rows<LiveWorkspace["presets"][number]>(
    "SELECT id,name,settings FROM live_preset WHERE workspace_id=$1 ORDER BY name,id",
    [space],
  );
  return {
    sessions: rows.map(summary),
    last: rows[0]?.settings ?? null,
    presets,
  };
}
/** May also be invoked by an authenticated background worker when nobody is polling. */
export async function advanceLiveSessions() {
  const db = await database();
  const items = await db.rows<{
    id: string;
  }>(`SELECT s.id FROM live_session s WHERE (s.status='open' AND s.ends<=now())
 OR (s.status='drawing' AND NOT EXISTS(SELECT 1 FROM live_result r WHERE r.session_id=s.id AND r.reveal_at>now() AND r.status<>'replaced'))
 OR (s.status IN('closed','ended') AND s.settings->>'autoReroll'='true' AND EXISTS(SELECT 1 FROM live_result r WHERE r.session_id=s.id AND r.status='pending' AND r.expires<=now()) AND EXISTS(SELECT 1 FROM live_entry e WHERE e.session_id=s.id AND e.status='admitted' AND NOT EXISTS(SELECT 1 FROM live_result r WHERE r.entry_id=e.id)))
 ORDER BY s.created LIMIT 100`);
  for (const item of items)
    await db.transaction(async (tx) => advance(tx, await locked(tx, item.id)));
}

export async function liveEntryPage(
  sessionId: string,
  token: string | undefined,
  query: { q?: string; status?: string; offset?: number } = {},
) {
  const db = await database(),
    a = await user(db, token),
    space = await workspace(db, a);
  const parsed = z
    .object({
      q: z.string().max(100).default(""),
      status: z.enum(["admitted", "review", "rejected", "all"]).default("all"),
      offset: z.number().int().min(0).default(0),
    })
    .parse(query);
  check(
    (
      await db.rows(
        "SELECT id FROM live_session WHERE id=$1 AND workspace_id=$2",
        [id.parse(sessionId), space],
      )
    ).length,
    "Сессия не найдена",
    404,
  );
  const where =
    " FROM live_entry WHERE session_id=$1 AND ($2='all' OR status=$2) AND position(lower($3) IN lower(name))>0";
  const args = [sessionId, parsed.status, parsed.q];
  const [count] = await db.rows<{ n: number }>(
    "SELECT count(*)::int AS n" + where,
    args,
  );
  const page = await db.rows<LiveEntry>(
    "SELECT id,name,status,reason,created" +
      where +
      " ORDER BY created DESC,id LIMIT 30 OFFSET $4::int",
    [...args, parsed.offset],
  );
  return {
    entries: page.map((e) => ({ ...e, created: iso(e.created) })),
    total: count.n,
  };
}
