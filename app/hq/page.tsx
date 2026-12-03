import { Select } from "@/components/Select";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { database } from "@/lib/server/database";
import { ServiceError } from "@/lib/server/model";
import {
  hqSection,
  retention,
  funnels,
  intervalRetention,
} from "@/lib/business/hq";
import { requestLanguage } from "@/lib/i18n/request";
import { businessLabel } from "@/lib/business/copy";
import { staffAction } from "@/lib/business/actions";
export default async function HQ({
  searchParams,
}: {
  searchParams: Promise<{
    section?: string;
    q?: string;
    role?: string;
    status?: string;
  }>;
}) {
  const params = await searchParams,
    db = await database(),
    lang = await requestLanguage(),
    t = (k: string) => businessLabel(lang, k);
  const token = (await cookies()).get("bs_session")?.value;
  const data = await hqSection(
    db,
    token,
    params.section || "",
    params.q,
    params,
  ).catch((e) => {
    if (e instanceof ServiceError) notFound();
    throw e;
  });
  const { section } = data;
  function table(rows: Record<string, unknown>[]) {
    if (!rows.length) return <p>{t("empty")}</p>;
    return (
      <div className="business-scroll">
        <table>
          <thead>
            <tr>
              {Object.keys(rows[0]).map((k) => (
                <th key={k}>{t(k)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={i}>
                {Object.entries(row).map(([k, v]) => (
                  <td key={k}>
                    {v == null
                      ? "—"
                      : v instanceof Date
                        ? v.toLocaleDateString(lang, { timeZone: "UTC" })
                        : typeof v === "number"
                          ? v.toLocaleString(lang)
                          : [
                                "metric",
                                "role",
                                "status",
                                "job",
                                "source",
                                "priority",
                              ].includes(k)
                            ? t(String(v))
                            : String(v)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  async function RetentionGroup({
    group,
    title,
  }: {
    group: "creator" | "viewer";
    title: string;
  }) {
    return (
      <>
        <h3>{title}</h3>
        {table(await intervalRetention(db, group))}
      </>
    );
  }
  const navigation = (
    <nav>
      {data.access.sections.map((s) => (
        <a
          aria-current={s === section ? "page" : undefined}
          key={s}
          href={"/hq?section=" + s}
        >
          {t(s)}
        </a>
      ))}
    </nav>
  );
  return (
    <main className="business-page hq-operations">
      <header>
        <a href="/creator/overview">Backstage</a>
        <h1>Backstage HQ</h1>
      </header>
      {navigation}
      <details className="hq-mobile-sections">
        <summary>{t(section)}</summary>
        {navigation}
      </details>
      <section>
        <h2>{t(section)}</h2>
        {section==="health"&&<a href="/hq/email">Email Studio ↗</a>}
        {section === "users" && (
          <form>
            <input type="hidden" name="section" value="users" />
            <input name="q" aria-label={t("search")} defaultValue={params.q} />
            <Select
              name="role"
              aria-label={t("role")}
              defaultValue={params.role || ""}
            >
              {["", "creator", "manager", "moderator", "viewer"].map((x) => (
                <option key={x} value={x}>
                  {t(x || "allRoles")}
                </option>
              ))}
            </Select>
            <Select
              name="status"
              aria-label={t("status")}
              defaultValue={params.status || ""}
            >
              {["", "active", "restricted"].map((x) => (
                <option key={x} value={x}>
                  {t(x || "allStatuses")}
                </option>
              ))}
            </Select>
            <button>{t("search")}</button>
          </form>
        )}
        {section === "overview" ? (
          <div className="hq-register">
            {[
              [
                "users",
                [
                  "accounts",
                  "workspaces",
                  "activated_creators",
                  "activated_viewers",
                ],
              ],
              ["analytics", ["dau", "wau", "mau"]],
              [
                "Участия",
                [
                  "weekly_interactions",
                  "weekly_pairs",
                  "cross_creator_percent",
                ],
              ],
            ].map(([label, keys]) => (
              <section key={String(label)}>
                <h3>{t(String(label))}</h3>
                <dl>
                  {data.rows
                    .filter((row) => keys.includes(String(row.metric)))
                    .map((row) => (
                      <div key={String(row.metric)}>
                        <dt>{t(String(row.metric))}</dt>
                        <dd>
                          {typeof row.value === "number"
                            ? row.value.toLocaleString(lang)
                            : "—"}
                        </dd>
                      </div>
                    ))}
                </dl>
              </section>
            ))}
          </div>
        ) : (
          table(data.rows)
        )}
      </section>
      {section === "growth" && (
        <section>
          <h2>{t("sources")}</h2>
          {table(
            await db.rows(
              "SELECT coalesce(t.first_touch->>'source',CASE WHEN r.account_id IS NOT NULL THEN 'referral' END,q.source,'organic_unknown') AS source,count(*)::int AS accounts FROM account a LEFT JOIN acquisition_touch t ON t.account_id=a.id LEFT JOIN referral_signup r ON r.account_id=a.id LEFT JOIN acquisition q ON q.account_id=a.id GROUP BY 1 ORDER BY 2 DESC LIMIT 100",
            ),
          )}
        </section>
      )}
      {section === "analytics" && (
        <section>
          <h2>{t("funnel")}</h2>
          {table(await funnels(db))}
          <h2>{t("cohort")}</h2>
          {table(await retention(db))}
          {(["creator", "viewer"] as const).map((group) => (
            <RetentionGroup
              key={group}
              group={group}
              title={t(
                group === "creator" ? "creatorRetention" : "viewerRetention",
              )}
            />
          ))}
        </section>
      )}
      {["trust", "support"].includes(section) &&
        data.rows.map((row) => (
          <details key={String(row.id)}>
            <summary>{String(row.id)}</summary>
            {/* Only staff granted this queue can read its notes. */}
            <TicketNotes id={String(row.id)} internal={t("internal")} />
            <form action={staffAction}>
              <input type="hidden" name="op" value="reply" />
              <input type="hidden" name="target" value={String(row.id)} />
              <label>
                {t("body")}
                <textarea name="body" required maxLength={2000} />
              </label>
              <label>
                {t("status")}
                <Select name="status" defaultValue={String(row.status)}>
                  {["open", "in_progress", "waiting", "resolved", "closed"].map(
                    (s) => (
                      <option key={s} value={s}>
                        {t(s)}
                      </option>
                    ),
                  )}
                </Select>
              </label>
              <label>
                {t("priority")}
                <Select name="priority" defaultValue={String(row.priority)}>
                  {["low", "normal", "high"].map((x) => (
                    <option key={x} value={x}>
                      {t(x)}
                    </option>
                  ))}
                </Select>
              </label>
              <label>
                <input type="checkbox" name="internal" />
                {t("internal")}
              </label>
              <button>{t("send")}</button>
            </form>
          </details>
        ))}
      {section === "health" && (
        <section>
          <h2>{t("workers")}</h2>
          {table(
            await db.rows(
              "SELECT job,status,started,finished FROM worker_run ORDER BY started DESC LIMIT 50",
            ),
          )}
        </section>
      )}
      {section === "flags" &&
        data.rows.map((r) => (
          <form action={staffAction} key={String(r.key)}>
            <input type="hidden" name="op" value="flag" />
            <input type="hidden" name="target" value={String(r.key)} />
            <label>
              <input
                type="checkbox"
                name="enabled"
                defaultChecked={!!r.enabled}
              />
              {t("enabled")}
            </label>
            <label>
              {t("rollout")}
              <input
                type="number"
                min={0}
                max={100}
                name="rollout"
                defaultValue={Number(r.rollout)}
                required
              />
            </label>
            <button>{t("save")}</button>
          </form>
        ))}
      {section === "users" && (
        <form action={staffAction}>
          <label>
            ID
            <input name="target" required />
          </label>
          <button name="op" value="restrict">
            {t("restrict")}
          </button>
          <button name="op" value="restore">
            {t("restore")}
          </button>
        </form>
      )}
      {section === "staff" && (
        <form action={staffAction}>
          <input type="hidden" name="op" value="staff" />
          <label>
            ID
            <input name="target" required />
          </label>
          <label>
            {t("role")}
            <Select name="role">
              {[
                "administrator",
                "support",
                "trust",
                "analyst",
                "finance",
                "growth",
                "remove",
              ].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </Select>
          </label>
          <button>{t("save")}</button>
        </form>
      )}
    </main>
  );
}
async function TicketNotes({ id, internal }: { id: string; internal: string }) {
  const rows = await (
    await database()
  ).rows<{ body: string; internal: boolean }>(
    "SELECT body,internal FROM support_reply WHERE ticket_id=$1::uuid ORDER BY id",
    [id],
  );
  return (
    <ul>
      {rows.map((r, i) => (
        <li key={i}>
          {r.internal && <strong>{internal} · </strong>}
          {r.body}
        </li>
      ))}
    </ul>
  );
}
