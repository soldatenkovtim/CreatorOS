import type { Connection } from "../server/database";
import { check } from "../server/model";
import type { Row } from "./core";
export async function recentActivityCount(
  db: Connection,
  workspace: string,
  subject: string,
) {
  const [row] = await db.rows<{ n: number }>(
    `SELECT count(*)::int AS n FROM (
 SELECT e.id FROM live_entry e JOIN live_session s ON s.id=e.session_id WHERE s.workspace_id=$1 AND e.identity_key=$2 AND e.created>now()-interval '60 seconds'
 UNION ALL SELECT e.id FROM activity_entry e JOIN activity_session s ON s.id=e.session_id JOIN twitch_identity t ON t.account_id=e.account_id WHERE s.workspace_id=$1 AND 'twitch:'||t.twitch_id=$2 AND e.created>now()-interval '60 seconds'
 ) entries`,
    [workspace, subject],
  );
  return row.n;
}
export async function eligibility(
  db: Connection,
  s: Row,
  actor: string,
  checkFrequency: boolean,
) {
  const [user] = await db.rows<{ twitch_id: string; created_at: string }>(
    "SELECT twitch_id,created_at FROM twitch_identity WHERE account_id=$1",
    [actor],
  );
  check(user, "Подтвердите аккаунт через Twitch", 403);
  const blocked = await db.rows(
    "SELECT 1 FROM review_case WHERE workspace_id=$1 AND account_id=$2 AND blocked",
    [s.workspace_id, actor],
  );
  check(!blocked.length, "Участие ограничено модератором сообщества", 403);
  check(
    Date.now() - +new Date(user.created_at) >= s.config.minAge * 86400000,
    "Минимальный возраст Twitch-аккаунта не достигнут",
    403,
  );
  return (
    checkFrequency &&
    s.config.protect &&
    (await recentActivityCount(
      db,
      s.workspace_id,
      "twitch:" + user.twitch_id,
    )) >= 4
  );
}
