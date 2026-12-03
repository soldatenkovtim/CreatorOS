import {PushSettings} from "@/app/mobile/PushSettings";
import {pushConfig} from "@/lib/notifications/push";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { requestLanguage } from "@/lib/i18n/request";
import { businessLabel } from "@/lib/business/copy";
import { database } from "@/lib/server/database";
import { identity } from "@/lib/server/model";
import { authText, type AuthKey } from "@/lib/auth/text";
import { mailReady } from "@/lib/auth/mail";
import { viewerOAuthAvailable } from "@/lib/integrations/twitch-viewer";
import { IdentityForm, Password } from "../../auth/[step]/Controls";
import "../../auth/[step]/identity.css";
export default async function Security({
  searchParams,
}: {
  searchParams: Promise<{ twitch?: string }>;
}) {
  const db = await database(),
    lang = await requestLanguage(),
    t = authText(lang),
    u = await identity(db, (await cookies()).get("bs_session")?.value);
  if (!u) redirect("/auth/login?next=/account/security");
  const [data] = await db.rows<{
    verified: boolean;
    display_name: string | null;
    avatar: string | null;
    login: string | null;
    sessions: number;
  }>(
    "SELECT a.email_verified_at IS NOT NULL AS verified,i.display_name,i.avatar,i.login,(SELECT count(*)::int FROM session_record WHERE account_id=a.id AND expires>now()) AS sessions FROM account a LEFT JOIN twitch_identity i ON i.account_id=a.id WHERE a.id=$1",
    [u.id],
  );
  const channelAccess =
    u.workspaceId && ["creator", "manager"].includes(u.role);
  const [channel] = channelAccess
    ? await db.rows<{ scopes: string[]; profile_login: string | null }>(
        "SELECT scopes,profile_login FROM integration WHERE provider='twitch' AND workspace_id=$1",
        [u.workspaceId],
      )
    : [];
  const status = (await searchParams).twitch;
  return (
    <main className="id-security">
      <a href="/account/center">← {businessLabel(lang, "accountCenter")}</a>
      <h1>{t("security")}</h1>
      {status && (
        <p role="status">
          {t(
            ["conflict", "unverified", "cancelled"].includes(status)
              ? (status as AuthKey)
              : "failed",
          )}
        </p>
      )}
      <section>
        <h2>{t("email")}</h2>
        {u.email ? (
          <>
            <p>
              {u.email} · {t(data.verified ? "verified" : "unverified")}
            </p>
            {!data.verified &&
              (mailReady() ? (
                <IdentityForm lang={lang} action="resend" label="verify" />
              ) : (
                <p>{t("mailOff")}</p>
              ))}
            <details>
              <summary>{t("change")}</summary>
              <IdentityForm lang={lang} action="change" label="change">
                <Password lang={lang} />
                <Password lang={lang} fresh />
              </IdentityForm>
            </details>
          </>
        ) : mailReady() ? (
          <IdentityForm lang={lang} action="addEmail" label="add">
            <label>
              {t("email")}
              <input type="email" name="email" autoComplete="email" required />
            </label>
          </IdentityForm>
        ) : (
          <p>{t("mailOff")}</p>
        )}
      </section>
      <section>
        <h2>Twitch</h2>
        {data.display_name ? (
          <>
            {data.avatar && (
              <img src={data.avatar} alt="" width="42" height="42" />
            )}
            <strong>
              {data.display_name} {data.login && "· @" + data.login}
            </strong>
            <p>{t("scope")}</p>
            {u.email && data.verified ? (
              <details>
                <summary>{t("unlink")}</summary>
                <IdentityForm
                  lang={lang}
                  action="unlink"
                  label="unlink"
                  next="/account/security"
                >
                  <Password lang={lang} />
                </IdentityForm>
              </details>
            ) : (
              <p>{t("unlinkHint")}</p>
            )}
          </>
        ) : viewerOAuthAvailable() && (!u.email || data.verified) ? (
          <a href="/api/twitch/viewer?next=/account/security">{t("link")} ↗</a>
        ) : (
          <p>{t(viewerOAuthAvailable() ? "unverified" : "unavailable")}</p>
        )}
      </section>
      {channelAccess && (
        <section>
          <h2>{t("channel")}</h2>
          {channel && (
            <p>
              {channel.profile_login && "@" + channel.profile_login}{" "}
              {channel.scopes.length ? channel.scopes.join(" · ") : t("scope")}
            </p>
          )}
          <a href="/creator/integrations">{t("reviewChannel")} ↗</a>
        </section>
      )}
      <section>
        <h2>
          {t("sessions")} · {data.sessions}
        </h2>
        {data.sessions > 1 && (
          <IdentityForm
            lang={lang}
            action="revoke"
            label="revoke"
            next="/account/security"
          />
        )}
      </section>
      <PushSettings publicKey={pushConfig()?.publicKey??null}/>
      <a href="/account/center#privacy">{t("privacy")}</a>
    </main>
  );
}
