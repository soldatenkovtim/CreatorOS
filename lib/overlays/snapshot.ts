import { database } from "../server/database";
import { overlayLimits } from "./service";
import { hash } from "../server/security";
import {
  configSchema,
  type Binding,
  type Config,
  type PublicFrame,
  type Shot,
} from "./types";
import type { LiveEntry, LiveResult } from "../live/types";
const iso = (value: Date | string | null) =>
  value ? new Date(value).toISOString() : null;
// Only public display fields enter the broadcast payload. Reading it never advances a session.
export async function readFrame(token: string): Promise<PublicFrame | null> {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const db = await database();
  return db.transaction(async (tx) => {
    const [source] = await tx.rows<{
      config: Config;
      priority: number;
      workspace_id: string;
      community: string;
      avatar: string | null;
    }>(
      "SELECT s.config,s.workspace_id,w.name AS community, (SELECT count(*)::int FROM overlay_source sibling WHERE sibling.workspace_id=s.workspace_id AND (sibling.updated_at>s.updated_at OR sibling.updated_at=s.updated_at AND sibling.id<s.id)) AS priority, CASE WHEN w.avatar='/media/studio/'||w.slug||'/avatar' THEN w.avatar END AS avatar FROM overlay_source s JOIN workspace w ON w.id=s.workspace_id WHERE token_hash=$1",
      [hash(token)],
    );
    if (!source) return null;
    const config = configSchema.parse(source.config);
    const limits = await overlayLimits(tx, source.workspace_id);
    if (source.priority >= limits.source_limit)
      return { config, now: Date.now(), shot: null };
    if (!limits.themes.includes(config.theme)) config.theme = "signature";
    const [row] = await tx.rows<
      Binding & { status: string; ends: Date | null }
    >(
      `SELECT id,kind,title,status,ends FROM activity_catalog WHERE workspace_id=$1
      AND kind IN ('roulette','poll','queue','giveaway') AND status NOT IN ('cancelled','draft')
      AND ($2='' OR id=$2) AND ($3='auto' OR kind=$3)
      ORDER BY CASE WHEN status IN ('open','paused','resolving','closed') THEN 0 WHEN status='completed' THEN 1 ELSE 2 END, created DESC,id LIMIT 1`,
      [source.workspace_id, config.activity, config.kind],
    );
    const now = Date.now();
    if (!row) return { config, now, shot: null };
    const shot: Shot = {
      kind: row.kind,
      title: row.title,
      status: row.status,
      ends: iso(row.ends),
      community: source.community,
      avatar: source.avatar,
      count: 0,
      options: [],
      names: [],
      wheel: [],
      results: [],
    };
    if (row.kind === "poll" || row.kind === "queue") {
      const [activity] = await tx.rows<{
        options: string[];
        visible: boolean;
        n: number;
      }>(
        `SELECT config->'options' AS options,(config->>'showResults')::boolean OR status='completed' AS visible,
       (SELECT count(*)::int FROM activity_entry WHERE session_id=$1 AND status IN ('voted','waiting','called','confirmed','in_progress','completed')) AS n FROM activity_session WHERE id=$1`,
        [row.id],
      );
      if (!activity) return { config, now, shot: null };
      shot.count = activity.n;
      if (row.kind === "poll") {
        const votes = activity.visible
          ? await tx.rows<{ choice: number; n: number }>(
              "SELECT c.value::int AS choice,count(*)::int AS n FROM activity_entry e CROSS JOIN LATERAL jsonb_array_elements_text(e.choices) c(value) WHERE e.session_id=$1 AND e.status='voted' GROUP BY c.value",
              [row.id],
            )
          : [];
        const counts = new Map(votes.map((r) => [r.choice, r.n]));
        shot.options = (activity.options || []).map((label, i) => ({
          label,
          votes: activity.visible ? (counts.get(i) ?? 0) : null,
        }));
      } else {
        const names = await tx.rows<{ name: string }>(
          "SELECT a.name FROM activity_entry e JOIN account a ON a.id=e.account_id WHERE e.session_id=$1 AND e.status IN ('called','confirmed','in_progress') ORDER BY e.rank,e.id LIMIT 12",
          [row.id],
        );
        shot.names = names.map((r) => r.name);
      }
    } else {
      const [count] = await tx.rows<{ n: number }>(
        "SELECT count(*)::int AS n FROM live_entry WHERE session_id=$1 AND status='admitted'",
        [row.id],
      );
      shot.count = count.n;
      const entries = await tx.rows<Pick<LiveEntry, "id" | "name">>(
        "SELECT id,name FROM live_entry WHERE session_id=$1 AND status='admitted' ORDER BY id LIMIT 12",
        [row.id],
      );
      shot.wheel = entries.map((e) => ({
        ...e,
        status: "admitted",
        reason: "",
        created: "",
      }));
      const results = await tx.rows<LiveResult>(
        `SELECT r.id,r.entry_id AS "entryId",e.name,r.slot,r.created,r.reveal_at AS "revealAt",r.status FROM live_result r JOIN live_entry e ON e.id=r.entry_id WHERE r.session_id=$1 AND r.status<>'replaced' ORDER BY r.created,r.slot`,
        [row.id],
      );
      shot.results = results.map((r) => ({
        ...r,
        expires: null,
        created: iso(r.created)!,
        revealAt: iso(r.revealAt)!,
      }));
    }
    return { config, now, shot };
  });
}
