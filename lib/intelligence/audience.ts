import { dailyInflux } from "./anomaly";
import { requireAdvancedReports } from "../business/core";
import type { Connection } from "../server/database";
import { check, identity } from "../server/model";

const day = 86_400_000;
export type AudienceQuery = { days?: string; from?: string; to?: string };
function utcDate(value: string) {
  const ms = Date.parse(value + "T00:00:00Z");
  check(
    Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === value,
    "Invalid UTC date",
  );
  return ms;
}
export function audienceWindow(query: AudienceQuery, now = new Date()) {
  let end = +now;
  let start: number;
  if (query.from || query.to) {
    check(query.from && query.to, "Both dates are required");
    start = utcDate(query.from);
    const last = utcDate(query.to);
    check(
      last >= start && last <= end && last - start < 366 * day,
      "Invalid date range",
    );
    end = Math.min(end, last + day);
  } else {
    const days = Number(query.days ?? 30);
    check([7, 30, 90].includes(days), "Invalid period");
    start = end - days * day;
  }
  return {
    start: new Date(start),
    end: new Date(end),
    previous: new Date(start - (end - start)),
  };
}

interface Counts {
  participants: number;
  newcomers: number;
  returning: number;
  previous: number;
  retained: number;
  engaged: number;
  occasional: number;
  observations: number;
  activities: number;
  active_days: number[];
  last_day: number;
  formats: Record<string, number>;
}

export async function audienceOverview(
  db: Connection,
  token: string | undefined,
  query: AudienceQuery,
  now = new Date(),
) {
  const user = await identity(db, token);
  check(user, "Войдите в аккаунт", 401);
  const scope = user.workspaceId;
  check(scope, "Недостаточно прав", 403);
  await requireAdvancedReports(db, user.id, scope);
  const window = audienceWindow(query, now);
  const lastCompleteEnd = new Date(Math.floor(+window.end / day) * day);
  const [counts] = await db.rows<Counts>(
    `
    WITH history AS (
      SELECT viewer, kind, activity_id, min(created) AS at
      FROM business_confirmed WHERE workspace_id=$1 AND created < $3
      GROUP BY viewer,kind,activity_id
    ), people AS (
      SELECT viewer, min(at) AS first_seen, count(*) FILTER (WHERE at >= $2) AS n,
        bool_or(at >= $4 AND at < $2) AS previous
      FROM history GROUP BY viewer
    ), current_entries AS (
      SELECT * FROM history WHERE at >= $2
    ), daily AS (
      SELECT (at AT TIME ZONE 'UTC')::date AS date, count(DISTINCT viewer)::int AS participants
      FROM history WHERE at >= $5::timestamptz - interval '696 hours' AND at < $5
      GROUP BY 1
    )
    SELECT coalesce((SELECT array_agg(participants) FROM daily WHERE date < ($5::timestamptz AT TIME ZONE 'UTC')::date - 1),ARRAY[]::int[]) AS active_days,
      coalesce((SELECT participants FROM daily WHERE date = ($5::timestamptz AT TIME ZONE 'UTC')::date - 1),0) AS last_day,
      count(*) FILTER (WHERE n>0)::int AS participants,
      count(*) FILTER (WHERE first_seen >= $2)::int AS newcomers,
      count(*) FILTER (WHERE n>0 AND first_seen < $2)::int AS returning,
      count(*) FILTER (WHERE previous)::int AS previous,
      count(*) FILTER (WHERE previous AND n>0)::int AS retained,
      count(*) FILTER (WHERE n>=3)::int AS engaged,
      count(*) FILTER (WHERE n=1)::int AS occasional,
      (SELECT count(*)::int FROM current_entries) AS observations,
      (SELECT count(DISTINCT (kind,activity_id))::int FROM current_entries) AS activities,
      (SELECT coalesce(jsonb_object_agg(kind,n),'{}') FROM
        (SELECT kind,count(*) AS n FROM current_entries GROUP BY kind) formats) AS formats
    FROM people`,
    [scope, window.start, window.end, window.previous, lastCompleteEnd],
  );
  return {
    anomaly: {
      ...dailyInflux(counts.last_day, counts.active_days),
      end: lastCompleteEnd,
      version: "daily-influx/v1",
    },
    ...counts,
    window,
    source: "business_confirmed",
    version: "audience/v1",
    updated: now,
    availability: counts.observations ? "available" : "insufficient_data",
    frequency: counts.participants
      ? counts.observations / counts.participants
      : null,
    retention: counts.previous ? counts.retained / counts.previous : null,
    growth: counts.previous
      ? (counts.participants - counts.previous) / counts.previous
      : null,
  };
}
