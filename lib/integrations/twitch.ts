import { randomBytes } from "node:crypto";
import { z } from "zod";
import { database, type Connection } from "../server/database";
import { check, identity, record, staff } from "../server/model";
import { hash, seal, unseal } from "../server/security";

export const chatScopes = [
  "user:read:chat",
  "user:write:chat",
  "user:bot",
  "channel:bot",
];
const endpoint = "https://id.twitch.tv/oauth2/";
const tokenSchema = z.object({
  access_token: z.string().min(1),
  refresh_token: z.string().min(1),
  expires_in: z.number().int().positive(),
});
const validationSchema = z.object({
  client_id: z.string(),
  user_id: z.string().min(1),
  login: z
    .string()
    .regex(/^[A-Za-z0-9_]{1,25}$/)
    .optional(),
  scopes: z.array(z.string()).nullable(),
});
type Credentials = { access: string; refresh: string; expiresAt: number };
type Integration = {
  workspace: string;
  external: string;
  ciphertext: string;
  fresh: boolean;
};
const selectIntegration = `SELECT workspace_id AS workspace,external_id AS external,token_ciphertext AS ciphertext,
  validated_at > now() - interval '50 minutes' AS fresh FROM integration WHERE provider='twitch'`;

export function configuration() {
  const client = process.env.TWITCH_CLIENT_ID,
    secret = process.env.TWITCH_CLIENT_SECRET,
    redirect = process.env.TWITCH_REDIRECT_URI;
  if (!client || !secret || !redirect) return null;
  try {
    const url = new URL(redirect);
    if (
      url.pathname !== "/api/twitch/callback" ||
      url.search ||
      url.hash ||
      url.username ||
      url.password
    )
      return null;
    if (
      url.protocol !== "https:" &&
      !(
        url.protocol === "http:" &&
        ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
      )
    )
      return null;
    return { client, secret, redirect };
  } catch {
    return null;
  }
}
export function config() {
  const value = configuration();
  check(value, "Для Twitch требуются credentials", 503);
  return value;
}
export async function manager(db: Connection, token: string) {
  const user = await identity(db, token);
  check(user?.workspaceId, "Требуется доступ к пространству", 403);
  staff(user.role);
  return { id: user.id, workspace: user.workspaceId };
}
export async function post(path: string, body: Record<string, string>) {
  return fetch(endpoint + path, {
    method: "POST",
    body: new URLSearchParams(body),
    cache: "no-store",
    signal: AbortSignal.timeout(6000),
    redirect: "error",
  });
}
export async function exchange(params: Record<string, string>) {
  const { client, secret } = config();
  const response = await post("token", {
    client_id: client,
    client_secret: secret,
    ...params,
  });
  if (response.status === 400 || response.status === 401) return null;
  check(response.ok, "Twitch временно недоступен", 502);
  const token = tokenSchema.parse(await response.json());
  return {
    access: token.access_token,
    refresh: token.refresh_token,
    expiresAt: Date.now() + token.expires_in * 1000,
  };
}
export async function validate(token: string) {
  const response = await fetch(endpoint + "validate", {
    headers: { Authorization: "Bearer " + token },
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(6000),
  });
  if (response.status === 401) return null;
  check(response.ok, "Не удалось проверить подключение", 502);
  const details = validationSchema.parse(await response.json());
  return details.client_id === config().client ? details : null;
}
export async function beginTwitch(session: string, chat = false) {
  const { client, redirect } = config(),
    db = await database();
  const state = randomBytes(32).toString("base64url"),
    digest = hash(session);
  await db.transaction(async (tx) => {
    const user = await manager(tx, session);
    const [linked] = await tx.rows(selectIntegration + " AND workspace_id=$1", [
      user.workspace,
    ]);
    check(chat || !linked, "Сначала отключите прежний Twitch-аккаунт", 409);
    // Serialize starts for this session and replace any older pending request.
    await tx.rows(
      "SELECT digest FROM session_record WHERE digest=$1 FOR UPDATE",
      [digest],
    );
    const [existing] = await tx.rows(
      "SELECT 1 FROM oauth_state WHERE session_digest=$1 AND expires>now()+interval '9 minutes 55 seconds'",
      [digest],
    );
    check(!existing, "Повторите через несколько секунд", 429);
    await tx.rows(
      "DELETE FROM oauth_state WHERE expires<=now() OR session_digest=$1",
      [digest],
    );
    await tx.rows(
      "INSERT INTO oauth_state(state_hash,session_digest,workspace_id,expires,purpose) VALUES($1,$2,$3,now()+interval '10 minutes',$4)",
      [hash(state), digest, user.workspace, chat ? "chat" : "channel"],
    );
  });
  const url = new URL(endpoint + "authorize");
  url.search = new URLSearchParams({
    response_type: "code",
    client_id: client,
    redirect_uri: redirect,
    scope: chat ? chatScopes.join(" ") : "",
    state,
    force_verify: "true",
  }).toString();
  return url;
}
export async function finishTwitch(
  session: string,
  state: string,
  code: string | null,
) {
  const db = await database(),
    { redirect } = config();
  check(/^[A-Za-z0-9_-]{43}$/.test(state), "Ссылка истекла", 410);
  const [pending] = await db.rows<{ workspace_id: string; purpose: string }>(
    "DELETE FROM oauth_state WHERE state_hash=$1 AND session_digest=$2 AND expires>now() RETURNING workspace_id,purpose",
    [hash(state), hash(session)],
  );
  check(pending, "Ссылка истекла", 410);
  if (!code) return "cancelled";
  check(code.length <= 1024, "Неверный код");
  const credentials = await exchange({
    grant_type: "authorization_code",
    code,
    redirect_uri: redirect,
  });
  check(credentials, "Не удалось подтвердить код", 400);
  const details = await validate(credentials.access);
  check(details, "Не удалось подтвердить аккаунт", 400);
  const chat = pending.purpose === "chat";
  check(
    !chat || chatScopes.every((scope) => details.scopes?.includes(scope)),
    "Недостаточно разрешений для чата",
    403,
  );
  const sealed = await seal(JSON.stringify(credentials));
  await db.transaction(async (tx) => {
    const user = await manager(tx, session);
    check(
      user.workspace === pending.workspace_id,
      "Пространство изменилось",
      403,
    );
    const added = await tx.rows(
      `INSERT INTO integration(workspace_id,provider,external_id,token_ciphertext,scopes,consented,validated_at,profile_login)
      VALUES($1,'twitch',$2,$3,$4::text[],now(),now(),$6) ON CONFLICT(workspace_id,provider) DO UPDATE SET token_ciphertext=excluded.token_ciphertext,scopes=excluded.scopes,profile_login=excluded.profile_login,consented=now(),validated_at=now() WHERE $5::boolean AND integration.external_id=excluded.external_id RETURNING provider`,
      [
        user.workspace,
        details.user_id,
        sealed.ciphertext,
        details.scopes ?? [],
        chat,
        details.login ?? null,
      ],
    );
    check(added.length, "Сначала отключите прежний Twitch-аккаунт", 409);
    await record(
      tx,
      user.workspace,
      user.id,
      "twitch.connect",
      chat
        ? "Разрешены чтение и отправка сообщений от имени канала"
        : "Подключён публичный профиль Twitch",
    );
  });
  if (chat) {
    const { provisionChat } = await import("./twitch-chat");
    await provisionChat(pending.workspace_id);
    return "chat-connected";
  }
  return "connected";
}

async function checkIntegration(workspace: string, force = false) {
  const db = await database();
  return db.transaction(async (tx) => {
    // Refresh can rotate the refresh token. Serialize it with disconnect and other workers.
    const [row] = await tx.rows<Integration>(
      selectIntegration + " AND workspace_id=$1 FOR UPDATE",
      [workspace],
    );
    if (!row) return false;
    if (row.fresh && !force) return true;
    let tokens: Credentials | null = JSON.parse(await unseal(row.ciphertext));
    if (tokens && tokens.expiresAt <= Date.now() + 3600000) {
      tokens = await exchange({
        grant_type: "refresh_token",
        refresh_token: tokens.refresh,
      });
    }
    const details = tokens && (await validate(tokens.access));
    if (!details || details.user_id !== row.external || !tokens) {
      await tx.rows(
        "DELETE FROM integration WHERE workspace_id=$1 AND provider='twitch'",
        [workspace],
      );
      return false;
    }
    const sealed = await seal(JSON.stringify(tokens));
    await tx.rows(
      "UPDATE integration SET token_ciphertext=$2,scopes=$3::text[],profile_login=coalesce($4,profile_login),validated_at=now() WHERE workspace_id=$1 AND provider='twitch'",
      [
        workspace,
        sealed.ciphertext,
        details.scopes ?? [],
        details.login ?? null,
      ],
    );
    return true;
  });
}
export async function twitchStatus(
  userId?: string,
): Promise<{ available: boolean; connected: boolean }> {
  const available = Boolean(configuration());
  if (!userId) return { available, connected: false };
  const db = await database();
  const [row] = await db.rows<Integration>(
    selectIntegration +
      ` AND workspace_id=(SELECT workspace_id FROM membership WHERE account_id=$1 ORDER BY CASE role WHEN 'creator' THEN 0 WHEN 'manager' THEN 1 ELSE 2 END,workspace_id LIMIT 1)`,
    [userId],
  );
  if (!row || !available) return { available, connected: false };
  return {
    available,
    connected: row.fresh || (await checkIntegration(row.workspace)),
  };
}
export async function disconnectTwitch(session: string) {
  const db = await database(),
    { client } = config();
  await db.transaction(async (tx) => {
    const user = await manager(tx, session);
    const [row] = await tx.rows<Integration>(
      selectIntegration + " AND workspace_id=$1 FOR UPDATE",
      [user.workspace],
    );
    await tx.rows("DELETE FROM oauth_state WHERE workspace_id=$1", [
      user.workspace,
    ]);
    if (!row) return;
    const token: Credentials = JSON.parse(await unseal(row.ciphertext));
    const res = await post("revoke", {
      client_id: client,
      token: token.access,
    });
    check(res.ok || res.status === 400, "Не удалось отозвать доступ", 502);
    await tx.rows(
      "DELETE FROM integration WHERE workspace_id=$1 AND provider='twitch'",
      [user.workspace],
    );
    await record(
      tx,
      user.workspace,
      user.id,
      "twitch.disconnect",
      "Доступ Twitch отозван",
    );
  });
}
export async function validateConnections(force = false) {
  config();
  const db = await database();
  let cursor = "",
    checked = 0,
    failed = 0;
  for (;;) {
    const rows = await db.rows<Integration>(
      selectIntegration +
        " AND workspace_id>$1 AND ($2::boolean OR validated_at<=now()-interval '50 minutes') ORDER BY workspace_id LIMIT 20",
      [cursor, force],
    );
    if (!rows.length) break;
    for (const row of rows) {
      cursor = row.workspace;
      try {
        await checkIntegration(row.workspace, force);
        checked++;
      } catch {
        failed++;
      }
    }
  }
  return { checked, failed };
}
