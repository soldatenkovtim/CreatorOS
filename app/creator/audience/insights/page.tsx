import { formatExperiment } from "@/lib/intelligence/assistant";
import { message } from "@/lib/i18n/messages";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { database } from "@/lib/server/database";
import { ServiceError } from "@/lib/server/model";
import { requestLanguage } from "@/lib/i18n/request";
import {
  audienceOverview,
  type AudienceQuery,
} from "@/lib/intelligence/audience";
import { audienceLabel, type AudienceLabel } from "@/lib/intelligence/copy";
import "./style.css";

export default async function Insights({
  searchParams,
}: {
  searchParams: Promise<AudienceQuery>;
}) {
  const language = await requestLanguage();
  const t = (key: AudienceLabel) => audienceLabel(language, key);
  const query = await searchParams;
  const token = (await cookies()).get("bs_session")?.value;
  let report;
  try {
    report = await audienceOverview(await database(), token, query);
  } catch (error) {
    if (!(error instanceof ServiceError)) throw error;
    if (error.status === 401)
      redirect("/auth/login?next=/creator/audience/insights");
    if (error.status === 403) {
      if (error.message === "Недостаточно прав") notFound();
      return (
        <main className="business-page">
          <h1>{t("title")}</h1>
          <p>{message(language, error.message)}</p>
          <a href="/account/center#billing">
            Backstage · {message(language, "Тариф")}
          </a>
        </main>
      );
    }
    return (
      <main className="business-page">
        <h1>{t("title")}</h1>
        <p>{t("invalid")}</p>
        <a href="?days=30">30 {t("days")}</a>
      </main>
    );
  }
  const experiment = formatExperiment(report);
  const number = new Intl.NumberFormat(language, { maximumFractionDigits: 2 });
  const percent = new Intl.NumberFormat(language, {
    style: "percent",
    maximumFractionDigits: 1,
  });
  const date = new Intl.DateTimeFormat(language, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  });
  const grid = (
    keys: readonly (
      | "participants"
      | "observations"
      | "activities"
      | "frequency"
      | "newcomers"
      | "returning"
      | "engaged"
      | "occasional"
      | "growth"
      | "retention"
    )[],
  ) => (
    <dl className="audience-grid">
      {keys.map((key) => {
        const value = report[key];
        return (
          <div key={key}>
            <dt>{t(key)}</dt>
            <dd>
              {value === null
                ? t("empty")
                : (key === "growth" || key === "retention"
                    ? percent
                    : number
                  ).format(value)}
            </dd>
          </div>
        );
      })}
    </dl>
  );
  return (
    <main className="business-page audience-insights">
      <header>
        <a href="/creator/audience">← {t("back")}</a>
        <h1>{t("title")}</h1>
        <p>{t("scope")}</p>
      </header>
      <div className="report-period"><nav>
        {[7, 30, 90].map((days) => (
          <a
            key={days}
            aria-current={
              !query.from && Number(query.days ?? 30) === days
                ? "page"
                : undefined
            }
            href={`?days=${days}`}
          >
            {days} {t("days")}
          </a>
        ))}
      </nav>
      <details open={query.from || query.to ? true:undefined}><summary>{t("customRange")}</summary><form>
        <label>
          {t("from")}{" "}
          <input type="date" name="from" required defaultValue={query.from} />
        </label>
        <label>
          {t("to")}{" "}
          <input
            type="date"
            name="to"
            required
            defaultValue={query.to}
            max={report.updated.toISOString().slice(0, 10)}
          />
        </label>
        <button>{t("apply")}</button>
      </form></details></div>
      <section>
        <h2>
          {date.format(report.window.start)} — {date.format(report.window.end)}{" "}
          UTC
        </h2>
        <p>{t("method")}</p>
        {report.availability === "insufficient_data" && (
          <p role="status">{t("empty")}</p>
        )}
        {grid(["participants", "observations", "activities", "frequency"])}
      </section>
      <section>
        <h2>{t("segments")}</h2>
        <table className="audience-segments">
          <thead>
            <tr>
              <th scope="col">{t("segments")}</th>
              <th scope="col">{t("participants")}</th>
            </tr>
          </thead>
          <tbody>
            {(["newcomers", "returning", "engaged", "occasional"] as const).map(
              (key) => (
                <tr key={key}>
                  <th scope="row">{t(key)}</th>
                  <td>{number.format(report[key])}</td>
                </tr>
              ),
            )}
          </tbody>
        </table>
      </section>
      <section>
        <h2>{t("compare")}</h2>
        {grid(["growth", "retention"])}
        <p>
          {date.format(report.window.previous)} —{" "}
          {date.format(report.window.start)} UTC · {t("participants")}:{" "}
          {number.format(report.previous)}
        </p>
      </section>
      <section>
        <h2>{t("formats")}</h2>
        {Object.keys(report.formats).length ? (
          <dl className="audience-distribution">
            {(["poll", "queue", "campaign", "giveaway"] as const)
              .filter((k) => report.formats[k])
              .map((k) => (
                <div key={k}>
                  <dt>{t(k)}</dt>
                  <dd>
                    <meter
                      aria-label={t(k)}
                      min={0}
                      max={report.observations}
                      value={report.formats[k]}
                    />
                    {number.format(report.formats[k])}
                  </dd>
                </div>
              ))}
          </dl>
        ) : (
          <p>{t("empty")}</p>
        )}
      </section>
      <section>
        <h2>{t("anomaly")}</h2>
        <p>
          {new Date(+report.anomaly.end - 86400000).toISOString().slice(0, 10)}{" "}
          · {t("participants")}: {number.format(report.anomaly.observed)}
        </p>
        <p>
          {t("baseline")} ({number.format(report.anomaly.sample)} {t("days")}):{" "}
          {report.anomaly.baseline === null
            ? "—"
            : number.format(report.anomaly.baseline)}
        </p>
        <strong>
          {t(
            report.anomaly.status === "insufficient_data"
              ? "empty"
              : report.anomaly.status,
          )}
        </strong>
      </section>
      {experiment && (
        <section id="growth-assistant">
          <h2>Growth Assistant</h2>
          <h3>{t("experiment")}</h3>
          <p>{t("reason")}</p>
          <p>
            {date.format(experiment.window.start)} —{" "}
            {date.format(experiment.window.end)} UTC
          </p>
          <p>
            {t("formats")}: {t(experiment.observedFormat as AudienceLabel)} ·{" "}
            {t("activities")}: {number.format(experiment.activities)} ·{" "}
            {t("participants")}: {number.format(experiment.participants)}
          </p>
          <p>
            {experiment.source} · {experiment.version}
          </p>
          <a href={experiment.action}>{t("openConsole")} →</a>
        </section>
      )}
      <footer>
        Backstage · {report.source} · {report.version} ·{" "}
        {date.format(report.updated)} UTC
      </footer>
    </main>
  );
}
