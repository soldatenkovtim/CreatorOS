import { authText } from "@/lib/auth/text";
import { Select } from "@/components/Select";
import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { database } from "@/lib/server/database";
import { identity, ServiceError } from "@/lib/server/model";
import { requestLanguage } from "@/lib/i18n/request";
import { businessLabel } from "@/lib/business/copy";
import { advancedReport, planFor, sandboxBilling } from "@/lib/business/core";
import { accountAction } from "@/lib/business/actions";
export default async function Center() {
  const db = await database(),
    u = await identity(db, (await cookies()).get("bs_session")?.value);
  if (!u) redirect("/auth/login?next=/account/center");
  const lang = await requestLanguage(),
    t = (k: string) => businessLabel(lang, k);
  const [link] = await db.rows<{ code: string; visits: number }>(
    "SELECT code,visits FROM referral_link WHERE owner_id=$1",
    [u.id],
  );
  const [ref] = await db.rows<{ n: number }>(
    "SELECT count(*)::int AS n FROM referral_signup WHERE inviter_id=$1",
    [u.id],
  );
  const [choice] = await db.rows<{ allowed: boolean }>(
    "SELECT allowed FROM consent_choice WHERE account_id=$1 AND purpose='product_research' ORDER BY id DESC LIMIT 1",
    [u.id],
  );
  const [progress] = await db.rows<{
    launched: boolean;
    activated: boolean;
    participated: boolean;
  }>(
    `SELECT EXISTS(SELECT 1 FROM activity_catalog WHERE workspace_id=$1 AND status IN ('open','closed','completed','resolving','paused')) AS launched,
 EXISTS(SELECT 1 FROM business_confirmed WHERE creator=$2) AS activated,EXISTS(SELECT 1 FROM business_confirmed WHERE viewer=$2) AS participated`,
    [u.workspaceId, u.id],
  );
  const tickets = await db.rows<{ id: string; body: string; status: string }>(
    "SELECT id,body,status FROM support_ticket WHERE account_id=$1 ORDER BY created DESC LIMIT 50",
    [u.id],
  );
  const replies = await db.rows<{ ticket_id: string; body: string }>(
    "SELECT ticket_id,r.body FROM support_reply r JOIN support_ticket t ON t.id=r.ticket_id WHERE t.account_id=$1 AND NOT internal ORDER BY r.id",
    [u.id],
  );
  const owner =
    u.workspaceId &&
    !!(
      await db.rows("SELECT 1 FROM workspace WHERE id=$1 AND owner_id=$2", [
        u.workspaceId,
        u.id,
      ])
    ).length;
  const plan = owner ? await planFor(db, u.workspaceId!) : null;
  const [billing] = owner
    ? await db.rows<{ expires: Date; cancelled: boolean }>(
        "SELECT expires,cancelled FROM sandbox_subscription WHERE workspace_id=$1 AND expires>now() AND $2::boolean",
        [u.workspaceId, sandboxBilling()],
      )
    : [];
  const [usage] = owner
    ? await db.rows<{ used: number; cap: number | null }>(
        "SELECT monthly_activity_limit AS cap,(SELECT count(*)::int FROM product_event WHERE workspace_id=$1 AND name='activity.created' AND created >= (date_trunc('month',now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC')) AS used FROM business_plan WHERE code=$2",
        [u.workspaceId, plan!.code],
      )
    : [];
  const [integration] = await db.rows(
    "SELECT 1 FROM integration WHERE workspace_id=$1 AND provider='twitch'",
    [u.workspaceId],
  );
  const invoices =
    owner && sandboxBilling()
      ? await db.rows<{
          monthly_cents: number;
          currency: string;
          period_start: Date;
          period_end: Date;
        }>(
          "SELECT i.monthly_cents,i.currency,i.period_start,i.period_end FROM sandbox_invoice i JOIN sandbox_payment_event e ON e.id=i.event_id WHERE e.workspace_id=$1 ORDER BY i.period_start DESC LIMIT 12",
          [u.workspaceId],
        )
      : [];
  const offers =
    owner && sandboxBilling()
      ? await db.rows<{
          code: string;
          currency: string;
          sandbox_monthly_cents: number;
        }>(
          "SELECT code,currency,sandbox_monthly_cents FROM business_plan WHERE sandbox_monthly_cents>0 ORDER BY sandbox_monthly_cents",
        )
      : [];
  const report =
    owner && plan?.advanced_reports
      ? await advancedReport(db, u.id, u.workspaceId!).catch((e) => {
          if (e instanceof ServiceError && e.status === 403) return null;
          throw e;
        })
      : [];
  const steps: [string, boolean, string][] = [
    ["workspaceStep", !!u.workspaceId, "/creator/overview"],
    ["connected", !!integration, "/creator/integrations"],
    ["activityStep", progress.launched, "/creator/live"],
    ["interactionStep", progress.activated, "/creator/activities"],
    ["viewerStep", progress.participated, "/viewer/discover"],
  ];
  return (
    <main className="business-page">
      <header>
        <a href={owner ? "/creator/overview" : "/viewer/home"}>{t("back")}</a>
        <h1>{t("accountCenter")}</h1>
      </header>
      <nav>
        <a href="/account/security">{authText(lang)("security")}</a>
        {[
          "setup",
          ...(owner ? ["billing"] : []),
          "referrals",
          "privacy",
          "support",
        ].map((k) => (
          <a href={"#" + k} key={k}>
            {t(k)}
          </a>
        ))}
      </nav>
      <section id="setup">
        <h2>{t("setup")}</h2>
        <ul>
          {steps.map(([k, done, href]) => (
            <li key={k}>
              <span>{done ? "✓" : "○"}</span> <a href={href}>{t(k)}</a>
            </li>
          ))}
        </ul>
      </section>
      {owner && plan && (
        <section id="billing">
          <h2>{t("billing")}</h2>
          <p>
            {t("plan")} · {plan.code}
          </p>
          {usage && (
            <p>
              {t("usage")} · {usage.used.toLocaleString(lang)} /{" "}
              {usage.cap?.toLocaleString(lang) ?? "∞"}
            </p>
          )}
          {billing && (
            <p>
              {t("until")}{" "}
              {new Date(billing.expires).toLocaleDateString(lang, {
                timeZone: "UTC",
              })}
              {billing.cancelled && " · " + t("cancelled")}
            </p>
          )}
          {!offers.length && <p>{t("billingOff")}</p>}
          {offers.length > 0 && (
            <>
              <h3>{t("finance")}</h3>
              {offers.map((p) => (
                <form action={accountAction} key={p.code}>
                  <input
                    type="hidden"
                    name="op"
                    value={p.code === plan.code ? "cancel" : "subscribe"}
                  />
                  <input type="hidden" name="plan" value={p.code} />
                  <input type="hidden" name="event" value={randomUUID()} />
                  <strong>
                    {p.code} ·{" "}
                    {new Intl.NumberFormat(lang, {
                      style: "currency",
                      currency: p.currency,
                    }).format(p.sandbox_monthly_cents / 100)}{" "}
                    · {t("monthly")}
                  </strong>
                  <button disabled={p.code === plan.code && billing?.cancelled}>
                    {t(p.code === plan.code ? "cancel" : "subscribe")}
                  </button>
                </form>
              ))}
            </>
          )}
          {invoices.length > 0 && (
            <>
              <h3>{t("invoices")}</h3>
              <ul>
                {invoices.map((i, n) => (
                  <li key={n}>
                    {new Date(i.period_start).toLocaleDateString(lang, {
                      timeZone: "UTC",
                    })}{" "}
                    –{" "}
                    {new Date(i.period_end).toLocaleDateString(lang, {
                      timeZone: "UTC",
                    })}{" "}
                    ·{" "}
                    {new Intl.NumberFormat(lang, {
                      style: "currency",
                      currency: i.currency,
                    }).format(i.monthly_cents / 100)}
                  </li>
                ))}
              </ul>
            </>
          )}
          <h3>{t("advanced")}</h3>
          {plan.advanced_reports ? (
            report === null ? (
              <p>{t("unavailable")}</p>
            ) : report.length ? (
              report.map((r) => (
                <p key={r.kind}>
                  {t(r.kind)} · {r.n.toLocaleString(lang)}
                </p>
              ))
            ) : (
              <p>{t("empty")}</p>
            )
          ) : (
            <p>{t("upgrade")}</p>
          )}
        </section>
      )}
      <section id="referrals">
        <h2>{t("referrals")}</h2>
        {link ? (
          <>
            <a href={"/invite/" + link.code}>{"/invite/" + link.code}</a>
            <p>
              {t("visits")} · {link.visits.toLocaleString(lang)} ·{" "}
              {t("accounts")} · {ref.n.toLocaleString(lang)}
            </p>
          </>
        ) : (
          <form action={accountAction}>
            <input type="hidden" name="op" value="referral" />
            <button>{t("createLink")}</button>
          </form>
        )}
      </section>
      <section id="privacy">
        <h2>{t("privacy")}</h2>
        <form action={accountAction}>
          <input type="hidden" name="op" value="forgetCampaign" />
          <button>{t("forgetCampaign")}</button>
        </form>
        <form action={accountAction}>
          <input type="hidden" name="op" value="consent" />
          <label>
            <input
              type="checkbox"
              name="allow"
              defaultChecked={choice?.allowed ?? false}
            />
            {t("allow")}
          </label>
          <button>{t("save")}</button>
        </form>
        <p>
          <a href="/api/account/export" download>
            {t("export")}
          </a>
        </p>
        <a href="/viewer/profile">{t("profile")}</a>
      </section>
      <section id="support">
        <h2>{t("support")}</h2>
        <form action={accountAction}>
          <input type="hidden" name="op" value="ticket" />
          <Select name="topic" aria-label={t("support")}>
            <option value="support">{t("support")}</option>
            <option value="appeal">{t("appeal")}</option>
          </Select>
          <label>
            {t("body")}
            <textarea name="body" required maxLength={2000} />
          </label>
          <button>{t("send")}</button>
        </form>
        {tickets.map((s) => (
          <article key={s.id}>
            <strong>{t(s.status)}</strong>
            <p>{s.body}</p>
            {replies
              .filter((r) => r.ticket_id === s.id)
              .map((r, i) => (
                <p key={i}>{r.body}</p>
              ))}
            <form action={accountAction}>
              <input type="hidden" name="op" value="userReply" />
              <input type="hidden" name="target" value={s.id} />
              <label>
                {t("body")}
                <textarea name="body" required maxLength={2000} />
              </label>
              <button>{t("send")}</button>
            </form>
          </article>
        ))}
      </section>
    </main>
  );
}
