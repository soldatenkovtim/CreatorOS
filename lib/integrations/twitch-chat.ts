import { randomBytes, createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { database } from "../server/database";
import { check, ServiceError } from "../server/model";
import { configuration, config, post, chatScopes } from "./twitch";
import { ingestChatMessage } from "../live/engine";

function webhookConfig() {
  const settings = configuration(),
    secret = process.env.TWITCH_EVENTSUB_SECRET;
  if (!settings || !secret || !/^[\x21-\x7e]{10,100}$/.test(secret))
    return null;
  const url = new URL(settings.redirect);
  return url.protocol === "https:" && (!url.port || url.port === "443")
    ? { origin: url.origin, secret }
    : null;
}
const keyFor = (binding: string, seed: string) =>
  createHmac("sha256", seed).update(binding).digest("hex");
let tokenCache: { client: string; token: string; expiry: number } | undefined;
async function appToken() {
  const { client, secret } = config();
  if (tokenCache?.client === client && tokenCache.expiry > Date.now() + 60000)
    return tokenCache.token;
  const res = await post("token", {
    client_id: client,
    client_secret: secret,
    grant_type: "client_credentials",
  });
  check(res.ok, "Не удалось авторизовать чат-бот", 502);
  const data = z
    .object({
      access_token: z.string().min(1),
      expires_in: z.number().positive(),
    })
    .parse(await res.json());
  tokenCache = {
    client,
    token: data.access_token,
    expiry: Date.now() + 1000 * data.expires_in,
  };
  return data.access_token;
}
async function helix(resource: string, init: RequestInit = {}) {
  const response = await fetch("https://api.twitch.tv/helix/" + resource, {
    ...init,
    headers: {
      "Client-Id": config().client,
      Authorization: "Bearer " + (await appToken()),
      "Content-Type": "application/json",
    },
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(6000),
  });
  if (response.status === 401) tokenCache = undefined;
  return response;
}
type LinkInfo = {
  external_id: string;
  scopes: string[];
  status: string | null;
  remote_id: string | null;
  binding: string | null;
};
const linkSql =
  "SELECT i.external_id,i.scopes,c.status,c.remote_id,c.binding FROM integration i LEFT JOIN twitch_chat_subscription c ON c.workspace_id=i.workspace_id AND c.provider=i.provider WHERE i.provider='twitch' AND i.workspace_id=$1";
export const chatWebhookAvailable = () => Boolean(webhookConfig());
export async function twitchChatStatus(workspaceId: string) {
  const db = await database(),
    available = chatWebhookAvailable();
  const [row] = await db.rows<LinkInfo>(linkSql, [workspaceId]);
  const connected = Boolean(
    available &&
    row?.status === "enabled" &&
    chatScopes.every((scope) => row.scopes.includes(scope)),
  );
  return { available, connected, canSend: connected };
}
export async function provisionChat(workspaceId: string) {
  const cfg = webhookConfig();
  check(cfg, "Для чата нужен публичный HTTPS callback и секрет EventSub", 503);
  const db = await database();
  const pending = await db.transaction(async (tx) => {
    const [grant] = await tx.rows<LinkInfo>(
      "SELECT external_id,scopes FROM integration WHERE provider='twitch' AND workspace_id=$1 FOR UPDATE",
      [workspaceId],
    );
    check(
      grant && chatScopes.every((scope) => grant.scopes.includes(scope)),
      "Требуются разрешения чата",
      403,
    );
    const [old] = await tx.rows<{
      status: string;
      fresh: boolean;
      binding: string;
    }>(
      "SELECT binding,status,updated_at>now()-interval '3 minutes' AS fresh FROM twitch_chat_subscription WHERE workspace_id=$1",
      [workspaceId],
    );
    if (old?.status === "enabled" || (old?.status === "pending" && old.fresh))
      return null;
    const binding = old?.binding ?? randomBytes(24).toString("hex");
    await tx.rows(
      "INSERT INTO twitch_chat_subscription(workspace_id,binding) VALUES($1,$2) ON CONFLICT(workspace_id) DO UPDATE SET binding=excluded.binding,remote_id=NULL,status='pending',updated_at=now()",
      [workspaceId, binding],
    );
    return { binding, external: grant.external_id };
  });
  if (!pending) return;
  const { binding, external } = pending;
  try {
    const result = await helix("eventsub/subscriptions", {
      method: "POST",
      body: JSON.stringify({
        type: "channel.chat.message",
        version: "1",
        condition: { broadcaster_user_id: external, user_id: external },
        transport: {
          method: "webhook",
          callback: cfg.origin + "/api/twitch/events?link=" + binding,
          secret: keyFor(binding, cfg.secret),
        },
      }),
    });
    if (result.status === 409) {
      // Twitch may already have registered this callback before a timeout or interrupted response.
      let cursor: string | undefined;
      do {
        const query = new URLSearchParams({
          user_id: external,
          ...(cursor ? { after: cursor } : {}),
        });
        const list = await helix("eventsub/subscriptions?" + query);
        check(
          list.ok,
          "Не удалось проверить существующую подписку Twitch",
          502,
        );
        const found = z
          .object({
            data: z.array(
              z.object({
                id: z.string(),
                type: z.string(),
                status: z.string(),
                transport: z.object({ callback: z.string().optional() }),
              }),
            ),
            pagination: z.object({ cursor: z.string().optional() }),
          })
          .parse(await list.json());
        const remote = found.data.find(
          (item) =>
            item.type === "channel.chat.message" &&
            item.transport.callback ===
              cfg.origin + "/api/twitch/events?link=" + binding &&
            ["enabled", "webhook_callback_verification_pending"].includes(
              item.status,
            ),
        );
        if (remote) {
          await db.rows(
            "UPDATE twitch_chat_subscription SET remote_id=$2,status=CASE WHEN status='enabled' OR $3::boolean THEN 'enabled' ELSE 'pending' END,updated_at=now() WHERE binding=$1 AND status<>'revoked'",
            [binding, remote.id, remote.status === "enabled"],
          );
          return;
        }
        cursor = found.pagination.cursor;
      } while (cursor);
    }
    check(result.ok, "Twitch отклонил подписку на события чата", 502);
    const payload = z
      .object({ data: z.array(z.object({ id: z.string().min(1) })).min(1) })
      .parse(await result.json());
    await db.rows(
      "UPDATE twitch_chat_subscription SET remote_id=$2 WHERE binding=$1 AND (remote_id IS NULL OR remote_id=$2)",
      [binding, payload.data[0].id],
    );
  } catch (e) {
    await db.rows(
      "UPDATE twitch_chat_subscription SET status='failed' WHERE binding=$1 AND status='pending'",
      [binding],
    );
    throw e;
  }
}
export async function retireChat(workspace: string) {
  const db = await database();
  const [row] = await db.rows<LinkInfo>(linkSql, [workspace]);
  if (row?.remote_id) {
    const response = await helix(
      "eventsub/subscriptions?id=" + encodeURIComponent(row.remote_id),
      { method: "DELETE" },
    );
    check(
      response.ok || response.status === 404,
      "Не удалось отключить события Twitch",
      502,
    );
  }
}
export async function getTwitchCreatedAt(id: string) {
  const res = await helix("users?id=" + encodeURIComponent(id));
  check(res.ok, "Twitch временно недоступен", 502);
  const { data } = z
    .object({
      data: z.array(
        z.object({
          id: z.string(),
          created_at: z.iso.datetime({ offset: true }),
        }),
      ),
    })
    .parse(await res.json());
  return data.find((user) => user.id === id)?.created_at;
}
function checkedBody(raw: string, headers: Headers, binding: string) {
  const cfg = webhookConfig();
  check(cfg, "Приём событий недоступен", 503);
  check(/^[0-9a-f]{48}$/.test(binding), "Нет подписки", 404);
  const id = headers.get("twitch-eventsub-message-id") || "",
    at = headers.get("twitch-eventsub-message-timestamp") || "",
    sig = headers.get("twitch-eventsub-message-signature") || "";
  check(
    id.length > 0 &&
      id.length <= 200 &&
      Number.isFinite(Date.parse(at)) &&
      Math.abs(Date.now() - Date.parse(at)) <= 600000,
    "Истекло время события",
    403,
  );
  const expected =
    "sha256=" +
    createHmac("sha256", keyFor(binding, cfg.secret))
      .update(id)
      .update(at)
      .update(raw)
      .digest("hex");
  check(
    /^sha256=[a-f0-9]{64}$/.test(sig) &&
      timingSafeEqual(Buffer.from(expected), Buffer.from(sig)),
    "Неверная подпись Twitch",
    403,
  );
  try {
    return { id, at, data: JSON.parse(raw) };
  } catch {
    throw new ServiceError(400, "Некорректное событие");
  }
}
export async function handleWebhook(
  raw: string,
  headers: Headers,
  binding: string,
) {
  const { at, data } = checkedBody(raw, headers, binding);
  const eventType = headers.get("twitch-eventsub-message-type");
  const schema = z.object({
    subscription: z.object({
      id: z.string().min(1),
      type: z.literal("channel.chat.message"),
      status: z.string().min(1),
      version: z.literal("1"),
      condition: z.object({
        broadcaster_user_id: z.string(),
        user_id: z.string(),
      }),
    }),
  });
  const { subscription } = schema.parse(data),
    db = await database();
  const [row] = await db.rows<{
    external_id: string;
    workspace_id: string;
    status: string;
    remote_id: string | null;
  }>(
    "SELECT i.external_id,c.workspace_id,c.remote_id,c.status FROM twitch_chat_subscription c JOIN integration i USING(workspace_id,provider) WHERE binding=$1",
    [binding],
  );
  check(
    row &&
      row.external_id === subscription.condition.broadcaster_user_id &&
      row.external_id === subscription.condition.user_id &&
      (!row.remote_id || row.remote_id === subscription.id),
    "Другая подписка",
    403,
  );
  if (eventType === "webhook_callback_verification") {
    check(
      subscription.status === "webhook_callback_verification_pending" &&
        (row.status === "pending" || row.status === "enabled"),
      "Подписка отозвана",
      410,
    );
    const { challenge } = z
      .object({ challenge: z.string().min(1).max(2048) })
      .parse(data);
    await db.rows(
      "UPDATE twitch_chat_subscription SET status='enabled',remote_id=$2,updated_at=now() WHERE binding=$1",
      [binding, subscription.id],
    );
    return challenge;
  }
  if (eventType === "revocation") {
    check(
      subscription.status !== "enabled" &&
        subscription.status !== "webhook_callback_verification_pending",
      "Неверное состояние подписки",
      403,
    );
    await db.rows(
      "UPDATE twitch_chat_subscription SET status='revoked',updated_at=now() WHERE binding=$1",
      [binding],
    );
    return null;
  }
  check(
    row.status === "enabled" &&
      subscription.status === "enabled" &&
      eventType === "notification",
    "Нет активной подписки",
    403,
  );
  const { event } = z
    .object({
      event: z.object({
        broadcaster_user_id: z.string(),
        chatter_user_id: z.string().min(1),
        chatter_user_name: z.string().min(1).max(128),
        message_id: z.string().min(1).max(160),
        message: z.object({ text: z.string().max(4096) }),
        source_broadcaster_user_id: z.string().nullish(),
      }),
    })
    .parse(data);
  check(event.broadcaster_user_id === row.external_id, "Другой канал", 403);
  if (
    event.source_broadcaster_user_id &&
    event.source_broadcaster_user_id !== row.external_id
  )
    return null;
  // Query the exact keyword before looking up any viewer profile. Never persist chat text.
  const [active] = await db.rows<{ min_age: number }>(
    "SELECT (settings->>'minAge')::int AS min_age FROM live_session WHERE workspace_id=$1 AND status='open' AND settings->>'source'='chat' AND lower(settings->>'keyword')=lower($2) AND created<=$3::timestamptz AND (ends IS NULL OR ends>now())",
    [row.workspace_id, event.message.text.trim(), at],
  );
  if (!active) return null;
  const createdAt =
    active.min_age > 0
      ? await getTwitchCreatedAt(event.chatter_user_id).catch(() => undefined)
      : undefined;
  await ingestChatMessage(row.workspace_id, {
    id: event.message_id,
    twitchId: event.chatter_user_id,
    name: event.chatter_user_name,
    text: event.message.text,
    at,
    createdAt,
  });
  return null;
}
async function send(workspace: string, message: string) {
  const db = await database();
  const [row] = await db.rows<LinkInfo>(linkSql, [workspace]);
  check(
    webhookConfig() &&
      row?.status === "enabled" &&
      chatScopes.every((scope) => row.scopes.includes(scope)),
    "Бот канала не подключён",
    409,
  );
  const res = await helix("chat/messages", {
    method: "POST",
    body: JSON.stringify({
      broadcaster_id: row.external_id,
      sender_id: row.external_id,
      message,
      for_source_only: true,
    }),
  });
  check(res.ok, "Twitch отклонил сообщение", 502);
  const body = z
    .object({ data: z.array(z.object({ is_sent: z.boolean() })) })
    .parse(await res.json());
  check(body.data[0]?.is_sent, "Twitch не опубликовал сообщение", 502);
}
export async function postSessionChat(workspaceId: string, sessionId: string) {
  const db = await database(),
    cfg = webhookConfig();
  check(cfg, "Чат-бот недоступен", 503);
  const [session] = await db.rows(
    "SELECT id FROM live_session WHERE id=$1 AND workspace_id=$2 AND status='open' AND settings->>'source'='public' AND (ends IS NULL OR ends>now())",
    [sessionId, workspaceId],
  );
  check(session, "Нет открытой рулетки в этом канале", 409);
  await send(
    workspaceId,
    "Приём участников открыт! " +
      cfg.origin +
      "/r/" +
      encodeURIComponent(sessionId),
  );
}
export async function sweepWinnerAnnouncements(scope?: {
  workspaceId: string;
  sessionId: string;
}) {
  const cfg = webhookConfig();
  if (!cfg) return { sent: 0, failed: 0 };
  const db = await database();
  const rows = await db.rows<{
    id: string;
    workspace: string;
    session: string;
    name: string;
  }>(
    `SELECT r.id,s.workspace_id AS workspace,s.id AS session,e.name FROM live_result r JOIN live_session s ON s.id=r.session_id JOIN live_entry e ON e.id=r.entry_id JOIN twitch_chat_subscription c ON c.workspace_id=s.workspace_id LEFT JOIN twitch_announcement a ON a.result_id=r.id
 WHERE s.settings->>'source'='chat' AND s.status<>'cancelled' AND r.reveal_at<=now() AND r.status<>'replaced' AND (r.expires IS NULL OR r.expires>now() OR r.status='confirmed') AND e.identity_key LIKE 'twitch:%' AND c.status='enabled'
 AND ($1::text IS NULL OR s.workspace_id=$1) AND ($2::text IS NULL OR s.id=$2) AND (a.result_id IS NULL OR (a.state='failed' AND a.attempts<3 AND a.retry_at<=now())) ORDER BY r.reveal_at LIMIT 4`,
    [scope?.workspaceId ?? null, scope?.sessionId ?? null],
  );
  let sent = 0,
    failed = 0;
  for (const row of rows) {
    const acquired = await db.rows(
      "INSERT INTO twitch_announcement(result_id,workspace_id,state) VALUES($1,$2,'sending') ON CONFLICT(result_id) DO UPDATE SET state='sending',attempts=twitch_announcement.attempts+1 WHERE twitch_announcement.state='failed' AND twitch_announcement.attempts<3 AND twitch_announcement.retry_at<=now() RETURNING result_id",
      [row.id, row.workspace],
    );
    if (!acquired.length) continue;
    try {
      await send(
        row.workspace,
        "Победитель розыгрыша: " +
          row.name +
          "! Получить награду: " +
          cfg.origin +
          "/claim/" +
          encodeURIComponent(row.session),
      );
      await db.rows(
        "UPDATE twitch_announcement SET state='sent' WHERE result_id=$1",
        [row.id],
      );
      sent++;
    } catch (error) {
      // A lost response could already have been delivered. Retry only explicit refusals.
      await db.rows(
        "UPDATE twitch_announcement SET state=$2,retry_at=now()+interval '1 minute' WHERE result_id=$1",
        [row.id, error instanceof ServiceError ? "failed" : "unknown"],
      );
      failed++;
    }
  }
  return { sent, failed };
}

export async function postActivityChat(workspace: string, id: string) {
  const cfg = webhookConfig();
  check(cfg, "Чат Twitch не подключён", 409);
  await send(
    workspace,
    "Присоединяйтесь к активности: " +
      cfg.origin +
      "/a/" +
      encodeURIComponent(id),
  );
}
type StreamInfo = {
  title: string;
  category: string;
  viewers: number;
  started: string;
};
const streams = new Map<string, { until: number; value: StreamInfo | null }>();
export async function streamSnapshot(
  channel: string,
): Promise<StreamInfo | null> {
  const cached = streams.get(channel);
  if (cached && cached.until > Date.now()) return cached.value;
  let value: StreamInfo | null = null;
  try {
    const response = await helix(
      "streams?user_id=" + encodeURIComponent(channel),
      { signal: AbortSignal.timeout(3500) },
    );
    if (response.ok) {
      const { data } = z
        .object({
          data: z.array(
            z.object({
              title: z.string(),
              game_name: z.string(),
              viewer_count: z.number(),
              started_at: z.string(),
            }),
          ),
        })
        .parse(await response.json());
      if (data.length)
        value = {
          title: data[0].title,
          category: data[0].game_name,
          viewers: data[0].viewer_count,
          started: data[0].started_at,
        };
    }
  } catch {}
  streams.set(channel, { until: Date.now() + 30000, value });
  return value;
}
