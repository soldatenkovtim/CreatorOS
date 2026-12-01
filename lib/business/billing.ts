import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import type { Connection } from "../server/database";
import { check } from "../server/model";
import { checkout, sandboxBilling } from "./core";
const payment = z
  .object({
    id: z.uuid(),
    workspace: z.string().min(1).max(100),
    owner: z.string().min(1).max(100),
    plan: z.string().min(1).max(40),
    action: z.enum(["subscribe", "cancel"]),
  })
  .strict();
type Payment = z.infer<typeof payment>;
interface BillingProvider {
  confirm(tx: Connection, event: Payment): Promise<void>;
}
function signature(raw: string, time: string) {
  const key = process.env.BACKSTAGE_SANDBOX_WEBHOOK_SECRET;
  check(sandboxBilling() && key && key.length >= 32, "Недостаточно прав", 403);
  return createHmac("sha256", key)
    .update(time + ".")
    .update(raw)
    .digest();
}
export async function receivePayment(
  tx: Connection,
  raw: string,
  time: string,
  sig: string,
) {
  check(
    /^\d{10}$/.test(time) &&
      Math.abs(Date.now() / 1000 - Number(time)) <= 300 &&
      /^[a-f0-9]{64}$/.test(sig),
    "Недостаточно прав",
    403,
  );
  check(
    timingSafeEqual(signature(raw, time), Buffer.from(sig, "hex")),
    "Недостаточно прав",
    403,
  );
  const e = payment.parse(JSON.parse(raw));
  await checkout(tx, e.owner, e.workspace, e.plan, e.id, e.action === "cancel");
}
export const sandboxProvider: BillingProvider = {
  async confirm(tx, event) {
    const raw = JSON.stringify(payment.parse(event)),
      time = String(Math.floor(Date.now() / 1000));
    await receivePayment(tx, raw, time, signature(raw, time).toString("hex"));
  },
};
// Process one outstanding period per subscription per tick. Both the receipt and
// the new period commit under the workspace lock used by checkout/cancellation.
export async function renewSandbox(db: Connection) {
  if (!sandboxBilling()) return;
  const due = await db.rows<{ workspace_id: string }>(
    "SELECT workspace_id FROM sandbox_subscription WHERE NOT cancelled AND expires<=now() ORDER BY expires LIMIT 50",
  );
  for (const { workspace_id } of due) {
    await db.rows("SELECT id FROM workspace WHERE id=$1 FOR UPDATE", [
      workspace_id,
    ]);
    const [event] = await db.rows<{ id: string }>(
      "INSERT INTO sandbox_payment_event(id,workspace_id,plan,action) SELECT gen_random_uuid(),workspace_id,plan,'subscribe' FROM sandbox_subscription WHERE workspace_id=$1 AND NOT cancelled AND expires<=now() RETURNING id",
      [workspace_id],
    );
    if (!event) continue;
    await db.rows(
      "UPDATE sandbox_subscription SET started=expires,expires=expires+interval '1 month' WHERE workspace_id=$1",
      [workspace_id],
    );
    await db.rows(
      "INSERT INTO sandbox_invoice SELECT $1::uuid,monthly_cents,currency,started,expires FROM sandbox_subscription WHERE workspace_id=$2",
      [event.id, workspace_id],
    );
  }
}
