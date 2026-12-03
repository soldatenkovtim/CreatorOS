import { randomBytes, randomUUID } from "node:crypto";
import { z } from "zod";
import { database, type Connection } from "../server/database";
import { identity, check } from "../server/model";
import { hash, seal, unseal } from "../server/security";
import { planFor } from "../business/core";
import { configSchema, type Binding, type Config, type Source } from "./types";
const saveSchema = z.object({
  id: z.uuid().optional(),
  revision: z.number().int().nonnegative(),
  title: z.string().trim().min(1).max(100),
  config: configSchema,
});
type Stored = Omit<Source, "token"> & { token_ciphertext: string };
async function workspace(db: Connection, session?: string) {
  const user = await identity(db, session);
  check(user, "Sign in", 401);
  check(user.workspaceId, "Workspace required", 403);
  const [membership] = await db.rows<{ role: string }>(
    "SELECT role FROM membership WHERE workspace_id=$1 AND account_id=$2",
    [user.workspaceId, user.id],
  );
  check(
    membership && ["creator", "manager"].includes(membership.role),
    "Workspace required",
    403,
  );
  return user.workspaceId;
}
export async function overlayLimits(db: Connection, ws: string) {
  const plan = await planFor(db, ws);
  const [limits] = await db.rows<{
    source_limit: number;
    themes: Config["theme"][];
  }>("SELECT source_limit,themes FROM overlay_plan WHERE code=$1", [plan.code]);
  check(limits, "Plan unavailable", 403);
  return limits;
}
async function unpack(row: Stored): Promise<Source> {
  return {
    id: row.id,
    title: row.title,
    config: configSchema.parse(row.config),
    revision: row.revision,
    token: await unseal(row.token_ciphertext),
  };
}
export async function studio(session?: string) {
  const db = await database(),
    ws = await workspace(db, session),
    limits = await overlayLimits(db, ws);
  const rows = await db.rows<Stored>(
    "SELECT id,title,config,revision,token_ciphertext FROM overlay_source WHERE workspace_id=$1 ORDER BY updated_at DESC,id",
    [ws],
  );
  const activities = await db.rows<Binding>(
    "SELECT id,title,kind FROM activity_catalog WHERE workspace_id=$1 AND kind IN ('poll','queue','roulette','giveaway') AND status NOT IN ('cancelled','draft') ORDER BY created DESC,id LIMIT 200",
    [ws],
  );
  return { limits, activities, sources: await Promise.all(rows.map(unpack)) };
}
export async function publish(session: string | undefined, raw: unknown) {
  const input = saveSchema.parse(raw),
    db = await database();
  return db.transaction(async (tx) => {
    const ws = await workspace(tx, session);
    await tx.rows("SELECT id FROM workspace WHERE id=$1 FOR UPDATE", [ws]);
    const limits = await overlayLimits(tx, ws);
    check(limits.themes.includes(input.config.theme), "Plan limit", 403);
    if (input.config.activity) {
      const [binding] = await tx.rows<Binding>(
        "SELECT id,kind FROM activity_catalog WHERE id=$1 AND workspace_id=$2 AND kind IN ('poll','queue','roulette','giveaway') AND status NOT IN ('draft','cancelled')",
        [input.config.activity, ws],
      );
      check(
        binding &&
          (input.config.kind === "auto" || binding.kind === input.config.kind),
        "Invalid binding",
        400,
      );
    }
    if (input.id) {
      const [updated] = await tx.rows<Stored>(
        "UPDATE overlay_source SET title=$3,config=$4::jsonb,revision=revision+1,updated_at=now() WHERE id=$1 AND workspace_id=$2 AND revision=$5 RETURNING id,title,config,revision,token_ciphertext",
        [
          input.id,
          ws,
          input.title,
          JSON.stringify(input.config),
          input.revision,
        ],
      );
      check(updated, "Changed elsewhere", 409);
      return unpack(updated);
    }
    const [usage] = await tx.rows<{ n: number }>(
      "SELECT count(*)::int AS n FROM overlay_source WHERE workspace_id=$1",
      [ws],
    );
    check(usage.n < limits.source_limit, "Plan limit", 403);
    const token = randomBytes(32).toString("base64url"),
      id = randomUUID(),
      encrypted = await seal(token);
    await tx.rows(
      "INSERT INTO overlay_source(id,workspace_id,title,config,token_hash,token_ciphertext) VALUES($1,$2,$3,$4::jsonb,$5,$6)",
      [
        id,
        ws,
        input.title,
        JSON.stringify(input.config),
        hash(token),
        encrypted.ciphertext,
      ],
    );
    return { id, token, title: input.title, config: input.config, revision: 1 };
  });
}
export async function revoke(
  session: string | undefined,
  id: string,
  revision: number,
) {
  const db = await database();
  await db.transaction(async (tx) => {
    const ws = await workspace(tx, session);
    const rows = await tx.rows(
      "DELETE FROM overlay_source WHERE id=$1 AND workspace_id=$2 AND revision=$3 RETURNING id",
      [z.uuid().parse(id), ws, z.number().int().positive().parse(revision)],
    );
    check(rows.length, "Changed elsewhere", 409);
  });
}
