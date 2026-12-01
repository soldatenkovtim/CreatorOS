import type { Connection } from "../server/database";
import { check } from "../server/model";
import { metrics, platformAccess, sandboxBilling } from "./core";
export async function hqSection(
  db: Connection,
  token: string | undefined,
  section: string,
  search = "",
  filters: { role?: string; status?: string } = {},
) {
  const access = await platformAccess(db, token);
  section = section || access.sections[0];
  check(access.sections.includes(section), "Недостаточно прав", 403);
  let rows: Record<string, string | number | Date | null>[] = [];
  switch (section) {
    case "overview":
    case "analytics":
      rows = Object.entries(await metrics(db)).map(([metric, value]) => ({
        metric,
        value,
      }));
      break;
    case "users":
      rows = await db.rows(
        `WITH profiles AS (
          SELECT a.id,a.name,a.created,coalesce(m.role,'viewer') AS role,
          CASE WHEN r.expires>now() THEN 'restricted' ELSE 'active' END AS status,
          coalesce(q.source,CASE WHEN ref.account_id IS NOT NULL THEN 'referral' END,'organic_unknown') AS source,
          (SELECT max(created) FROM business_confirmed WHERE viewer=a.id OR creator=a.id) AS last_interaction,
          (SELECT count(*)::int FROM support_ticket t WHERE t.account_id=a.id AND t.status NOT IN ('closed','resolved')) AS open_tickets
          FROM account a LEFT JOIN account_restriction r ON r.account_id=a.id LEFT JOIN acquisition q ON q.account_id=a.id
          LEFT JOIN referral_signup ref ON ref.account_id=a.id LEFT JOIN LATERAL
          (SELECT role FROM membership WHERE account_id=a.id ORDER BY CASE role WHEN 'creator' THEN 0 WHEN 'manager' THEN 1 ELSE 2 END LIMIT 1) m ON true)
          SELECT * FROM profiles WHERE ($1='' OR id=$1 OR strpos(lower(name),lower($1))>0)
          AND ($2='' OR role=$2) AND ($3='' OR status=$3) ORDER BY created DESC LIMIT 100`,
        [search.slice(0, 100), filters.role || "", filters.status || ""],
      );
      break;
    case "workspaces":
      rows = await db.rows(
        `SELECT w.name,w.slug,a.name AS owner,coalesce(s.plan,'Free') AS plan,
          (SELECT count(*)::int FROM membership m WHERE m.workspace_id=w.id) AS members,
          (SELECT count(*)::int FROM activity_catalog c WHERE c.workspace_id=w.id) AS activities,
          (SELECT min(created) FROM product_event WHERE workspace_id=w.id AND name='workspace.created') AS created,
          (SELECT max(created) FROM business_confirmed WHERE workspace_id=w.id) AS last_interaction
          FROM workspace w JOIN account a ON a.id=w.owner_id LEFT JOIN sandbox_subscription s ON s.workspace_id=w.id AND s.expires>now() AND $1::boolean ORDER BY w.name LIMIT 100`,
        [sandboxBilling()],
      );
      break;
    case "growth":
      rows = await db.rows(
        "SELECT count(*)::int AS referrals,count(*) FILTER(WHERE EXISTS(SELECT 1 FROM business_confirmed i WHERE i.creator=r.account_id))::int AS activated_creators,count(*) FILTER(WHERE EXISTS(SELECT 1 FROM business_confirmed i WHERE i.viewer=r.account_id))::int AS activated_viewers FROM referral_signup r",
      );
      break;
    case "flags":
      rows = await db.rows(
        "SELECT key,rollout,enabled::int AS enabled FROM business_flag ORDER BY key",
      );
      break;
    case "finance":
      rows = await db.rows(
        "SELECT p.code AS plan,s.currency,count(*)::int AS subscriptions,sum(s.monthly_cents)::float8/100 AS sandbox_mrr,sum(s.monthly_cents)::float8*12/100 AS sandbox_arr FROM sandbox_subscription s JOIN business_plan p ON p.code=s.plan WHERE s.expires>now() AND NOT s.cancelled GROUP BY p.code,s.currency ORDER BY p.code",
      );
      break;
    case "support":
    case "trust":
      rows = await db.rows(
        "SELECT id::text,body,status,priority,created,assignee FROM support_ticket WHERE topic=$1 ORDER BY created DESC LIMIT 100",
        [section === "trust" ? "appeal" : "support"],
      );
      break;
    case "staff":
      rows = await db.rows(
        "SELECT account_id AS id,role FROM platform_staff ORDER BY account_id",
      );
      break;
    case "audit":
      rows = await db.rows(
        "SELECT actor,action,target,created FROM platform_audit ORDER BY id DESC LIMIT 100",
      );
      break;
    case "health":
      rows = await db.rows(
        "SELECT state AS status,count(*)::int AS value FROM twitch_announcement GROUP BY state ORDER BY state",
      );
      break;
  }
  return { access, section, rows };
}
export async function retention(db: Connection) {
  return db.rows<{
    cohort: Date;
    size: number;
    d1: number | null;
    d7: number | null;
    d30: number | null;
  }>(`
 WITH days AS (SELECT DISTINCT viewer,(created AT TIME ZONE 'UTC')::date AS day FROM business_confirmed),
 first_day AS (SELECT viewer,min(day) AS cohort FROM days GROUP BY viewer),
 counts AS (SELECT f.cohort,f.viewer,
 bool_or(d.day=f.cohort+1) AS d1,bool_or(d.day=f.cohort+7) AS d7,bool_or(d.day=f.cohort+30) AS d30
 FROM first_day f JOIN days d USING(viewer) GROUP BY f.cohort,f.viewer)
 SELECT cohort,count(*)::int AS size,
 CASE WHEN cohort+1 < (now() AT TIME ZONE 'UTC')::date THEN count(*) FILTER(WHERE d1)::int END AS d1,
 CASE WHEN cohort+7 < (now() AT TIME ZONE 'UTC')::date THEN count(*) FILTER(WHERE d7)::int END AS d7,
 CASE WHEN cohort+30 < (now() AT TIME ZONE 'UTC')::date THEN count(*) FILTER(WHERE d30)::int END AS d30
 FROM counts GROUP BY cohort ORDER BY cohort DESC LIMIT 90`);
}
export async function funnels(db: Connection) {
  return db.rows<{ metric: string; value: number }>(`
 WITH registrations AS (SELECT id,created FROM account),
 studios AS (SELECT w.id,w.owner_id,e.created FROM workspace w JOIN registrations a ON a.id=w.owner_id
 JOIN product_event e ON e.name='workspace.created' AND e.workspace_id=w.id AND e.created>=a.created),
 launches AS (SELECT s.owner_id,e.activity_id,e.created FROM studios s JOIN product_event e ON e.workspace_id=s.id AND e.name='activity.created' AND e.created>=s.created),
 confirmed AS (SELECT DISTINCT l.owner_id FROM launches l JOIN business_confirmed i ON i.activity_id=l.activity_id AND i.created>=l.created)
 SELECT 'accounts' AS metric,count(*)::int AS value FROM registrations UNION ALL
 SELECT 'workspaceStep',count(DISTINCT owner_id)::int FROM studios UNION ALL
 SELECT 'activityCreated',count(DISTINCT owner_id)::int FROM launches UNION ALL
 SELECT 'interactionStep',count(*)::int FROM confirmed`);
}
export async function intervalRetention(
  db: Connection,
  group: "creator" | "viewer",
) {
  return db.rows<Record<string, Date | number | string | null>>(
    `
 WITH first_use AS (SELECT ${group} AS person,min(created) AS first_at FROM business_confirmed GROUP BY ${group}),
 activity AS (SELECT viewer AS person,created FROM business_confirmed WHERE $1='viewer'
 UNION ALL SELECT actor,created FROM product_event WHERE $1='creator' AND name='activity.created'),
 periods(label,start_at,end_at) AS (VALUES ('D1',interval '1 day',interval '2 days'),('D7',interval '7 days',interval '8 days'),
 ('D30',interval '30 days',interval '31 days'),('W1',interval '1 week',interval '2 weeks'),('W4',interval '4 weeks',interval '5 weeks'),
 ('M1',interval '1 month',interval '2 months'),('M3',interval '3 months',interval '4 months')),
 observed AS (SELECT f.person,date_trunc('month',f.first_at AT TIME ZONE 'UTC') AS cohort,p.label,p.start_at,
 now()>=f.first_at+p.end_at AS mature,EXISTS(SELECT 1 FROM activity a WHERE a.person=f.person AND a.created>=f.first_at+p.start_at AND a.created<f.first_at+p.end_at) AS returned FROM first_use f CROSS JOIN periods p)
 SELECT cohort,label AS period,count(*)::int AS size,count(*) FILTER(WHERE mature)::int AS observed,
 CASE WHEN bool_or(mature) THEN count(*) FILTER(WHERE mature AND returned)::int END AS returned,
 round(100.0*count(*) FILTER(WHERE mature AND returned)/nullif(count(*) FILTER(WHERE mature),0),1)::float8 AS percent
 FROM observed GROUP BY cohort,label,start_at ORDER BY cohort DESC,start_at LIMIT 84`,
    [group],
  );
}
