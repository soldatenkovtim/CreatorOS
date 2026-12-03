import { randomUUID } from "node:crypto";
import type { Connection } from "../server/database";
export function authEvent(
  db: Connection,
  name:
    | "auth.started"
    | "auth.provider_selected"
    | "auth.completed"
    | "auth.failed"
    | "identity.linked"
    | "identity.unlinked"
    | "password_reset.requested"
    | "password_reset.completed",
  provider: "email" | "twitch",
  actor: string | null = null,
  path = "",
) {
  const match = /^\/(a|r|claim)\/([\w-]{1,100})$/.exec(path);
  return db.rows(
    "INSERT INTO product_event(name,actor,auth_provider,auth_context,activity_id,source_id) VALUES($1,$2,$3,$4,$5,$6)",
    [
      name,
      actor,
      provider,
      match?.[1] || "account",
      match?.[2] || null,
      randomUUID(),
    ],
  );
}
