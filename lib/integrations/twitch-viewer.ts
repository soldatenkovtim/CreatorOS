import {queueSecurityMail} from "../auth/mail";
import type {Language} from "../i18n/locale";
import { returnPath } from "../auth/return";
import { authEvent } from "../auth/events";
import {
  attributeSignup,
  attributeCampaign,
  acquireFromActivity,
} from "../business/core";
import { randomBytes, randomUUID } from "node:crypto";
import { z } from "zod";
import { database } from "../server/database";
import { check, identity, ServiceError } from "../server/model";
import { hash } from "../server/security";
import { session as issueSession } from "../server/service";
import { config, configuration, exchange, validate } from "./twitch";
export const viewerOAuthAvailable = () => Boolean(configuration());
const nonce = () => randomBytes(32).toString("base64url");
export async function beginViewer(
  next: string,
  token?: string,
  remove = false,
  client = "local",
) {
  const settings = config();
  check(
    remove ? next === "/viewer/profile" : returnPath(next),
    "Некорректная ссылка",
  );
  const browser = nonce(),
    state = "v_" + nonce(),
    db = await database();
  const user = await identity(db, token);
  check(
    !remove || (user && user.email === null),
    "Требуется аккаунт Twitch",
    403,
  );
  const [usage] = await db.rows<{ count: number }>(
    "INSERT INTO rate_window VALUES($1,1,now()+interval '1 minute') ON CONFLICT(bucket) DO UPDATE SET count=CASE WHEN rate_window.expires<=now() THEN 1 ELSE rate_window.count+1 END, expires=CASE WHEN rate_window.expires<=now() THEN excluded.expires ELSE rate_window.expires END RETURNING count",
    [hash("viewer-login:" + client)],
  );
  check(usage.count <= 90, "Слишком много попыток входа", 429);
  await db.rows("DELETE FROM twitch_viewer_oauth WHERE expires<=now()");
  await db.rows(
    "INSERT INTO twitch_viewer_oauth VALUES($1,$2,$3,$4,$5,now()+interval '10 minutes')",
    [
      hash(state),
      hash(browser),
      user && token ? hash(token) : null,
      next,
      remove,
    ],
  );
  await authEvent(db, "auth.started", "twitch", user?.id ?? null, next);
  await authEvent(
    db,
    "auth.provider_selected",
    "twitch",
    user?.id ?? null,
    next,
  );
  const url = new URL("https://id.twitch.tv/oauth2/authorize");
  url.search = new URLSearchParams({
    response_type: "code",
    client_id: settings.client,
    redirect_uri: settings.redirect,
    scope: "",
    state,
    force_verify: "true",
  }).toString();
  return { url, browser };
}
type Pending = {
  return_path: string;
  session_digest: string | null;
  delete_account: boolean;
};
export async function finishViewer(
  state: string,
  browser: string,
  code: string | null,
  session?: string,
  referral?: string,
  attribution?: string,
  lang:Language="ru",
) {
  const db = await database(),
    settings = config();
  check(
    /^v_[A-Za-z0-9_-]{43}$/.test(state) && /^[A-Za-z0-9_-]{43}$/.test(browser),
    "Истёк вход через Twitch",
    410,
  );
  const [pending] = await db.rows<Pending>(
    "DELETE FROM twitch_viewer_oauth WHERE state_hash=$1 AND browser_hash=$2 AND expires>now() RETURNING return_path,session_digest,delete_account",
    [hash(state), hash(browser)],
  );
  check(pending, "Истёк вход через Twitch", 410);
  const failed = (status: string) => ({
    next: pending.return_path.startsWith("/account/security")
      ? "/account/security?twitch=" + status
      : "/auth/login?twitch=" +
        status +
        "&next=" +
        encodeURIComponent(pending.return_path),
    token: undefined,
    removed: false,
  });
  if (!code) {
    await authEvent(db, "auth.failed", "twitch", null, pending.return_path);
    return failed("cancelled");
  }
  if (code.length > 1024) return failed("failed");
  try {
    const token = await exchange({
      grant_type: "authorization_code",
      code,
      redirect_uri: settings.redirect,
    });
    check(token, "Не удалось подтвердить вход", 401);
    const details = await validate(token.access);
    check(details, "Не удалось подтвердить Twitch ID", 401);
    const response = await fetch("https://api.twitch.tv/helix/users", {
      headers: {
        "Client-Id": settings.client,
        Authorization: "Bearer " + token.access,
      },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(6000),
    });
    check(response.ok, "Twitch временно недоступен", 502);
    const profile = z
      .object({
        data: z.array(
          z.object({
            id: z.string(),
            display_name: z.string().min(1).max(100),
            profile_image_url: z.string().max(2000),
            created_at: z.iso.datetime({ offset: true }),
          }),
        ),
      })
      .parse(await response.json()).data[0];
    check(
      profile && profile.id === details.user_id,
      "Профиль Twitch не совпадает",
      403,
    );
    return await db.transaction(async (tx) => {
      const current = await identity(tx, session);
      check(
        pending.session_digest
          ? session && pending.session_digest === hash(session) && current
          : !current,
        "Изменилась сессия входа",
        403,
      );
      await tx.rows("SELECT 1 FROM pg_advisory_xact_lock(hashtext($1))", [
        "twitch:" + profile.id,
      ]);
      const [linked] = await tx.rows<{ account_id: string }>(
        "SELECT account_id FROM twitch_identity WHERE twitch_id=$1 FOR UPDATE",
        [profile.id],
      );
      if (pending.delete_account) {
        check(
          current &&
            current.email === null &&
            linked?.account_id === current.id,
          "Аккаунт Twitch не совпадает",
          403,
        );
        await tx.rows("DELETE FROM account WHERE id=$1", [current.id]);
        return { next: "/auth/register", token: undefined, removed: true };
      }
      check(
        !current || !linked || current.id === linked.account_id,
        "Профиль связан с другим аккаунтом",
        409,
      );
      if (current?.email && !linked) {
        const verified = await tx.rows(
          "SELECT 1 FROM account WHERE id=$1 AND email_verified_at IS NOT NULL FOR UPDATE",
          [current.id],
        );
        check(verified.length, "unverified", 403);
      }
      let accountId = linked?.account_id || current?.id;
      if (!accountId) {
        accountId = randomUUID();
        await tx.rows("INSERT INTO account(id,name,avatar) VALUES($1,$2,$3)", [
          accountId,
          profile.display_name,
          profile.profile_image_url.startsWith("https://")
            ? profile.profile_image_url
            : "",
        ]);
        await attributeSignup(tx, accountId, referral);
        await attributeCampaign(tx, accountId, attribution);
        await acquireFromActivity(tx, accountId, pending.return_path);
      }
      // Never replace an existing provider identity by logging in as a different Twitch user.
      const saved = await tx.rows(
        "INSERT INTO twitch_identity(account_id,twitch_id,display_name,created_at,login,avatar) VALUES($1,$2,$3,$4::timestamptz,$5,$6) ON CONFLICT(account_id) DO UPDATE SET display_name=excluded.display_name,login=excluded.login,avatar=excluded.avatar WHERE twitch_identity.twitch_id=excluded.twitch_id RETURNING account_id",
        [
          accountId,
          profile.id,
          profile.display_name,
          profile.created_at,
          details.login ?? null,
          profile.profile_image_url.startsWith("https://")
            ? profile.profile_image_url
            : null,
        ],
      );
      check(saved.length, "У аккаунта уже есть другая привязка Twitch", 409);
      await tx.rows(
        `INSERT INTO live_manual_receipt(id,account_id,title,community,created)
         SELECT r.id,$1,coalesce(nullif(s.settings->>'rewardLabel',''),s.title),w.name,d.delivered
         FROM live_entry e JOIN live_result r ON r.entry_id=e.id JOIN live_delivery d ON d.result_id=r.id
         JOIN live_session s ON s.id=r.session_id JOIN workspace w ON w.id=s.workspace_id
         WHERE e.identity_key='twitch:'||$2 AND d.manual AND d.delivered IS NOT NULL
         ON CONFLICT(id) DO NOTHING`,
        [accountId, profile.id],
      );
      if(!linked&&current)await queueSecurityMail(tx,accountId,"link",lang);
      if (!linked)
        await authEvent(
          tx,
          "identity.linked",
          "twitch",
          accountId,
          pending.return_path,
        );
      await authEvent(
        tx,
        "auth.completed",
        "twitch",
        accountId,
        pending.return_path,
      );
      return {
        next:
          !linked && !current && pending.return_path === "/auth/continue"
            ? "/auth/welcome"
            : pending.return_path,
        ...(await issueSession(tx, accountId)),
        removed: false,
      };
    });
  } catch (e) {
    await authEvent(db, "auth.failed", "twitch", null, pending.return_path);
    return failed(
      e instanceof ServiceError && e.status === 409
        ? "conflict"
        : e instanceof ServiceError && e.message === "unverified"
          ? "unverified"
          : "failed",
    );
  }
}
