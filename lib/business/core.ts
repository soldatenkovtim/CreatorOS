import { readTouches, attributionWindow } from "./attribution";
import { z } from "zod";
import type { Connection } from "../server/database";
import { identity, check } from "../server/model";

import { permissions, sectionPermissions } from "./permissions";
export async function platformAccess(db: Connection, token?: string) {
  const user = await identity(db, token);
  check(user, "Войдите в аккаунт", 401);
  const [staff] = await db.rows<{ role: string }>(
    "SELECT role FROM platform_staff WHERE account_id=$1",
    [user.id],
  );
  check(staff, "Недостаточно прав", 403);
  const allowed = permissions[staff.role] ?? [];
  return {
    id: user.id,
    permissions: allowed,
    sections: Object.entries(sectionPermissions)
      .filter(([, permission]) => allowed.includes(permission))
      .map(([key]) => key),
  };
}
export async function attributeSignup(
  db: Connection,
  account: string,
  code?: string,
) {
  if (!z.uuid().safeParse(code).success) return;
  await db.rows(
    "INSERT INTO referral_signup(account_id,inviter_id) SELECT $1,owner_id FROM referral_link WHERE code=$2::uuid AND owner_id<>$1 ON CONFLICT DO NOTHING",
    [account, code],
  );
}
export const sandboxBilling = () =>
  (process.env.BACKSTAGE_SANDBOX_WEBHOOK_SECRET?.length ?? 0) >= 32 &&
  process.env.BACKSTAGE_BILLING_MODE === "sandbox" &&
  ["local", "test", "staging"].includes(process.env.BACKSTAGE_ENV || "");
export async function planFor(db: Connection, workspace: string) {
  const [row] = await db.rows<{ code: string; advanced_reports: boolean }>(
    "SELECT code,advanced_reports FROM business_plan WHERE code=coalesce((SELECT plan FROM sandbox_subscription WHERE workspace_id=$1 AND expires>now() AND $2::boolean),'Free')",
    [workspace, sandboxBilling()],
  );
  return row;
}
export async function checkout(
  db: Connection,
  actor: string,
  workspace: string,
  plan: string,
  event: string,
  cancel: boolean,
) {
  check(sandboxBilling(), "Недостаточно прав", 403);
  check(z.uuid().safeParse(event).success, "Проверьте поля формы:");
  const [owner] = await db.rows(
    "SELECT id FROM workspace WHERE id=$1 AND owner_id=$2 FOR UPDATE",
    [workspace, actor],
  );
  check(owner, "Недостаточно прав", 403);
  const [product] = await db.rows(
    "SELECT code FROM business_plan WHERE code=$1 AND sandbox_monthly_cents>0",
    [plan],
  );
  check(product, "Проверьте поля формы:");
  const action = cancel ? "cancel" : "subscribe";
  const inserted = await db.rows(
    "INSERT INTO sandbox_payment_event(id,workspace_id,plan,action) VALUES($1::uuid,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING id",
    [event, workspace, plan, action],
  );
  if (!inserted.length) {
    const [same] = await db.rows(
      "SELECT 1 FROM sandbox_payment_event WHERE id=$1::uuid AND workspace_id=$2 AND plan=$3 AND action=$4",
      [event, workspace, plan, action],
    );
    check(same, "Проверьте поля формы:", 409);
    return;
  }
  if (cancel) {
    const changed = await db.rows(
      "UPDATE sandbox_subscription SET cancelled=true WHERE workspace_id=$1 AND plan=$2 AND expires>now() RETURNING plan",
      [workspace, plan],
    );
    check(changed.length, "Проверьте поля формы:", 409);
  } else {
    await db.rows(
      "INSERT INTO sandbox_subscription(workspace_id,plan,expires,monthly_cents,currency,plan_version) SELECT $1,code,now()+interval '1 month',sandbox_monthly_cents,currency,version FROM business_plan WHERE code=$2 ON CONFLICT(workspace_id) DO UPDATE SET plan=excluded.plan,started=now(),expires=excluded.expires,cancelled=false,monthly_cents=excluded.monthly_cents,currency=excluded.currency,plan_version=excluded.plan_version",
      [workspace, plan],
    );
    await db.rows(
      "INSERT INTO sandbox_invoice SELECT $1::uuid,monthly_cents,currency,started,expires FROM sandbox_subscription WHERE workspace_id=$2",
      [event, workspace],
    );
  }
}
export async function metrics(db: Connection) {
  const [row] = await db.rows<Record<string, number>>(`
    WITH active AS (
      SELECT viewer AS actor, created FROM business_confirmed
      UNION ALL SELECT actor,created FROM product_event WHERE name='activity.created' AND actor IS NOT NULL
    )
    SELECT (SELECT count(*)::int FROM account) AS accounts,
      (SELECT count(*)::int FROM workspace) AS workspaces,
      (SELECT count(DISTINCT creator)::int FROM business_confirmed) AS activated_creators,
      (SELECT count(DISTINCT viewer)::int FROM business_confirmed) AS activated_viewers,
      (SELECT count(DISTINCT (creator,viewer))::int FROM business_confirmed WHERE created>=now()-interval '7 days') AS weekly_pairs,
      (SELECT count(*)::int FROM business_confirmed WHERE created>=now()-interval '7 days') AS weekly_interactions,
      (SELECT round(100.0*count(*) FILTER(WHERE creators>1)/nullif(count(*),0),1)::float8 FROM (SELECT viewer,count(DISTINCT creator) AS creators FROM business_confirmed WHERE created>=now()-interval '30 days' GROUP BY viewer) x) AS cross_creator_percent,
      count(DISTINCT actor) FILTER(WHERE created>=now()-interval '1 day')::int AS dau,
      count(DISTINCT actor) FILTER(WHERE created>=now()-interval '7 days')::int AS wau,
      count(DISTINCT actor) FILTER(WHERE created>=now()-interval '30 days')::int AS mau FROM active`);
  return row;
}
export async function exportAccount(db: Connection, id: string) {
  const [profile] = await db.rows(
    "SELECT id,name,email,email_verified_at,avatar,private_profile,created FROM account WHERE id=$1",
    [id],
  );
  const identities = await db.rows(
    "SELECT twitch_id,display_name,login,avatar FROM twitch_identity WHERE account_id=$1",
    [id],
  );
  const participation = await db.rows(
    "SELECT activity_id,kind,created FROM business_confirmed WHERE viewer=$1 ORDER BY created",
    [id],
  );
  const following = await db.rows(
    "SELECT workspace_id FROM following WHERE account_id=$1",
    [id],
  );
  const consent = await db.rows(
    "SELECT purpose,version,allowed,created FROM consent_choice WHERE account_id=$1 ORDER BY id",
    [id],
  );
  const tickets = await db.rows(
    "SELECT id,topic,body,status,created FROM support_ticket WHERE account_id=$1 ORDER BY created",
    [id],
  );
  const replies = await db.rows(
    "SELECT r.ticket_id,r.body,r.created FROM support_reply r JOIN support_ticket t ON t.id=r.ticket_id WHERE t.account_id=$1 AND NOT r.internal ORDER BY r.id",
    [id],
  );
  const entries = await db.rows(
    "SELECT session_id,status,choices,fields,created FROM activity_entry WHERE account_id=$1",
    [id],
  );
  const live = await db.rows(
    "SELECT session_id,status,created FROM live_entry WHERE account_id=$1",
    [id],
  );
  const campaigns = await db.rows(
    "SELECT reward_id,created FROM entry WHERE account_id=$1",
    [id],
  );
  const rewards = await db.rows(
    "SELECT id,reward_id,awarded,claimed FROM prize WHERE account_id=$1",
    [id],
  );
  const memberships = await db.rows(
    "SELECT workspace_id,role FROM membership WHERE account_id=$1",
    [id],
  );
  const acquisition = await db.rows(
    "SELECT source,workspace_id,activity_id,created FROM acquisition WHERE account_id=$1",
    [id],
  );
  const referrals = await db.rows(
    "SELECT created FROM referral_signup WHERE account_id=$1",
    [id],
  );
  const integrations = await db.rows(
    "SELECT i.provider,i.scopes,i.consented FROM integration i JOIN workspace w ON w.id=i.workspace_id WHERE w.owner_id=$1",
    [id],
  );
  return {
    version: 1,
    identities,
    profile,
    acquisition,
    campaign: await db.rows(
      "SELECT first_touch,last_touch,consent_version FROM acquisition_touch WHERE account_id=$1",
      [id],
    ),
    referrals,
    integrations,
    participation,
    following,
    consent,
    tickets,
    replies,
    entries,
    live,
    campaigns,
    rewards,
    memberships,
  };
}
export async function requireAdvancedReports(
  db: Connection,
  user: string,
  workspace: string,
) {
  const [owner] = await db.rows(
    "SELECT 1 FROM workspace WHERE id=$1 AND owner_id=$2",
    [workspace, user],
  );
  check(owner, "Недостаточно прав", 403);
  check(
    (await planFor(db, workspace)).advanced_reports,
    "Расширенный отчёт доступен на платных тарифах",
    403,
  );
  const [flag] = await db.rows(
    "SELECT 1 FROM business_flag WHERE key='advanced_reports' AND enabled AND (get_byte(decode(md5($1),'hex'),0)*100/256)<rollout",
    [workspace],
  );
  check(flag, "Функция временно недоступна", 403);
}
export async function advancedReport(
  db: Connection,
  user: string,
  workspace: string,
) {
  await requireAdvancedReports(db, user, workspace);
  return db.rows<{ kind: string; n: number }>(
    "SELECT kind,count(*)::int AS n FROM business_confirmed WHERE workspace_id=$1 GROUP BY kind ORDER BY kind",
    [workspace],
  );
}
export async function checkCapacity(
  db: Connection,
  workspace: string,
  meter: "activity" | "team",
  member?: string,
) {
  // Serialize allocations across the campaign, live and activity command paths.
  await db.rows("SELECT id FROM workspace WHERE id=$1 FOR UPDATE", [workspace]);
  const plan = await planFor(db, workspace);
  const [usage] = await db.rows<{
    cap: number | null;
    used: number;
    existing: boolean;
  }>(
    meter === "activity"
      ? "SELECT monthly_activity_limit AS cap,(SELECT count(*)::int FROM product_event WHERE workspace_id=$1 AND name='activity.created' AND created >= (date_trunc('month',now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC')) AS used,false AS existing FROM business_plan WHERE code=$2"
      : "SELECT team_limit AS cap,(SELECT count(*)::int FROM membership WHERE workspace_id=$1) AS used,EXISTS(SELECT 1 FROM membership WHERE workspace_id=$1 AND account_id=$3) AS existing FROM business_plan WHERE code=$2",
    meter === "activity"
      ? [workspace, plan.code]
      : [workspace, plan.code, member],
  );
  check(
    usage.existing || usage.cap === null || usage.used < usage.cap,
    "Лимит тарифа исчерпан",
    403,
  );
}
export async function acquireFromActivity(
  db: Connection,
  account: string,
  path: string,
) {
  const match = /^\/(a|r|claim|c)\/([a-zA-Z0-9-]{1,80})$/.exec(path);
  if (!match) return;
  if (match[1] === "c") {
    await db.rows(
      "INSERT INTO acquisition(account_id,source,workspace_id) SELECT $1,'community',id FROM workspace WHERE slug=$2 ON CONFLICT DO NOTHING",
      [account, match[2]],
    );
  } else {
    await db.rows(
      "INSERT INTO acquisition(account_id,source,workspace_id,activity_id) SELECT $1,'public_activity',workspace_id,id FROM activity_catalog WHERE id=$2 ON CONFLICT DO NOTHING",
      [account, match[2]],
    );
  }
}
export async function attributeCampaign(
  db: Connection,
  account: string,
  raw?: string,
) {
  const touches = readTouches(raw, attributionWindow());
  if (touches)
    await db.rows(
      "INSERT INTO acquisition_touch(account_id,first_touch,last_touch) VALUES($1,$2::jsonb,$3::jsonb) ON CONFLICT DO NOTHING",
      [account, JSON.stringify(touches.first), JSON.stringify(touches.last)],
    );
}
