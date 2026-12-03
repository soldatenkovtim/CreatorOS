import { database } from "../server/database";
import { requestLanguage } from "../i18n/request";
import { message } from "../i18n/messages";
import { expText } from "./copy";
export default async function Diagnostics({
  workspace,
}: {
  workspace: string;
}) {
  const db = await database(),
    lang = await requestLanguage(),
    t = expText(lang),
    m = (s: string) => message(lang, s);
  const [channel] = await db.rows<{
    profile_login: string | null;
    validated_at: Date;
    scopes: string[];
    status: string | null;
  }>(
    "SELECT i.profile_login,i.validated_at,i.scopes,c.status FROM integration i LEFT JOIN twitch_chat_subscription c ON c.workspace_id=i.workspace_id WHERE i.workspace_id=$1 AND i.provider='twitch'",
    [workspace],
  );
  const [obs] = await db.rows<{ n: number }>(
    "SELECT count(*)::int AS n FROM overlay_source WHERE workspace_id=$1",
    [workspace],
  );
  return (
    <section className="integration-check">
      <header>
        <h2>{t("diag")}</h2>
        <a href="/creator/integrations">{t("retry")} ↻</a>
      </header>
      <dl>
        <div>
          <dt>Twitch</dt>
          <dd>
            {channel?.profile_login
              ? "@" + channel.profile_login
              : m(channel ? "Подключено" : "Не подключено")}
          </dd>
        </div>
        {channel && (
          <>
            <div>
              <dt>{t("checked")}</dt>
              <dd>
                {new Date(channel.validated_at).toLocaleString(lang, {
                  timeZone: "UTC",
                })}{" "}
                UTC
              </dd>
            </div>
            <div>
              <dt>OAuth scopes</dt>
              <dd>{channel.scopes.join(" · ") || "—"}</dd>
            </div>
          </>
        )}
        <div>
          <dt>EventSub</dt>
          <dd>{channel?.status || m("Не подключено")}</dd>
        </div>
        <div>
          <dt>OBS Browser Sources</dt>
          <dd>
            <a href="/creator/overlays">{obs.n} ↗</a>
          </dd>
        </div>
      </dl>
    </section>
  );
}
