import { randomUUID } from "node:crypto";
import type { Connection } from "./database";
import type { Role, User } from "../contract";
import { hash } from "./security";
export class ServiceError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export function check(
  value: unknown,
  message: string,
  status = 400,
): asserts value {
  if (!value) throw new ServiceError(status, message);
}
export async function identity(db: Connection, token?: string) {
  if (!token) return null;
  return (
    (
      await db.rows<User & { workspaceId: string | null }>(
        `
    SELECT a.id,a.email,a.name,a.avatar,a.private_profile AS "privateProfile",m.workspace_id AS "workspaceId",
      CASE WHEN a.administrator THEN 'admin' ELSE coalesce(m.role,'viewer') END AS role
    FROM session_record s JOIN account a ON a.id=s.account_id
    LEFT JOIN LATERAL (SELECT workspace_id,role FROM membership WHERE account_id=a.id ORDER BY CASE role WHEN 'creator' THEN 0 WHEN 'manager' THEN 1 ELSE 2 END,workspace_id LIMIT 1) m ON true
    WHERE s.digest=$1 AND s.expires>now() AND NOT EXISTS (SELECT 1 FROM account_restriction r WHERE r.account_id=a.id AND r.expires>now())`,
        [hash(token)],
      )
    )[0] ?? null
  );
}
export function staff(role: Role, roles: Role[] = ["creator", "manager"]) {
  check(roles.includes(role), "Недостаточно прав", 403);
}
export async function record(
  db: Connection,
  workspace: string | null,
  user: string,
  action: string,
  detail: string,
) {
  await db.rows(
    "INSERT INTO behavioral_event(id,workspace_id,account_id,action,detail) VALUES($1,$2,$3,$4,$5)",
    [randomUUID(), workspace, user, action, detail],
  );
}
