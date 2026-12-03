import { database } from "./database";
import { identity } from "./model";
import type {
  AppState,
  Award,
  EventItem,
  Member,
  Reward,
  Workspace,
} from "../contract";
import { settleDue } from "./service";

export async function readState(
  token?: string,
  slug?: string,
  display = { viewer: "Зритель", archived: "Архивное сообщество" },
): Promise<AppState> {
  const db = await database();
  await settleDue();
  const user = await identity(db, token);
  const me = user?.id ?? null,
    ws = user?.workspaceId ?? null;
  const communities = await db.rows<Workspace>(
    `SELECT id,slug,name,description,avatar,cover,url,page_layout AS layout,EXISTS(SELECT 1 FROM following f WHERE f.workspace_id=w.id AND f.account_id=$1) AS following FROM workspace w ORDER BY name,id`,
    [me],
  );
  const rewards = await db.rows<Reward>(
    `
    SELECT r.id,r.workspace_id AS "workspaceId",w.slug,w.name AS community,r.title,r.description,r.kind,r.winners,
      to_char(starts AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"') AS starts,to_char(ends AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"') AS ends,
      r.status,r.follow_required AS "followRequired",r.min_age AS "minAge",
      (SELECT count(*)::int FROM entry WHERE reward_id=r.id) AS participants,
      (SELECT count(*)::int FROM prize WHERE reward_id=r.id AND awarded IS NOT NULL) AS awarded,
      (SELECT count(*)::int FROM prize WHERE reward_id=r.id AND claimed IS NOT NULL) AS claimed,
      EXISTS(SELECT 1 FROM entry WHERE reward_id=r.id AND account_id=$1) AS joined,
      CASE WHEN r.workspace_id=$2 THEN (SELECT count(*)::int FROM prize WHERE reward_id=r.id) ELSE 0 END AS stock
    FROM reward r JOIN workspace w ON w.id=r.workspace_id WHERE r.status IN ('published','ended') OR r.workspace_id=$2 OR (r.status='archived' AND EXISTS(SELECT 1 FROM entry WHERE reward_id=r.id AND account_id=$1))
    ORDER BY r.ends,r.id`,
    [me, ws],
  );
  const inventory = me
    ? await db.rows<Award>(
        `SELECT p.id,coalesce(r.title,p.original_title) AS title,coalesce(r.kind,p.original_kind) AS kind,coalesce(w.name,lw.name,$2::text) AS community,to_char(p.awarded AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"') AS created,p.claimed IS NOT NULL AS claimed
    FROM prize p LEFT JOIN reward r ON r.id=p.reward_id LEFT JOIN workspace w ON w.id=r.workspace_id LEFT JOIN live_pool_item pi ON pi.prize_id=p.id LEFT JOIN live_pool lp ON lp.id=pi.pool_id LEFT JOIN workspace lw ON lw.id=lp.workspace_id WHERE p.account_id=$1 ORDER BY p.awarded DESC`,
        [me, display.archived],
      )
    : [];
  if (me) {
    const manual = await db.rows<Award>(
      `SELECT id,title,'Ручная выдача' AS kind,community,to_char(created AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"') AS created,true AS claimed,true AS manual FROM live_manual_receipt WHERE account_id=$1`,
      [me],
    );
    inventory.push(...manual);
    inventory.sort((a, b) => b.created.localeCompare(a.created));
  }
  const liveHistory = me
    ? await db.rows<NonNullable<AppState["liveHistory"]>[number]>(
        `SELECT s.id,s.title,s.status,w.name AS community,to_char(e.created AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"') AS entered,
    EXISTS(SELECT 1 FROM live_result r WHERE r.entry_id=e.id AND r.status<>'replaced' AND r.reveal_at<=now()) AS winner
    FROM twitch_identity t JOIN live_entry e ON e.identity_key='twitch:'||t.twitch_id JOIN live_session s ON s.id=e.session_id JOIN workspace w ON w.id=s.workspace_id WHERE t.account_id=$1 ORDER BY e.created DESC LIMIT 200`,
        [me],
      )
    : [];
  const displayName =
    "CASE WHEN a.private_profile THEN $2::text || ' ' || left(a.id,8) ELSE a.name END";
  const eventSql = `SELECT e.id,${displayName} AS "user",e.action,e.detail,to_char(e.created AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"') AS created FROM behavioral_event e JOIN account a ON a.id=e.account_id`;
  const events = ws
    ? await db.rows<EventItem>(
        eventSql + " WHERE workspace_id=$1 ORDER BY e.created DESC LIMIT 100",
        [ws, display.viewer],
      )
    : [];
  const viewerEvents = me
    ? await db.rows<EventItem>(
        eventSql + " WHERE account_id=$1 ORDER BY e.created DESC LIMIT 100",
        [me, display.viewer],
      )
    : [];
  const audience = ws
    ? await db.rows<Member>(
        `
    SELECT a.id,${displayName} AS name,(SELECT count(*)::int FROM entry en JOIN reward r ON r.id=en.reward_id WHERE en.account_id=a.id AND r.workspace_id=$1) AS entries,
      (SELECT count(*)::int FROM entry en JOIN reward r ON r.id=en.reward_id WHERE en.account_id=a.id AND r.workspace_id=$1 AND en.created>=now()-interval '60 seconds') AS "recentEntries",
      (SELECT count(*)::int FROM prize p JOIN reward r ON r.id=p.reward_id WHERE p.account_id=a.id AND r.workspace_id=$1) AS awards,
      to_char(a.created AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"') AS joined,coalesce(rc.blocked,false) AS blocked,
      EXISTS(SELECT 1 FROM following f WHERE f.account_id=a.id AND f.workspace_id=$1) AS following
    FROM account a LEFT JOIN review_case rc ON rc.account_id=a.id AND rc.workspace_id=$1
    WHERE EXISTS(SELECT 1 FROM behavioral_event e WHERE e.workspace_id=$1 AND e.account_id=a.id AND e.action IN ('follow','unfollow','join','award'))
    ORDER BY a.name,a.id`,
        [ws, display.viewer],
      )
    : [];
  const entrants = ws
    ? await db.rows<AppState["entrants"][number]>(
        `SELECT e.reward_id AS "rewardId",e.account_id AS "userId",${displayName} AS name, EXISTS(SELECT 1 FROM prize p WHERE p.reward_id=e.reward_id AND p.account_id=e.account_id) AS won FROM entry e JOIN reward r ON r.id=e.reward_id JOIN account a ON a.id=e.account_id WHERE r.workspace_id=$1 ORDER BY e.created`,
        [ws, display.viewer],
      )
    : [];
  const team = ws
    ? await db.rows<AppState["team"][number]>(
        "SELECT a.name,m.role FROM membership m JOIN account a ON a.id=m.account_id WHERE m.workspace_id=$1 ORDER BY a.name",
        [ws],
      )
    : [];
  return {
    user,
    workspace: communities.find((x) => x.id === ws) ?? null,
    publicSpace: communities.find((x) => x.slug === slug) ?? null,
    communities,
    rewards,
    inventory,
    liveHistory,
    events,
    viewerEvents,
    audience,
    team,
    entrants,
  };
}
