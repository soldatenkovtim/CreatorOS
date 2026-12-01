"use server";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { database } from "../server/database";
import { identity, check } from "../server/model";
import { sandboxProvider } from "./billing";
import { platformAccess } from "./core";
export async function accountAction(form: FormData) {
  const token = (await cookies()).get("bs_session")?.value,
    db = await database();
  await db.transaction(async (tx) => {
    const u = await identity(tx, token);
    check(u, "Войдите в аккаунт", 401);
    const [budget] = await tx.rows<{ count: number }>(
      "INSERT INTO rate_window VALUES($1,1,now()+interval '1 minute') ON CONFLICT(bucket) DO UPDATE SET count=CASE WHEN rate_window.expires<=now() THEN 1 ELSE rate_window.count+1 END,expires=CASE WHEN rate_window.expires<=now() THEN excluded.expires ELSE rate_window.expires END RETURNING count",
      ["business:" + u.id],
    );
    check(budget.count <= 20, "Слишком много попыток входа", 429);
    switch (form.get("op")) {
      case "forgetCampaign":
        await tx.rows("DELETE FROM acquisition_touch WHERE account_id=$1", [
          u.id,
        ]);
        break;
      case "referral":
        await tx.rows(
          "INSERT INTO referral_link(owner_id) VALUES($1) ON CONFLICT DO NOTHING",
          [u.id],
        );
        break;
      case "consent":
        await tx.rows(
          "INSERT INTO consent_choice(account_id,purpose,version,allowed) VALUES($1,'product_research',1,$2)",
          [u.id, form.has("allow")],
        );
        break;
      case "userReply": {
        const id = z.uuid().parse(form.get("target")),
          body = z.string().trim().min(1).max(2000).parse(form.get("body"));
        const change = await tx.rows(
          "UPDATE support_ticket SET status='open' WHERE id=$1::uuid AND account_id=$2 RETURNING id",
          [id, u.id],
        );
        check(change.length, "Недостаточно прав", 403);
        await tx.rows(
          "INSERT INTO support_reply(ticket_id,body,internal,from_user) VALUES($1::uuid,$2,false,true)",
          [id, body],
        );
        break;
      }
      case "ticket": {
        const body = z.string().trim().min(1).max(2000).parse(form.get("body")),
          topic = z.enum(["support", "appeal"]).parse(form.get("topic"));
        await tx.rows(
          "INSERT INTO support_ticket(account_id,topic,body) VALUES($1,$2,$3)",
          [u.id, topic, body],
        );
        break;
      }
      case "subscribe":
      case "cancel":
        check(u.workspaceId, "Недостаточно прав", 403);
        await sandboxProvider.confirm(tx, {
          owner: u.id,
          workspace: u.workspaceId,
          plan: String(form.get("plan")),
          id: String(form.get("event")),
          action: form.get("op") === "cancel" ? "cancel" : "subscribe",
        });
        break;
      default:
        check(false, "Проверьте поля формы:");
    }
  });
  if (form.get("op") === "forgetCampaign") {
    const jar = await cookies();
    jar.delete("bs_acq");
    jar.set("bs_acq_choice", "no", {
      path: "/",
      sameSite: "lax",
      maxAge: 90 * 86400,
    });
  }
  revalidatePath("/account/center");
}
export async function staffAction(form: FormData) {
  const token = (await cookies()).get("bs_session")?.value,
    db = await database();
  await db.transaction(async (tx) => {
    const access = await platformAccess(tx, token);
    const target = z.string().min(1).max(100).parse(form.get("target"));
    const op = form.get("op");
    if (op === "staff") {
      check(
        access.sections.includes("staff") && target !== access.id,
        "Недостаточно прав",
        403,
      );
      // Owner appointments and removal of existing owners require independent operator access.
      const role = z
        .enum([
          "administrator",
          "support",
          "trust",
          "analyst",
          "finance",
          "growth",
          "remove",
        ])
        .parse(form.get("role"));
      const result =
        role === "remove"
          ? await tx.rows(
              "DELETE FROM platform_staff WHERE account_id=$1 AND role<>'owner' RETURNING role",
              [target],
            )
          : await tx.rows(
              "INSERT INTO platform_staff(account_id,role) SELECT id,$2 FROM account WHERE id=$1 ON CONFLICT(account_id) DO UPDATE SET role=excluded.role WHERE platform_staff.role<>'owner' RETURNING role",
              [target, role],
            );
      check(result.length, "Недостаточно прав", 403);
      await tx.rows(
        "INSERT INTO platform_audit(actor,action,target) VALUES($1,$2,$3)",
        [access.id, "staff." + role, target],
      );
    } else if (op === "flag") {
      check(access.sections.includes("flags"), "Недостаточно прав", 403);
      const rollout = z.coerce
          .number()
          .int()
          .min(0)
          .max(100)
          .parse(form.get("rollout")),
        enabled = form.has("enabled");
      const changed = await tx.rows(
        "UPDATE business_flag SET enabled=$2,rollout=$3 WHERE key=$1 RETURNING key",
        [target, enabled, rollout],
      );
      check(changed.length, "Проверьте поля формы:");
      await tx.rows(
        "INSERT INTO platform_audit(actor,action,target) VALUES($1,$2,$3)",
        [access.id, "flag." + enabled + "." + rollout, target],
      );
    } else if (op === "restrict" || op === "restore") {
      check(
        access.permissions.includes("platform.users.manage") &&
          target !== access.id,
        "Недостаточно прав",
        403,
      );
      const [account] = await tx.rows(
        "SELECT id FROM account WHERE id=$1 AND NOT EXISTS(SELECT 1 FROM platform_staff WHERE account_id=$1) FOR UPDATE",
        [target],
      );
      check(account, "Недостаточно прав", 403);
      if (op === "restore")
        await tx.rows("DELETE FROM account_restriction WHERE account_id=$1", [
          target,
        ]);
      else {
        await tx.rows(
          "INSERT INTO account_restriction VALUES($1,now()+interval '24 hours') ON CONFLICT(account_id) DO UPDATE SET expires=excluded.expires",
          [target],
        );
        await tx.rows("DELETE FROM session_record WHERE account_id=$1", [
          target,
        ]);
      }
      await tx.rows(
        "INSERT INTO platform_audit(actor,action,target) VALUES($1,$2,$3)",
        [access.id, op, target],
      );
    } else {
      check(op === "reply", "Проверьте поля формы:");
      const [ticket] = await tx.rows<{ topic: string }>(
        "SELECT topic FROM support_ticket WHERE id=$1::uuid FOR UPDATE",
        [z.uuid().parse(target)],
      );
      check(
        ticket &&
          access.sections.includes(
            ticket.topic === "appeal" ? "trust" : "support",
          ),
        "Недостаточно прав",
        403,
      );
      const body = z.string().trim().min(1).max(2000).parse(form.get("body")),
        status = z
          .enum(["open", "in_progress", "waiting", "resolved", "closed"])
          .parse(form.get("status"));
      await tx.rows(
        "INSERT INTO support_reply(ticket_id,body,internal) VALUES($1::uuid,$2,$3)",
        [target, body, form.has("internal")],
      );
      await tx.rows(
        "UPDATE support_ticket SET status=$2,assignee=$3,priority=$4 WHERE id=$1::uuid",
        [
          target,
          status,
          access.id,
          z
            .enum(["low", "normal", "high"])
            .parse(form.get("priority") || "normal"),
        ],
      );
      await tx.rows(
        "INSERT INTO platform_audit(actor,action,target) VALUES($1,$2,$3)",
        [access.id, "ticket." + status, target],
      );
    }
  });
  revalidatePath("/hq");
}
