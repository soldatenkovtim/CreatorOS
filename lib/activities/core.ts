import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { Connection } from "../server/database";
import { check } from "../server/model";
import {
  defaults,
  type Config,
  type Kind,
  type Phase,
  type EntryStatus,
} from "./types";
export interface Row {
  id: string;
  workspace_id: string;
  kind: Kind;
  title: string;
  config: Config;
  status: Phase;
  starts: Date | string | null;
  ends: Date | string | null;
  created: Date | string;
}
export const iso = (value: Date | string | null) =>
  value ? new Date(value).toISOString() : null;
const text = z.string().trim().min(1).max(100);
const cfg = z.object({
  duration: z.number().int().min(0).max(604800),
  options: z.array(text).max(20),
  maxChoices: z.number().int().min(1).max(20),
  changeVote: z.boolean(),
  showResults: z.boolean(),
  batch: z.number().int().min(1).max(50),
  capacity: z.number().int().min(1).max(2000),
  readySeconds: z.number().int().min(0).max(86400),
  fields: z.array(text).max(12),
  minAge: z.number().int().min(0).max(3650),
  protect: z.boolean(),
  purpose: z.string().trim().max(200),
});
export function configuration(kind: Kind, input: unknown) {
  const c = cfg.parse({
    ...defaults,
    ...cfg
      .partial()
      .strict()
      .parse(input ?? {}),
  });
  if (kind === "poll")
    check(
      c.options.length >= 2 && c.maxChoices <= c.options.length,
      "Проверьте варианты и число ответов",
    );
  else
    check(c.batch <= c.capacity, "Число вызываемых превышает размер очереди");
  for (const list of [c.fields, c.options])
    check(
      new Set(list.map((s) => s.toLocaleLowerCase())).size === list.length,
      "Названия должны различаться",
    );
  return c;
}
export async function event(
  tx: Connection,
  s: Row,
  type: string,
  actor: string | null,
  source = "activity",
  payload: Record<string, unknown> = {},
) {
  await tx.rows(
    "INSERT INTO activity_event(workspace_id,activity_id,type,actor_id,source,payload) VALUES($1,$2,$3,$4,$5,$6::jsonb)",
    [s.workspace_id, s.id, type, actor, source, JSON.stringify(payload)],
  );
}
export async function phase(
  tx: Connection,
  s: Row,
  next: Phase,
  actor: string | null,
) {
  const [updated] = await tx.rows<{ ends: Date | null }>(
    "UPDATE activity_session SET status=$2, ends=CASE WHEN $2 IN ('closed','completed','cancelled') THEN LEAST(coalesce(ends,now()),now()) ELSE ends END WHERE id=$1 RETURNING ends",
    [s.id, next],
  );
  s.status = next;
  s.ends = updated.ends;
  await event(tx, s, "activity." + next, actor);
}
export async function advance(tx: Connection, s: Row) {
  const now = Date.now();
  if (s.status === "scheduled" && s.starts && +new Date(s.starts) <= now)
    await phase(tx, s, "open", null);
  if (
    ["open", "paused"].includes(s.status) &&
    s.ends &&
    +new Date(s.ends) <= now
  )
    await phase(tx, s, s.kind === "poll" ? "completed" : "closed", null);
  if (s.kind === "queue") {
    const expired = await tx.rows<{ id: string }>(
      "UPDATE activity_entry SET status='skipped',deadline=NULL WHERE session_id=$1 AND status='called' AND deadline<=now() RETURNING id",
      [s.id],
    );
    for (const e of expired)
      await event(tx, s, "queue.ready_expired", null, "timer", {
        entryId: e.id,
      });
  }
}
export const fieldValues = z.record(
  z.string().max(100),
  z.string().trim().min(1).max(200),
);
export async function insertEntry(
  tx: Connection,
  s: Row,
  actor: string,
  status: EntryStatus,
  choices: number[],
  fields: Record<string, string>,
) {
  const id = randomUUID();
  await tx.rows(
    "INSERT INTO activity_entry(id,session_id,account_id,status,choices,fields,rank) SELECT $1,$2,$3,$4,$5::jsonb,$6::jsonb,coalesce(max(rank),0)+1 FROM activity_entry WHERE session_id=$2",
    [id, s.id, actor, status, JSON.stringify(choices), JSON.stringify(fields)],
  );
  return id;
}
