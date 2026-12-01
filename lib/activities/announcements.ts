import { randomUUID } from "node:crypto";
import { z } from "zod";
import { database, type Connection } from "../server/database";
import { check } from "../server/model";
export interface Announcement {
  id: string;
  text: string;
  slug: string;
  ends: string | null;
}
export async function publishMessage(
  tx: Connection,
  workspace: string,
  actor: string,
  input: Record<string, unknown>,
  remove: boolean,
) {
  const id = remove ? z.uuid().parse(input.id) : randomUUID();
  if (remove) {
    const rows = await tx.rows(
      "DELETE FROM activity_announcement WHERE workspace_id=$1 AND id=$2 RETURNING id",
      [workspace, id],
    );
    check(rows.length, "Объявление уже изменено", 409);
  } else {
    const text = z.string().trim().min(1).max(280).parse(input.text),
      seconds = z
        .number()
        .int()
        .min(0)
        .max(86400)
        .parse(input.duration ?? 0);
    await tx.rows(
      "INSERT INTO activity_announcement(workspace_id,id,body,ends) VALUES($1,$2,$3,CASE WHEN $4::int>0 THEN now()+$4::int*interval '1 second' END) ON CONFLICT(workspace_id) DO UPDATE SET id=excluded.id,body=excluded.body,ends=excluded.ends",
      [workspace, id, text, seconds],
    );
  }
  await tx.rows(
    "INSERT INTO activity_event(workspace_id,activity_id,actor_id,type,source) VALUES($1,$2,$3,$4,'console')",
    [
      workspace,
      id,
      actor,
      remove ? "announcement.removed" : "announcement.published",
    ],
  );
  return id;
}
export async function readAnnouncement(slug: string) {
  const db = await database();
  const [row] = await db.rows<Announcement>(
    "SELECT a.id,a.body AS text,w.slug,a.ends FROM activity_announcement a JOIN workspace w ON w.id=a.workspace_id WHERE w.slug=$1 AND (a.ends IS NULL OR a.ends>now())",
    [slug],
  );
  return row
    ? { ...row, ends: row.ends ? new Date(row.ends).toISOString() : null }
    : null;
}
